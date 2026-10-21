import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authInterceptor } from '../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { AuthService } from '../../../../core/auth/auth.service';
import { ToastService } from '../../../../core/services/toast.service';
import { HttpGenericService } from '../../../../core/http';
import { OpenAttemptCommand } from './challenge-attempt.models';
import { CREATING_REPO_MAX_MS, ChallengeAttemptService } from './challenge-attempt.service';

describe('ChallengeAttemptService · gate pre-check + Motor attempt', () => {
  let service: ChallengeAttemptService;
  let httpTesting: HttpTestingController;
  let navigate: ReturnType<typeof vi.fn>;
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
    expect(navigate).not.toHaveBeenCalled();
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
    expect(navigate).not.toHaveBeenCalled();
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
    expect(navigate).not.toHaveBeenCalled();

    httpTesting
      .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
      .flush({ attempt_id: 'att-401', challenge_id: 'chal-1', status: 'IN_PROGRESS' });

    expect(navigate).toHaveBeenCalledWith(['/challenges/practical/attempts', 'att-401'], {
      queryParams: { desafioId: 'chal-1', alumnoId: 'stu-1', courseId: 'c-1', sectionId: 's-1' },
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

  it('uses the logged-in student id for different students (T-14.1)', async () => {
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
    });

    // The second start is only accepted once the first navigation has settled.
    await vi.waitFor(() => expect(service.creatingRepo()).toBe(false));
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
      service.open(command);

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
    service.open(command);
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
    service.open(command);
    skipTheGate();

    httpTesting
      .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
      .flush(
        { type: '/errors/student-not-eligible', title: 'Student not eligible', status: 403 },
        { status: 403, statusText: 'Forbidden' },
      );

    expect(toastInfo).toHaveBeenCalledWith(expect.stringContaining('No disponible por ahora'));
  });

  it('shows any other Motor error once, with its own message', () => {
    service.open(command);
    skipTheGate();
    const errorsBeforeMotor = toastError.mock.calls.length;

    httpTesting
      .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
      .flush(
        { type: '/errors/attempts-exhausted', title: 'Attempts exhausted', status: 409 },
        { status: 409, statusText: 'Conflict' },
      );

    expect(toastError.mock.calls.length).toBe(errorsBeforeMotor + 1);
    expect(toastInfo).not.toHaveBeenCalledWith(expect.stringContaining('No se pudo abrir'));
  });

  // TEMP: remove once cached-template integration lands
  describe('creatingRepo (loading overlay window)', () => {
    const gateOk = (): void =>
      httpTesting.expectOne(gateUrl).flush({
        data: { eligible: true, reason: null, challenge_id: 'chal-1', attempt_type: 'NORMAL' },
        success: true,
        timestamp: '2026-10-11T00:00:00Z',
      });

    it('is false before and during the gate check, true only while the practical attempt is created', () => {
      expect(service.creatingRepo()).toBe(false);
      service.open(command);
      expect(service.creatingRepo()).toBe(false);

      gateOk();
      expect(service.creatingRepo()).toBe(true);

      httpTesting
        .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
        .flush({ attempt_id: 'att-1', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
    });

    it('stays true until the navigation to the attempt settles', async () => {
      let finishNavigation!: (ok: boolean) => void;
      navigate.mockReturnValue(new Promise<boolean>(resolve => (finishNavigation = resolve)));
      service.open(command);
      gateOk();
      httpTesting
        .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
        .flush({ attempt_id: 'att-1', challenge_id: 'chal-1', status: 'IN_PROGRESS' });

      expect(service.opening()).toBe(false);
      expect(service.creatingRepo()).toBe(true);

      finishNavigation(true);
      await Promise.resolve();
      await Promise.resolve();
      expect(service.creatingRepo()).toBe(false);
    });

    it('ignores a second start (e.g. Enter on the focused button) while the navigation is settling', () => {
      navigate.mockReturnValue(new Promise<boolean>(() => undefined));
      service.open(command);
      gateOk();
      httpTesting
        .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
        .flush({ attempt_id: 'att-1', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
      expect(service.opening()).toBe(false);

      service.open(command);

      httpTesting.expectNone(gateUrl);
    });

    it('exposes the challenge name while creating, and null when the command has none', () => {
      service.open({ ...command, challengeName: 'test marti' });
      gateOk();
      expect(service.creatingRepoName()).toBe('test marti');
      httpTesting
        .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
        .flush({ attempt_id: 'att-1', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
    });

    describe('safety cap', () => {
      beforeEach(() => vi.useFakeTimers());
      afterEach(() => vi.useRealTimers());

      it('clears the flags at the cap when the POST never settles', () => {
        service.open({ ...command, challengeName: 'test marti' });
        gateOk();
        httpTesting.expectOne('/api/engine-challenge/challenges/chal-1/intentos');
        expect(service.creatingRepo()).toBe(true);

        vi.advanceTimersByTime(CREATING_REPO_MAX_MS - 1);
        expect(service.creatingRepo()).toBe(true);
        vi.advanceTimersByTime(1);

        expect(service.creatingRepo()).toBe(false);
        expect(service.creatingRepoName()).toBeNull();
      });

      it('clears the flags at the cap when the navigation never settles', () => {
        navigate.mockReturnValue(new Promise<boolean>(() => undefined));
        service.open(command);
        gateOk();
        httpTesting
          .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
          .flush({ attempt_id: 'att-1', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
        expect(service.creatingRepo()).toBe(true);

        vi.advanceTimersByTime(CREATING_REPO_MAX_MS);

        expect(service.creatingRepo()).toBe(false);
      });

      it('leaves no timer behind after an error', () => {
        service.open(command);
        gateOk();
        httpTesting
          .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
          .flush({ type: '/errors/x', title: 'x', status: 409 }, { status: 409, statusText: 'x' });

        expect(vi.getTimerCount()).toBe(0);
      });

      it('leaves no timer behind once the navigation settles', async () => {
        service.open(command);
        gateOk();
        httpTesting
          .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
          .flush({ attempt_id: 'att-1', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
        await Promise.resolve();
        await Promise.resolve();

        expect(service.creatingRepo()).toBe(false);
        expect(vi.getTimerCount()).toBe(0);
      });

      it('never starts the timer for a theoretical challenge', () => {
        service.open({ ...command, nodeType: 'theoretical-challenge' });
        gateOk();

        expect(vi.getTimerCount()).toBe(0);
        httpTesting
          .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
          .flush({ attempt_id: 'att-2', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
      });
    });

    it('goes back to false when the Motor refuses', () => {
      service.open(command);
      gateOk();
      httpTesting
        .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
        .flush(
          { type: '/errors/attempts-exhausted', title: 'Attempts exhausted', status: 409 },
          { status: 409, statusText: 'Conflict' },
        );

      expect(service.creatingRepo()).toBe(false);
    });

    it('never turns on for a theoretical challenge', () => {
      service.open({ ...command, nodeType: 'theoretical-challenge' });
      gateOk();

      expect(service.creatingRepo()).toBe(false);
      httpTesting
        .expectOne('/api/engine-challenge/challenges/chal-1/intentos')
        .flush({ attempt_id: 'att-2', challenge_id: 'chal-1', status: 'IN_PROGRESS' });
    });
  });
});
