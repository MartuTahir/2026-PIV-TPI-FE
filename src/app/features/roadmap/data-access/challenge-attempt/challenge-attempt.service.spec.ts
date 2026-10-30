import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Location } from '@angular/common';
import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authInterceptor } from '../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { AuthService } from '../../../../core/auth/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { HttpGenericService } from '../../../../core/http';
import { PracticalLaunchHandoff } from '../../../challenges/practical-challenges/data-access/practical-launch-handoff';
import { OpenAttemptCommand } from './challenge-attempt.models';
import { ChallengeAttemptService, GATE_PRECHECK_TIMEOUT_MS } from './challenge-attempt.service';

describe('ChallengeAttemptService · gate pre-check + Motor attempt', () => {
  let service: ChallengeAttemptService;
  let httpTesting: HttpTestingController;
  let navigate: ReturnType<typeof vi.fn>;
  let locationBack: ReturnType<typeof vi.fn>;
  let toastInfo: ReturnType<typeof vi.fn>;
  let toastError: ReturnType<typeof vi.fn>;
  let clearLocalSession: ReturnType<typeof vi.fn>;
  let currentUserSignal: WritableSignal<{ id: string } | null>;

  const command: OpenAttemptCommand = {
    courseId: 'c-1',
    nodeId: 'n-1',
    challengeId: 'chal-1',
    nodeType: 'practical-challenge',
    sectionId: 's-1',
    livesPolicy: undefined,
  };

  beforeEach(() => {
    navigate = vi.fn().mockResolvedValue(true);
    locationBack = vi.fn();
    toastInfo = vi.fn();
    toastError = vi.fn();
    clearLocalSession = vi.fn();
    currentUserSignal = signal<{ id: string } | null>({ id: 'stu-1' });
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        provideHttpClient(withInterceptors([authInterceptor, caseConverterInterceptor])),
        provideHttpClientTesting(),
        HttpGenericService,
        ChallengeAttemptService,
        {
          provide: AuthService,
          useValue: { currentUser: currentUserSignal, clearLocalSession },
        },
        { provide: ToastService, useValue: { info: toastInfo, error: toastError } },
        { provide: Router, useValue: { navigate } },
        { provide: Location, useValue: { back: locationBack } },
      ],
    });

    service = TestBed.inject(ChallengeAttemptService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  // HU-48, T-31.6: the student pre-check, with no student id in the path (it comes from the token).
  const gateUrl = '/api/roadmap/courses/c-1/nodes/n-1/eligibility';
  const theoretical: OpenAttemptCommand = { ...command, nodeType: 'theoretical-challenge' };

  it('asks the gate first and creates the attempt with the gate attempt_type in snake_case', () => {
    service.open(command);

    const gate = httpTesting.expectOne(gateUrl);
    expect(gate.request.method).toBe('GET');
    gate.flush({
      data: { eligible: true, reason: null, challenge_id: 'chal-9', attempt_type: 'LIVES' },
      success: true,
      timestamp: '2026-10-11T00:00:00Z',
    });

    const attempt = httpTesting.expectOne('/api/engine-challenge/challenges/chal-9/intentos');
    expect(attempt.request.method).toBe('POST');
    expect(attempt.request.body).toEqual({
      course_id: 'c-1',
      node_id: 'n-1',
      attempt_type: 'LIVES',
    });
    attempt.flush({ attempt_id: 'att-1', challenge_id: 'chal-9', status: 'IN_PROGRESS' });

    expect(navigate).toHaveBeenCalledWith(['/challenges/practical/attempts', 'att-1'], {
      queryParams: { desafioId: 'chal-9', alumnoId: 'stu-1', courseId: 'c-1', sectionId: 's-1' },
      replaceUrl: true,
    });
    expect(service.opening()).toBe(false);
    expect(toastInfo).not.toHaveBeenCalled();
  });

  it('sends no way back to a unit when the command does not name one', () => {
    service.open({ ...command, sectionId: undefined });

    httpTesting.expectOne(gateUrl).flush({
      data: { eligible: true, reason: null, challenge_id: 'chal-1', attempt_type: 'NORMAL' },
      success: true,
      timestamp: '2026-10-11T00:00:00Z',
    });
    httpTesting
      .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
      .flush({ attempt_id: 'att-3', challenge_id: 'chal-1', status: 'IN_PROGRESS' });

    expect(navigate).toHaveBeenCalledWith(['/challenges/practical/attempts', 'att-3'], {
      queryParams: { desafioId: 'chal-1', alumnoId: 'stu-1' },
      replaceUrl: true,
    });
  });

  it('shows the gate reason and never creates an attempt when the node is blocked', () => {
    service.open(command);

    httpTesting.expectOne(gateUrl).flush({
      data: { eligible: false, reason: 'no_lives', challenge_id: 'chal-9', attempt_type: 'NORMAL' },
      success: true,
      timestamp: '2026-10-11T00:00:00Z',
    });

    httpTesting.expectNone('/api/engine-challenge/challenges/chal-9/intentos');
    expect(navigate).not.toHaveBeenCalledWith(
      ['/challenges/practical/attempts', expect.anything()],
      expect.anything(),
    );
    expect(toastInfo).toHaveBeenCalledWith(expect.stringContaining('vidas'));
    expect(service.opening()).toBe(false);
  });

  it('HU-48 CA1: shows «contenido no leído» and never calls the Motor', () => {
    service.open(command);

    httpTesting.expectOne(gateUrl).flush({
      data: {
        eligible: false,
        reason: 'content_not_read',
        challenge_id: 'chal-1',
        attempt_type: 'NORMAL',
      },
      success: true,
      timestamp: '2026-10-16T00:00:00Z',
    });

    httpTesting.expectNone('/api/engine-challenge/challenges/chal-1/intentos');
    expect(toastInfo).toHaveBeenCalledWith(
      expect.stringContaining('Te falta leer el material obligatorio'),
    );
    expect(navigate).not.toHaveBeenCalledWith(
      ['/challenges/practical/attempts', expect.anything()],
      expect.anything(),
    );
  });

  it('HU-48 CA2: asks with the student session, without the student id in the path', () => {
    service.open(command);

    const gate = httpTesting.expectOne(gateUrl);
    expect(gate.request.method).toBe('GET');
    expect(gate.request.url).not.toContain('stu-1');
    gate.flush({
      data: { eligible: true, reason: null, challenge_id: 'chal-1', attempt_type: 'NORMAL' },
      success: true,
      timestamp: '2026-10-16T00:00:00Z',
    });

    const attempt = httpTesting.expectOne('/api/engine-challenge/challenges/chal-1/intentos');
    expect(attempt.request.body).toEqual({
      course_id: 'c-1',
      node_id: 'n-1',
      attempt_type: 'NORMAL',
    });
    attempt.flush({ attempt_id: 'att-7', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
    expect(navigate).toHaveBeenCalledWith(['/challenges/practical/attempts', 'att-7'], {
      queryParams: { desafioId: 'chal-1', alumnoId: 'stu-1', courseId: 'c-1', sectionId: 's-1' },
      replaceUrl: true,
    });
  });

  it('HU-48 CA3: a recovery node the gate enables opens with attempt_type LIVES', () => {
    service.open({ ...command, livesPolicy: 'RECOVERY' });

    httpTesting.expectOne(gateUrl).flush({
      data: { eligible: true, reason: null, challenge_id: 'chal-1', attempt_type: 'LIVES' },
      success: true,
      timestamp: '2026-10-16T00:00:00Z',
    });

    const attempt = httpTesting.expectOne('/api/engine-challenge/challenges/chal-1/intentos');
    expect(attempt.request.body).toEqual({
      course_id: 'c-1',
      node_id: 'n-1',
      attempt_type: 'LIVES',
    });
    attempt.flush({ attempt_id: 'att-8', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
    expect(navigate).toHaveBeenCalled();
  });

  it('a pre-check it cannot consult shows no global error before the Motor decides', () => {
    service.open(command);

    httpTesting
      .expectOne(gateUrl)
      .flush(
        { type: '/errors/route-not-found', title: 'Not Found', status: 404 },
        { status: 404, statusText: 'Not Found' },
      );

    expect(toastError).not.toHaveBeenCalled();
    httpTesting
      .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
      .flush({ attempt_id: 'att-9', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
    expect(navigate).toHaveBeenCalled();
  });

  it('skips a gate it cannot evaluate and lets the Motor decide, keeping the node challenge', () => {
    service.open(command);

    httpTesting
      .expectOne(gateUrl)
      .flush(
        { type: 'about:blank', title: 'Forbidden', status: 403 },
        { status: 403, statusText: 'Forbidden' },
      );

    const attempt = httpTesting.expectOne('/api/engine-challenge/challenges/chal-1/intentos');
    expect(attempt.request.body).toEqual({
      course_id: 'c-1',
      node_id: 'n-1',
      attempt_type: 'NORMAL',
    });
    attempt.flush({ attempt_id: 'att-2', challenge_id: 'chal-1', status: 'IN_PROGRESS' });

    expect(navigate).toHaveBeenCalledWith(['/challenges/practical/attempts', 'att-2'], {
      queryParams: { desafioId: 'chal-1', alumnoId: 'stu-1', courseId: 'c-1', sectionId: 's-1' },
      replaceUrl: true,
    });
  });

  it.each([
    ['RECOVERY', 'LIVES'],
    ['LLM', 'LLM'],
    ['STANDARD', 'NORMAL'],
  ] as const)(
    'derives the attempt_type from a %s node when the gate cannot be evaluated',
    (livesPolicy, attemptType) => {
      service.open({ ...command, livesPolicy });

      httpTesting
        .expectOne(gateUrl)
        .flush(
          { type: 'about:blank', title: 'Forbidden', status: 403 },
          { status: 403, statusText: 'Forbidden' },
        );

      const attempt = httpTesting.expectOne('/api/engine-challenge/challenges/chal-1/intentos');
      expect(attempt.request.body).toEqual({
        course_id: 'c-1',
        node_id: 'n-1',
        attempt_type: attemptType,
      });
      attempt.flush({ attempt_id: 'att-5', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
    },
  );

  it('keeps the gate attempt_type over the node lives policy when the gate answers', () => {
    service.open({ ...command, livesPolicy: 'RECOVERY' });

    httpTesting.expectOne(gateUrl).flush({
      data: { eligible: true, reason: null, challenge_id: 'chal-1', attempt_type: 'NORMAL' },
      success: true,
      timestamp: '2026-10-11T00:00:00Z',
    });

    const attempt = httpTesting.expectOne('/api/engine-challenge/challenges/chal-1/intentos');
    expect(attempt.request.body).toEqual({
      course_id: 'c-1',
      node_id: 'n-1',
      attempt_type: 'NORMAL',
    });
    attempt.flush({ attempt_id: 'att-6', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
  });

  it('keeps the session and opens the attempt when the gate returns not-authenticated', () => {
    service.open(command);

    httpTesting
      .expectOne(gateUrl)
      .flush(
        { type: '/errors/not-authenticated', title: 'Not Authenticated', status: 401 },
        { status: 401, statusText: 'Unauthorized' },
      );

    expect(clearLocalSession).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalledWith(
      ['/challenges/practical/attempts', expect.anything()],
      expect.anything(),
    );

    httpTesting
      .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
      .flush({ attempt_id: 'att-401', challenge_id: 'chal-1', status: 'IN_PROGRESS' });

    expect(navigate).toHaveBeenCalledWith(['/challenges/practical/attempts', 'att-401'], {
      queryParams: { desafioId: 'chal-1', alumnoId: 'stu-1', courseId: 'c-1', sectionId: 's-1' },
      replaceUrl: true,
    });
    expect(service.opening()).toBe(false);
  });

  it('never lets a second click open a second attempt while the round-trip is in flight', () => {
    service.open(command);
    service.open(command);

    httpTesting.expectOne(gateUrl).flush({
      data: { eligible: true, reason: null, challenge_id: 'chal-1', attempt_type: 'NORMAL' },
      success: true,
      timestamp: '2026-10-11T00:00:00Z',
    });

    httpTesting
      .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
      .flush({ attempt_id: 'att-3', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
  });

  it('maps an unknown gate reason to the generic message instead of breaking', () => {
    service.open(command);

    httpTesting.expectOne(gateUrl).flush({
      data: {
        eligible: false,
        reason: 'brand_new_reason',
        challenge_id: null,
        attempt_type: 'NORMAL',
      },
      success: true,
      timestamp: '2026-10-11T00:00:00Z',
    });

    httpTesting.expectNone('/api/engine-challenge/challenges/chal-1/intentos');
    expect(toastInfo).toHaveBeenCalledWith(expect.stringContaining('No disponible'));
  });

  it('uses the logged-in student id for different students (T-14.1)', () => {
    currentUserSignal.set({ id: 'stu-alpha' });
    service.open(command);

    const gateAlpha = httpTesting.expectOne(gateUrl);
    gateAlpha.flush({
      data: { eligible: true, reason: null, challenge_id: 'chal-1', attempt_type: 'NORMAL' },
      success: true,
      timestamp: '2026-10-11T00:00:00Z',
    });
    httpTesting
      .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
      .flush({ attempt_id: 'att-alpha', challenge_id: 'chal-1', status: 'IN_PROGRESS' });

    expect(navigate).toHaveBeenCalledWith(['/challenges/practical/attempts', 'att-alpha'], {
      queryParams: {
        desafioId: 'chal-1',
        alumnoId: 'stu-alpha',
        courseId: 'c-1',
        sectionId: 's-1',
      },
      replaceUrl: true,
    });

    currentUserSignal.set({ id: 'stu-beta' });
    service.open(command);

    const gateBeta = httpTesting.expectOne(gateUrl);
    gateBeta.flush({
      data: { eligible: true, reason: null, challenge_id: 'chal-1', attempt_type: 'NORMAL' },
      success: true,
      timestamp: '2026-10-11T00:00:00Z',
    });
    httpTesting
      .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
      .flush({ attempt_id: 'att-beta', challenge_id: 'chal-1', status: 'IN_PROGRESS' });

    expect(navigate).toHaveBeenCalledWith(['/challenges/practical/attempts', 'att-beta'], {
      queryParams: {
        desafioId: 'chal-1',
        alumnoId: 'stu-beta',
        courseId: 'c-1',
        sectionId: 's-1',
      },
      replaceUrl: true,
    });
  });

  it('refuses to open an attempt without a session and announces error via ToastService (T-14.1)', () => {
    currentUserSignal.set(null);
    service.open(command);

    expect(toastError).toHaveBeenCalledWith(expect.stringContaining('Iniciá sesión'));
    httpTesting.expectNone(gateUrl);
    httpTesting.expectNone('/api/engine-challenge/challenges/chal-1/intentos');
    expect(navigate).not.toHaveBeenCalled();
    expect(service.opening()).toBe(false);
  });

  it.each([
    ['origin_unavailable', 'No pudimos verificar si podés entrar'],
    ['date_restricted', 'no está habilitado por fecha'],
    ['challenge_unavailable', 'ya no está disponible'],
  ])(
    'shows the %s gate reason in words instead of the generic one (HT-31, HT-32)',
    (reason, text) => {
      service.open(theoretical);

      httpTesting.expectOne(gateUrl).flush({
        data: { eligible: false, reason, challenge_id: 'chal-1', attempt_type: 'NORMAL' },
        success: true,
        timestamp: '2026-10-16T00:00:00Z',
      });

      httpTesting.expectNone('/api/engine-challenge/challenges/chal-1/intentos');
      expect(toastInfo).toHaveBeenCalledWith(expect.stringContaining(text));
      expect(toastInfo).not.toHaveBeenCalledWith(
        expect.stringContaining('No disponible por ahora'),
      );
    },
  );

  /** The student cannot read the gate (service only): the Motor's refusal brings the reason. */
  function skipTheGate(): void {
    httpTesting
      .expectOne(gateUrl)
      .flush(
        { type: 'about:blank', title: 'Forbidden', status: 403 },
        { status: 403, statusText: 'Forbidden' },
      );
  }

  it('shows the gate reason the Motor forwards on student-not-eligible, without a global toast', () => {
    service.open(theoretical);
    skipTheGate();
    const errorsBeforeMotor = toastError.mock.calls.length;

    httpTesting.expectOne('/api/engine-challenge/challenges/chal-1/intentos').flush(
      {
        type: '/errors/student-not-eligible',
        title: 'Student not eligible',
        status: 403,
        detail: 'The student is not eligible to start this challenge.',
        reason: 'origin_unavailable',
      },
      { status: 403, statusText: 'Forbidden' },
    );

    expect(toastInfo).toHaveBeenCalledWith(
      expect.stringContaining('No pudimos verificar si podés entrar'),
    );
    expect(toastError.mock.calls.length).toBe(errorsBeforeMotor);
    expect(navigate).not.toHaveBeenCalled();
    expect(service.opening()).toBe(false);
  });

  it('falls back to the generic reason when the Motor refusal brings none', () => {
    service.open(theoretical);
    skipTheGate();

    httpTesting
      .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
      .flush(
        { type: '/errors/student-not-eligible', title: 'Student not eligible', status: 403 },
        { status: 403, statusText: 'Forbidden' },
      );

    expect(toastInfo).toHaveBeenCalledWith(expect.stringContaining('No disponible por ahora'));
  });

  it('tells the student to configure the Git provider named by the business code', () => {
    service.open(theoretical);
    skipTheGate();

    httpTesting.expectOne('/api/engine-challenge/challenges/chal-1/intentos').flush(
      {
        type: 'https://tpi.utn.frc/errors/student-git-not-configured',
        title: 'Unprocessable Entity',
        status: 422,
        code: 'PRACTICAL_STUDENT_GIT_NOT_CONFIGURED',
        params: { provider: 'github' },
      },
      { status: 422, statusText: 'Unprocessable Entity' },
    );

    expect(toastError).toHaveBeenLastCalledWith('Debés configurar tu cuenta de GitHub primero.');
    expect(navigate).not.toHaveBeenCalled();
    expect(service.opening()).toBe(false);
  });

  it('never shows a provider value the backend sends without validating it', () => {
    service.open(theoretical);
    skipTheGate();

    httpTesting.expectOne('/api/engine-challenge/challenges/chal-1/intentos').flush(
      {
        type: 'https://tpi.utn.frc/errors/student-git-not-configured',
        title: 'Unprocessable Entity',
        status: 422,
        code: 'PRACTICAL_STUDENT_GIT_NOT_CONFIGURED',
        params: { provider: '<script>evil</script>' },
      },
      { status: 422, statusText: 'Unprocessable Entity' },
    );

    expect(toastError).toHaveBeenLastCalledWith('Debés configurar tu cuenta de Git primero.');
    expect(toastError).not.toHaveBeenCalledWith(expect.stringContaining('script'));
  });

  it('falls back to Git when the provider is an inherited object key', () => {
    service.open(theoretical);
    skipTheGate();

    httpTesting.expectOne('/api/engine-challenge/challenges/chal-1/intentos').flush(
      {
        type: 'https://tpi.utn.frc/errors/student-git-not-configured',
        title: 'Unprocessable Entity',
        status: 422,
        code: 'PRACTICAL_STUDENT_GIT_NOT_CONFIGURED',
        params: { provider: 'constructor' },
      },
      { status: 422, statusText: 'Unprocessable Entity' },
    );

    expect(toastError).toHaveBeenLastCalledWith('Debés configurar tu cuenta de Git primero.');
  });

  it('shows any other Motor error once, in our own words and not the server text', () => {
    service.open(theoretical);
    skipTheGate();
    const errorsBeforeMotor = toastError.mock.calls.length;

    httpTesting
      .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
      .flush(
        { type: '/errors/attempts-exhausted', title: 'Attempts exhausted', status: 409 },
        { status: 409, statusText: 'Conflict' },
      );

    expect(toastError.mock.calls.length).toBe(errorsBeforeMotor + 1);
    expect(toastError).toHaveBeenLastCalledWith(
      'No te quedan intentos disponibles para este desafío.',
    );
    expect(toastInfo).not.toHaveBeenCalledWith(expect.stringContaining('No se pudo abrir'));
  });
  it('tells the student that the teacher has not validated the challenge yet', () => {
    service.open(theoretical);
    skipTheGate();
    const errorsBeforeMotor = toastError.mock.calls.length;

    httpTesting.expectOne('/api/engine-challenge/challenges/chal-1/intentos').flush(
      {
        type: '/errors/refactoring-baseline-not-ready',
        title: 'Baseline not ready',
        status: 409,
      },
      { status: 409, statusText: 'Conflict' },
    );

    expect(toastError.mock.calls.length).toBe(errorsBeforeMotor + 1);
    expect(toastError).toHaveBeenLastCalledWith(
      'El docente todavía no terminó de validar este desafío. Volvé a intentarlo más tarde.',
    );
  });

  it('tells the student that a challenge just saved is still being prepared', () => {
    service.open(theoretical);
    skipTheGate();
    const errorsBeforeMotor = toastError.mock.calls.length;

    httpTesting.expectOne('/api/engine-challenge/challenges/chal-1/intentos').flush(
      {
        type: 'https://tpi.utn.frc/errors/conflict',
        title: 'Conflict',
        status: 409,
        code: 'ENGINE_CHALLENGE_UNAVAILABLE',
      },
      { status: 409, statusText: 'Conflict' },
    );

    expect(toastError.mock.calls.length).toBe(errorsBeforeMotor + 1);
    expect(toastError).toHaveBeenLastCalledWith(
      'Este desafío todavía se está preparando. Probá de nuevo en uno o dos minutos.',
    );
  });

  describe('instant launch screen (practical nodes)', () => {
    const intentos = '/api/engine-challenge/challenges/chal-1/intentos';
    const eligible = {
      data: { eligible: true, reason: null, challenge_id: 'chal-1', attempt_type: 'NORMAL' },
      success: true,
      timestamp: '2026-10-17T00:00:00Z',
    };
    let handoff: PracticalLaunchHandoff;

    beforeEach(() => {
      handoff = TestBed.inject(PracticalLaunchHandoff);
    });

    const originRefusal = {
      ...eligible,
      data: { ...eligible.data, eligible: false, reason: 'origin_unavailable' },
    };

    it('keeps an origin refusal recoverable without creating an attempt or leaving the screen', () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(originRefusal);
      expect(handoff.progress()?.phase).toBe('failed');
      expect(handoff.progress()?.failure).toContain('servicio');
      expect(service.opening()).toBe(false);
      expect(navigate).toHaveBeenCalledTimes(1);
      expect(toastInfo).not.toHaveBeenCalled();
      httpTesting.expectNone(intentos);
    });

    it('rechecks an unavailable origin on retry and creates one attempt only after recovery', () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(originRefusal);
      handoff.retry();
      expect(handoff.progress()?.phase).toBe('preparing');
      handoff.retry();
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(originRefusal);
      httpTesting.expectNone(intentos);
      expect(handoff.progress()?.phase).toBe('failed');
      handoff.retry();
      httpTesting.expectOne(gateUrl).flush(eligible);
      handoff.retry();
      const attempt = httpTesting.expectOne(intentos);
      expect(attempt.request.body).toEqual({
        course_id: 'c-1',
        node_id: 'n-1',
        attempt_type: 'NORMAL',
      });
      attempt.flush({ attempt_id: 'att-recovered', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
      expect(navigate).toHaveBeenLastCalledWith(
        ['/challenges/practical/attempts', 'att-recovered'],
        expect.objectContaining({
          queryParams: {
            desafioId: 'chal-1',
            alumnoId: 'stu-1',
            courseId: 'c-1',
            sectionId: 's-1',
          },
        }),
      );
    });

    it('retries only Motor when Motor reports the unavailable origin after a successful precheck', () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(eligible);
      httpTesting.expectOne(intentos).flush(
        {
          type: '/errors/student-not-eligible',
          status: 403,
          reason: 'origin_unavailable',
          detail: 'private origin diagnostic',
        },
        { status: 403, statusText: 'Forbidden' },
      );
      expect(handoff.progress()?.phase).toBe('failed');
      expect(handoff.progress()?.failure).not.toContain('private origin diagnostic');
      handoff.retry();
      httpTesting.expectNone(gateUrl);
      httpTesting.expectOne(intentos).flush({
        attempt_id: 'att-motor-retry',
        challenge_id: 'chal-1',
        status: 'IN_PROGRESS',
      });
    });

    it('keeps Motor authoritative when the courtesy precheck is unavailable', () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush({}, { status: 503, statusText: 'Unavailable' });
      httpTesting.expectOne(intentos).flush(
        {
          type: '/errors/student-not-eligible',
          status: 403,
          reason: 'origin_unavailable',
        },
        { status: 403, statusText: 'Forbidden' },
      );
      expect(handoff.progress()?.phase).toBe('failed');
      expect(handoff.progress()?.failure).toContain('No pudimos verificar');
      handoff.retry();
      httpTesting.expectNone(gateUrl);
      httpTesting.expectOne(intentos).flush({
        attempt_id: 'att-origin-up',
        challenge_id: 'chal-1',
        status: 'IN_PROGRESS',
      });
    });

    it('allows a theoretical node to be opened again after its origin recovers', () => {
      service.open(theoretical);
      httpTesting.expectOne(gateUrl).flush(originRefusal);
      expect(handoff.progress()).toBeNull();
      expect(navigate).not.toHaveBeenCalled();
      service.open(theoretical);
      httpTesting.expectOne(gateUrl).flush(eligible);
      httpTesting.expectOne(intentos).flush({
        attempt_id: 'att-theory-recovered',
        challenge_id: 'chal-1',
        status: 'IN_PROGRESS',
      });
      expect(navigate).toHaveBeenCalledWith(
        ['/challenges/theoretical/attempts', 'att-theory-recovered'],
        { queryParams: { courseId: 'c-1', sectionId: 's-1' } },
      );
    });

    it('does not restore an origin failure screen after the student leaves', () => {
      service.open(command);
      handoff.leave();
      httpTesting.expectOne(gateUrl).flush(originRefusal);
      expect(handoff.progress()).toBeNull();
      expect(navigate).toHaveBeenCalledTimes(1);
      httpTesting.expectNone(intentos);
    });

    it.each([null, { id: 'another-student' }])(
      'does not retry an origin refusal after the session changes to %s',
      currentUser => {
        service.open(command);
        httpTesting.expectOne(gateUrl).flush(originRefusal);
        currentUserSignal.set(currentUser);
        handoff.retry();
        httpTesting.expectNone(gateUrl);
        httpTesting.expectNone(intentos);
        expect(service.opening()).toBe(false);
        expect(toastError).toHaveBeenCalledTimes(1);
      },
    );

    it('does not create an attempt for a precheck belonging to a previous session', () => {
      service.open(command);
      currentUserSignal.set({ id: 'another-student' });
      httpTesting.expectOne(gateUrl).flush(eligible);
      httpTesting.expectNone(intentos);
      expect(service.opening()).toBe(false);
    });

    it('moves to the preparing screen on the click, before the gate or the Motor answer', () => {
      service.open(command);

      // Nothing has been answered yet: the screen is the answer to the click.
      expect(navigate).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith(['/challenges/practical/launch', 'chal-1'], {
        queryParams: { courseId: 'c-1', sectionId: 's-1' },
      });
      expect(handoff.progress()).toEqual({
        challengeId: 'chal-1',
        phase: 'preparing',
        failure: null,
      });
      httpTesting.expectNone(intentos);

      httpTesting.expectOne(gateUrl).flush(eligible);

      expect(navigate).toHaveBeenCalledTimes(1);
      expect(service.opening()).toBe(true);
      httpTesting.expectOne(intentos);
    });

    it('does not wait for a gate that never answers: it times out and asks the Motor anyway', () => {
      vi.useFakeTimers();
      try {
        service.open(command);
        expect(navigate).toHaveBeenCalledTimes(1);
        const gate = httpTesting.expectOne(gateUrl);

        vi.advanceTimersByTime(GATE_PRECHECK_TIMEOUT_MS - 1);
        httpTesting.expectNone(intentos);
        vi.advanceTimersByTime(1);

        expect(gate.cancelled).toBe(true);
        httpTesting.expectOne(intentos).flush({
          attempt_id: 'att-slow',
          challenge_id: 'chal-1',
          status: 'IN_PROGRESS',
        });
        expect(navigate).toHaveBeenLastCalledWith(
          ['/challenges/practical/attempts', 'att-slow'],
          expect.objectContaining({ replaceUrl: true }),
        );
      } finally {
        vi.useRealTimers();
      }
    });

    it('leaves the preparing screen with the reason when the gate refuses', () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush({
        ...eligible,
        data: { ...eligible.data, eligible: false, reason: 'no_lives' },
      });

      expect(toastInfo).toHaveBeenCalledWith(expect.stringContaining('vidas'));
      expect(handoff.progress()).toBeNull();
      expect(navigate).toHaveBeenLastCalledWith(['/roadmap/play', 'c-1', 's-1'], {
        replaceUrl: true,
      });
      httpTesting.expectNone(intentos);
      expect(service.opening()).toBe(false);
    });

    it('goes back in history when the gate refuses and the node names no unit', () => {
      service.open({ ...command, sectionId: undefined });
      httpTesting.expectOne(gateUrl).flush({
        ...eligible,
        data: { ...eligible.data, eligible: false, reason: 'no_lives' },
      });

      expect(locationBack).toHaveBeenCalledTimes(1);
      expect(handoff.progress()).toBeNull();
    });

    it('follows the challenge the gate names when it differs from the node one', () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush({
        ...eligible,
        data: { ...eligible.data, challenge_id: 'chal-2' },
      });

      expect(handoff.progress()?.challengeId).toBe('chal-2');
      expect(navigate).toHaveBeenLastCalledWith(['/challenges/practical/launch', 'chal-2'], {
        queryParams: { courseId: 'c-1', sectionId: 's-1' },
        replaceUrl: true,
      });
      httpTesting.expectOne('/api/engine-challenge/challenges/chal-2/intentos');
    });

    it('replaces the preparing entry with the attempt and hands over one automatic code request', async () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(eligible);
      httpTesting
        .expectOne(intentos)
        .flush({ attempt_id: 'att-1', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
      // Nothing is handed over until the router confirms the navigation.
      expect(handoff.consumeCodeRequest('att-1')).toBe(false);
      await new Promise<void>(resolve => setTimeout(resolve, 0));

      expect(navigate).toHaveBeenLastCalledWith(['/challenges/practical/attempts', 'att-1'], {
        queryParams: { desafioId: 'chal-1', alumnoId: 'stu-1', courseId: 'c-1', sectionId: 's-1' },
        replaceUrl: true,
      });
      expect(handoff.progress()).toBeNull();
      expect(handoff.consumeCodeRequest('att-1')).toBe(true);
      expect(handoff.consumeCodeRequest('att-1')).toBe(false);
      expect(service.opening()).toBe(false);
    });

    it('never opens a second attempt on a double click during the wait', () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(eligible);
      service.open(command);

      httpTesting.expectNone(gateUrl);
      httpTesting.expectOne(intentos);
      expect(navigate).toHaveBeenCalledTimes(1);
    });

    it('shows a refusal on the preparing screen, with no toast, and retries only the Motor call', () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(eligible);
      httpTesting
        .expectOne(intentos)
        .flush(
          { type: '/errors/attempts-exhausted', title: 'Attempts exhausted', status: 409 },
          { status: 409, statusText: 'Conflict' },
        );

      expect(handoff.progress()?.phase).toBe('failed');
      expect(handoff.progress()?.failure).toBeTruthy();
      expect(toastError).not.toHaveBeenCalled();
      expect(service.opening()).toBe(false);

      handoff.retry();
      expect(handoff.progress()?.phase).toBe('preparing');
      expect(service.opening()).toBe(true);
      httpTesting.expectNone(gateUrl);
      httpTesting
        .expectOne(intentos)
        .flush({ attempt_id: 'att-2', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
      expect(navigate).toHaveBeenLastCalledWith(
        ['/challenges/practical/attempts', 'att-2'],
        expect.objectContaining({ replaceUrl: true }),
      );
    });

    it('explains on the preparing screen that the Git account is missing', () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(eligible);
      httpTesting.expectOne(intentos).flush(
        {
          detail: 'The student has no Git account configured for the course provider',
          instance: '/api/practical-challenge/attempts',
          status: 422,
          title: 'Unprocessable Entity',
          type: 'https://tpi.utn.frc/errors/student-git-not-configured',
          code: 'PRACTICAL_STUDENT_GIT_NOT_CONFIGURED',
          params: { provider: 'github' },
          error: 'Unprocessable Entity',
          message: 'The student has no Git account configured for the course provider',
          errors: [],
          timestamp: '2026-10-21T10:48:31Z',
        },
        { status: 422, statusText: 'Unprocessable Entity' },
      );

      expect(handoff.progress()?.phase).toBe('failed');
      expect(handoff.progress()?.failure).toBe('Debés configurar tu cuenta de GitHub primero.');
      expect(handoff.progress()?.gitLinkRequired).toBe(true);
      expect(toastError).not.toHaveBeenCalled();
    });

    it('uses HTTP validation guidance without inferring a Git refusal from a legacy body with no business code', () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(eligible);
      httpTesting.expectOne(intentos).flush(
        {
          type: 'https://tpi.utn.frc/errors/student-git-not-configured',
          title: 'Unprocessable Entity',
          status: 422,
          params: { provider: 'github' },
        },
        { status: 422, statusText: 'Unprocessable Entity' },
      );

      expect(handoff.progress()?.failure).toBe(
        'No pudimos preparar el intento con estos datos. Volvé al nodo del curso e intentá abrirlo desde ahí.',
      );
      expect(handoff.progress()?.gitLinkRequired).toBe(false);
      expect(handoff.progress()?.failure).not.toContain('GitHub');
      expect(handoff.progress()?.failure).not.toContain('configurar tu cuenta');
    });

    it('explains a student-not-eligible refusal with the gate reason on the screen', () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(eligible);
      httpTesting.expectOne(intentos).flush(
        {
          type: '/errors/student-not-eligible',
          title: 'Student not eligible',
          status: 403,
          reason: 'no_lives',
        },
        { status: 403, statusText: 'Forbidden' },
      );

      expect(handoff.progress()?.failure).toContain('vidas');
    });

    it('keeps the request alive when the preparing screen is left and announces the attempt', () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(eligible);
      const request = httpTesting.expectOne(intentos);

      handoff.leave();

      expect(request.cancelled).toBe(false);
      expect(service.opening()).toBe(true);
      expect(handoff.progress()).toBeNull();

      request.flush({ attempt_id: 'att-late', challenge_id: 'chal-1', status: 'IN_PROGRESS' });

      // It is never opened behind the student's back: a notice offers it.
      expect(navigate).not.toHaveBeenCalledWith(
        ['/challenges/practical/attempts', 'att-late'],
        expect.anything(),
      );
      expect(handoff.lateAttempt()).toEqual({
        attemptId: 'att-late',
        queryParams: { desafioId: 'chal-1', alumnoId: 'stu-1', courseId: 'c-1', sectionId: 's-1' },
      });
      expect(service.opening()).toBe(false);
      expect(handoff.consumeCodeRequest('att-late')).toBe(false);
    });

    it('leaving before the gate answers still creates the attempt and announces it', () => {
      service.open(command);
      handoff.leave();
      httpTesting.expectOne(gateUrl).flush(eligible);

      httpTesting
        .expectOne(intentos)
        .flush({ attempt_id: 'att-early-exit', challenge_id: 'chal-1', status: 'IN_PROGRESS' });

      expect(handoff.lateAttempt()?.attemptId).toBe('att-early-exit');
    });

    it('shows the refusal of a request that outlived the screen as a toast', () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(eligible);
      const request = httpTesting.expectOne(intentos);
      handoff.leave();

      request.flush(
        { type: '/errors/attempts-exhausted', title: 'Attempts exhausted', status: 409 },
        { status: 409, statusText: 'Conflict' },
      );

      expect(toastError).toHaveBeenCalledWith(
        'No te quedan intentos disponibles para este desafío.',
      );
      expect(handoff.lateAttempt()).toBeNull();
    });

    it.each([
      [403, 'permiso'],
      [429, 'demasiadas solicitudes'],
      [422, 'estos datos'],
      [404, 'ya no está disponible'],
      [500, 'no responde'],
    ])(
      'explains status %s when preparing an attempt without exposing server details',
      (status, message) => {
        service.open(command);
        httpTesting.expectOne(gateUrl).flush(eligible);
        httpTesting.expectOne(intentos).flush(
          {
            type: 'about:blank',
            status: Number(status),
            title: 'PRIVATE',
            detail: 'PRIVATE DETAIL',
          },
          { status: Number(status), statusText: 'Error' },
        );
        expect(handoff.progress()?.failure).toContain(String(message));
        expect(handoff.progress()?.failure).not.toContain('PRIVATE');
      },
    );

    it('tells apart an exhausted attempt count (409) from an unavailable service (503)', () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(eligible);
      httpTesting
        .expectOne(intentos)
        .flush(
          { type: '/errors/attempts-exhausted', title: 'Attempts exhausted', status: 409 },
          { status: 409, statusText: 'Conflict' },
        );
      const exhausted = handoff.progress()?.failure;
      expect(exhausted).toBe('No te quedan intentos disponibles para este desafío.');

      handoff.retry();
      httpTesting.expectOne(intentos).flush(
        {
          detail: 'The student identity could not be resolved',
          instance: '/api/practical-challenge/attempts',
          status: 503,
          title: 'Service Unavailable',
          type: 'https://tpi.utn.frc/errors/identity-unavailable',
          code: 'SERVICE_UNAVAILABLE',
          params: { dependency: 'identity' },
          error: 'Service Unavailable',
          message: 'The student identity could not be resolved',
          errors: [],
          timestamp: '2026-10-21T10:48:30Z',
        },
        { status: 503, statusText: 'Service Unavailable' },
      );

      const unavailable = handoff.progress()?.failure;
      expect(unavailable).toContain('no responde');
      expect(unavailable).not.toContain('The student identity could not be resolved');
      expect(unavailable).not.toBe(exhausted);
    });

    it('shows a theoretical node without the preparing screen', () => {
      service.open(theoretical);
      expect(navigate).not.toHaveBeenCalled();
      expect(handoff.progress()).toBeNull();

      httpTesting.expectOne(gateUrl).flush(eligible);
      expect(handoff.progress()).toBeNull();
      httpTesting
        .expectOne(intentos)
        .flush({ attempt_id: 'att-t', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
      expect(navigate).toHaveBeenCalledWith(['/challenges/theoretical/attempts', 'att-t'], {
        queryParams: { courseId: 'c-1', sectionId: 's-1' },
      });
    });

    it('shows a generic student-facing message for an unmapped theoretical Motor 409', () => {
      service.open(theoretical);
      httpTesting.expectOne(gateUrl).flush(eligible);
      httpTesting
        .expectOne(intentos)
        .flush(
          { type: '/errors/attempt-conflict', title: 'Conflict', status: 409 },
          { status: 409, statusText: 'Conflict' },
        );

      expect(toastError).toHaveBeenCalledWith(
        'Ocurrió un problema al preparar tu intento. Intentá de nuevo en unos instantes.',
      );
    });

    it('re-attaches to the attempt in flight when the student clicks the node again', async () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(eligible);
      const request = httpTesting.expectOne(intentos);

      // The student left the preparing screen while the Motor was still creating the attempt.
      handoff.leave();
      expect(handoff.progress()).toBeNull();
      expect(service.opening()).toBe(true);
      navigate.mockClear();

      service.open(command);

      // The click is not dropped: it returns to the preparing screen of the same request.
      expect(navigate).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith(['/challenges/practical/launch', 'chal-1'], {
        queryParams: { courseId: 'c-1', sectionId: 's-1' },
      });
      expect(handoff.progress()).toEqual({
        challengeId: 'chal-1',
        phase: 'preparing',
        failure: null,
      });
      // A second Motor creation is never requested: only the original one exists.
      httpTesting.expectNone(gateUrl);
      httpTesting.expectNone(intentos);

      request.flush({ attempt_id: 'att-late', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
      await new Promise<void>(resolve => setTimeout(resolve, 0));

      // The original request now takes the student to its attempt instead of a late notice.
      expect(navigate).toHaveBeenLastCalledWith(['/challenges/practical/attempts', 'att-late'], {
        queryParams: { desafioId: 'chal-1', alumnoId: 'stu-1', courseId: 'c-1', sectionId: 's-1' },
        replaceUrl: true,
      });
      expect(handoff.lateAttempt()).toBeNull();
      expect(handoff.progress()).toBeNull();
      expect(service.opening()).toBe(false);
      httpTesting.expectNone(intentos);
    });

    it('shows the refusal of the original request on the screen after the student comes back', async () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(eligible);
      const request = httpTesting.expectOne(intentos);

      handoff.leave();
      service.open(command);
      expect(handoff.progress()?.phase).toBe('preparing');

      request.flush(
        { type: '/errors/attempts-exhausted', title: 'Attempts exhausted', status: 409 },
        { status: 409, statusText: 'Conflict' },
      );
      await new Promise<void>(resolve => setTimeout(resolve, 0));

      // The refusal belongs to the screen the student just returned to, not to a toast.
      expect(handoff.progress()?.phase).toBe('failed');
      expect(handoff.progress()?.failure).toBe(
        'No te quedan intentos disponibles para este desafío.',
      );
      expect(toastError).not.toHaveBeenCalled();
      expect(service.opening()).toBe(false);
      httpTesting.expectNone(intentos);

      // The retry is a real affordance again: one new Motor creation, still without the gate.
      handoff.retry();
      expect(handoff.progress()?.phase).toBe('preparing');
      expect(service.opening()).toBe(true);
      httpTesting.expectNone(gateUrl);
      httpTesting
        .expectOne(intentos)
        .flush({ attempt_id: 'att-retry', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
      expect(navigate).toHaveBeenLastCalledWith(
        ['/challenges/practical/attempts', 'att-retry'],
        expect.objectContaining({ replaceUrl: true }),
      );
    });

    it('re-attaches even while the gate is still being asked and opens the attempt it creates', async () => {
      service.open(command);
      handoff.leave();
      expect(handoff.progress()).toBeNull();

      service.open(command);
      expect(navigate).toHaveBeenCalledTimes(2);
      expect(handoff.progress()?.phase).toBe('preparing');

      httpTesting.expectOne(gateUrl).flush(eligible);
      httpTesting
        .expectOne(intentos)
        .flush({ attempt_id: 'att-back', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
      await new Promise<void>(resolve => setTimeout(resolve, 0));

      expect(navigate).toHaveBeenLastCalledWith(['/challenges/practical/attempts', 'att-back'], {
        queryParams: { desafioId: 'chal-1', alumnoId: 'stu-1', courseId: 'c-1', sectionId: 's-1' },
        replaceUrl: true,
      });
      expect(handoff.lateAttempt()).toBeNull();
      expect(handoff.progress()).toBeNull();
      expect(service.opening()).toBe(false);
    });

    it('does not take a click on another challenge into the attempt already in flight', () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(eligible);
      const request = httpTesting.expectOne(intentos);

      handoff.leave();
      navigate.mockClear();

      service.open({ ...command, nodeId: 'n-2', challengeId: 'chal-2' });

      // The click is acknowledged but it does not hijack the pending attempt or start another one.
      expect(toastInfo).toHaveBeenCalledWith('Abriendo el desafío…');
      expect(navigate).not.toHaveBeenCalled();
      expect(handoff.progress()).toBeNull();
      httpTesting.expectNone('/api/roadmap/courses/c-1/nodes/n-2/eligibility');
      httpTesting.expectNone('/api/engine-challenge/challenges/chal-2/intentos');

      request.flush({ attempt_id: 'att-original', challenge_id: 'chal-1', status: 'IN_PROGRESS' });

      // The original attempt finishes as a late notice, never opening over the other click.
      expect(navigate).not.toHaveBeenCalled();
      expect(handoff.lateAttempt()?.attemptId).toBe('att-original');
      expect(service.opening()).toBe(false);
    });

    it('never takes another account into the attempt of the previous student', () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(eligible);
      const request = httpTesting.expectOne(intentos);

      handoff.leave();
      currentUserSignal.set({ id: 'stu-2' });
      navigate.mockClear();

      service.open(command);

      // The new session is told something is opening, but it is not moved into the old attempt.
      expect(toastInfo).toHaveBeenCalledWith('Abriendo el desafío…');
      expect(navigate).not.toHaveBeenCalled();
      expect(handoff.progress()).toBeNull();
      httpTesting.expectNone(gateUrl);
      // Only the original student's request is still in flight: no new one for the new session.
      expect(httpTesting.match(intentos)).toEqual([]);

      request.flush({ attempt_id: 'att-first', challenge_id: 'chal-1', status: 'IN_PROGRESS' });

      expect(navigate).not.toHaveBeenCalled();
      expect(service.opening()).toBe(false);
    });

    interface DeferredNavigation {
      settle: (opened: boolean) => void;
      reject: () => void;
    }

    function deferNavigation(): DeferredNavigation {
      let settle!: (opened: boolean) => void;
      let reject!: (error: unknown) => void;
      navigate.mockReturnValueOnce(
        new Promise<boolean>((resolve, fail) => {
          settle = resolve;
          reject = fail;
        }),
      );
      return { settle, reject: () => reject(new Error('guard')) };
    }

    async function flushMicrotasks(): Promise<void> {
      await new Promise<void>(resolve => setTimeout(resolve, 0));
    }

    it.each([
      ['resolves false', (navigation: DeferredNavigation): void => navigation.settle(false)],
      ['rejects', (navigation: DeferredNavigation): void => navigation.reject()],
    ] as const)(
      'keeps the attempt as a late notice when the way back %s after the Motor answered',
      async (_outcome, refuse: (navigation: DeferredNavigation) => void) => {
        service.open(command);
        httpTesting.expectOne(gateUrl).flush(eligible);
        const request = httpTesting.expectOne(intentos);

        handoff.leave();
        navigate.mockClear();

        const navigation = deferNavigation();
        service.open(command);
        expect(navigate).toHaveBeenCalledTimes(1);

        // The Motor answers while the way back to the preparing screen is still unresolved.
        request.flush({ attempt_id: 'att-late', challenge_id: 'chal-1', status: 'IN_PROGRESS' });

        expect(navigate).not.toHaveBeenCalledWith(
          ['/challenges/practical/attempts', 'att-late'],
          expect.anything(),
        );
        expect(handoff.lateAttempt()).toBeNull();

        refuse(navigation);
        await flushMicrotasks();

        // The student never returned: the attempt stays a late notice, never opened behind them.
        expect(navigate).not.toHaveBeenCalledWith(
          ['/challenges/practical/attempts', 'att-late'],
          expect.anything(),
        );
        expect(handoff.lateAttempt()?.attemptId).toBe('att-late');
        expect(handoff.progress()).toBeNull();
        expect(service.opening()).toBe(false);
        expect(handoff.consumeCodeRequest('att-late')).toBe(false);
      },
    );

    it('opens the attempt it created when the way back resolves after the Motor answered', async () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(eligible);
      const request = httpTesting.expectOne(intentos);

      handoff.leave();
      navigate.mockClear();

      const navigation = deferNavigation();
      service.open(command);
      expect(navigate).toHaveBeenCalledTimes(1);

      request.flush({ attempt_id: 'att-back', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
      expect(handoff.lateAttempt()).toBeNull();

      navigation.settle(true);
      await flushMicrotasks();

      expect(navigate).toHaveBeenLastCalledWith(['/challenges/practical/attempts', 'att-back'], {
        queryParams: { desafioId: 'chal-1', alumnoId: 'stu-1', courseId: 'c-1', sectionId: 's-1' },
        replaceUrl: true,
      });
      expect(handoff.lateAttempt()).toBeNull();
      expect(handoff.progress()).toBeNull();
      expect(service.opening()).toBe(false);
      httpTesting.expectNone(intentos);
    });

    it('returns once and creates no second attempt when the student clicks again during the way back', async () => {
      service.open(command);
      httpTesting.expectOne(gateUrl).flush(eligible);
      const request = httpTesting.expectOne(intentos);

      handoff.leave();
      navigate.mockClear();

      const navigation = deferNavigation();
      service.open(command);
      service.open(command);

      // Concurrent clicks share the return already in flight and never send another Motor POST.
      expect(navigate).toHaveBeenCalledTimes(1);
      httpTesting.expectNone(gateUrl);
      httpTesting.expectNone(intentos);

      navigation.settle(true);
      await flushMicrotasks();

      request.flush({
        attempt_id: 'att-concurrent',
        challenge_id: 'chal-1',
        status: 'IN_PROGRESS',
      });

      expect(navigate).toHaveBeenCalledWith(['/challenges/practical/attempts', 'att-concurrent'], {
        queryParams: { desafioId: 'chal-1', alumnoId: 'stu-1', courseId: 'c-1', sectionId: 's-1' },
        replaceUrl: true,
      });
      await flushMicrotasks();
      expect(navigate).toHaveBeenCalledTimes(2);
      expect(handoff.lateAttempt()).toBeNull();
      expect(handoff.progress()).toBeNull();
      expect(service.opening()).toBe(false);
      httpTesting.expectNone(intentos);
    });

    it('leaves the preparing screen when the gate refuses while the way back is unresolved', async () => {
      service.open(command);
      handoff.leave();
      navigate.mockClear();

      const navigation = deferNavigation();
      service.open(command);
      expect(navigate).toHaveBeenCalledTimes(1);

      httpTesting.expectOne(gateUrl).flush({
        ...eligible,
        data: { ...eligible.data, eligible: false, reason: 'no_lives' },
      });

      // Still unresolved: the student is not on the screen yet, so the attempt is not abandoned.
      expect(handoff.progress()?.phase).toBe('preparing');

      navigation.settle(true);
      await flushMicrotasks();

      expect(toastInfo).toHaveBeenCalledWith(expect.stringContaining('vidas'));
      expect(handoff.progress()).toBeNull();
      expect(navigate).toHaveBeenLastCalledWith(['/roadmap/play', 'c-1', 's-1'], {
        replaceUrl: true,
      });
      httpTesting.expectNone(intentos);
      expect(service.opening()).toBe(false);
    });

    it.each([
      [
        'resolves false',
        (): void => {
          navigate.mockResolvedValueOnce(false);
        },
      ],
      [
        'rejects',
        (): void => {
          navigate.mockRejectedValueOnce(new Error('guard'));
        },
      ],
    ] as const)(
      'keeps the attempt late when going back to the preparing screen %s',
      async (_outcome, refuseNavigation) => {
        service.open(command);
        httpTesting.expectOne(gateUrl).flush(eligible);
        const request = httpTesting.expectOne(intentos);

        handoff.leave();
        navigate.mockClear();
        refuseNavigation();

        service.open(command);
        await Promise.resolve();

        // The navigation was refused: the student never returned to the preparing screen.
        expect(handoff.progress()).toBeNull();
        expect(service.opening()).toBe(true);

        request.flush({
          attempt_id: 'att-cancelled',
          challenge_id: 'chal-1',
          status: 'IN_PROGRESS',
        });

        expect(navigate).not.toHaveBeenCalledWith(
          ['/challenges/practical/attempts', 'att-cancelled'],
          expect.anything(),
        );
        expect(handoff.lateAttempt()?.attemptId).toBe('att-cancelled');
        expect(service.opening()).toBe(false);
      },
    );

    describe('the navigation to the created attempt', () => {
      const created = { attempt_id: 'att-nav', challenge_id: 'chal-1', status: 'IN_PROGRESS' };
      const attemptRoute = ['/challenges/practical/attempts', 'att-nav'];

      /** Opens the node and answers the Motor while the next navigation is held by the test. */
      function createAttempt(): void {
        service.open(command);
        httpTesting.expectOne(gateUrl).flush(eligible);
        navigate.mockClear();
        const navigation = deferNavigation();
        navigateGate = navigation;
        httpTesting.expectOne(intentos).flush(created);
      }
      let navigateGate: DeferredNavigation;

      it('hands the attempt over and arms one code request only once the navigation resolves true', async () => {
        createAttempt();

        expect(navigate).toHaveBeenCalledWith(attemptRoute, expect.anything());
        // The router has not answered: nothing is consumed yet.
        expect(handoff.progress()?.phase).toBe('preparing');
        expect(handoff.consumeCodeRequest('att-nav')).toBe(false);

        navigateGate.settle(true);
        await flushMicrotasks();

        expect(handoff.progress()).toBeNull();
        expect(handoff.lateAttempt()).toBeNull();
        expect(handoff.consumeCodeRequest('att-nav')).toBe(true);
        expect(handoff.consumeCodeRequest('att-nav')).toBe(false);
      });

      it.each([
        ['resolves false', (): void => navigateGate.settle(false)],
        ['rejects', (): void => navigateGate.reject()],
      ] as const)(
        'keeps the attempt recoverable through the late notice when the navigation %s',
        async (_outcome, refuse) => {
          createAttempt();

          refuse();
          await flushMicrotasks();

          // Retained and offered, with the params the attempt page needs; no code request armed.
          expect(handoff.lateAttempt()).toEqual({
            attemptId: 'att-nav',
            queryParams: {
              desafioId: 'chal-1',
              alumnoId: 'stu-1',
              courseId: 'c-1',
              sectionId: 's-1',
            },
          });
          expect(handoff.progress()).toBeNull();
          expect(handoff.consumeCodeRequest('att-nav')).toBe(false);
          // The notice can still open it later, which is what arms the request.
          const taken = handoff.takeLate('att-nav');
          expect(taken?.attemptId).toBe('att-nav');
          expect(handoff.consumeCodeRequest('att-nav')).toBe(true);
          // No second attempt was created.
          httpTesting.expectNone(intentos);
          expect(service.opening()).toBe(false);
        },
      );
    });

    describe('re-entering the node whose attempt is still being created', () => {
      it('lets only the same node of the same student click again once the screen was left', () => {
        expect(service.isLocked('n-1')).toBe(false);

        service.open(command);
        httpTesting.expectOne(gateUrl).flush(eligible);
        httpTesting.expectOne(intentos);

        // The preparing screen is still showing it: nothing to re-enter, every control waits.
        expect(service.canReattach('n-1')).toBe(false);
        expect(service.isLocked('n-1')).toBe(true);

        handoff.leave();

        expect(service.canReattach('n-1')).toBe(true);
        expect(service.isLocked('n-1')).toBe(false);
        // A different node would create a second attempt: it stays disabled.
        expect(service.canReattach('n-2')).toBe(false);
        expect(service.isLocked('n-2')).toBe(true);

        // Another account never re-enters the previous one's request.
        currentUserSignal.set({ id: 'stu-2' });
        expect(service.canReattach('n-1')).toBe(false);
        expect(service.isLocked('n-1')).toBe(true);
      });
    });
  });
});
