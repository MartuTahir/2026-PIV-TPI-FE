import { Component, input, signal } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../../core/auth/auth.service';
import {
  BreadcrumbService,
  ParentCrumb,
} from '../../../../../core/layout/breadcrumb/breadcrumb.service';
import { authInterceptor } from '../../../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';
import { ToastService } from '../../../../../core/services/toast.service';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { elementOf, textOf } from '../../../../../testing/dom.testing';
import { InlineAttemptViewWire, InlineResultWire } from '../../data-access/inline-attempt.models';
import { ChallengeType, ResolutionMode } from '../../data-access/practical-challenges.models';
import { provideChallengeRetestStub } from '../../retest/data-access/challenge-retest.testing';
import { AttemptEntryComponent } from '../attempt-entry/attempt-entry.component';
import { SqlAttemptComponent } from '../sql-attempt/sql-attempt.component';

import {
  AUTOSAVE_DELAY_MS,
  MAX_RESULT_POLLS,
  RESULT_POLL_INTERVAL_MS,
  PracticalAttemptPageComponent,
} from './practical-attempt-page.component';

const ATTEMPT = 'attempt-1';
const BASE = `/api/practical-challenge/attempts/${ATTEMPT}`;

@Component({ selector: 'app-attempt-entry', template: 'launch page' })
class EntryStub {
  readonly starting = input(false);
  readonly keepLaunch = input(false);
  readonly attemptId = input<string>();
}

@Component({ selector: 'app-sql-attempt', template: 'sql workspace' })
class SqlStub {
  readonly attemptId = input<string>();
  readonly result = signal<unknown>(undefined);
}

@Component({ template: 'login page' })
class LoginStub {}

const bugHunting = (overrides: Partial<InlineAttemptViewWire> = {}): InlineAttemptViewWire => ({
  attempt_id: ATTEMPT,
  challenge_id: 'challenge-1',
  challenge_type: ChallengeType.BugHunting,
  title: 'Encontrá el error',
  statement: 'La suma no incluye el último elemento.',
  source: 'int total = 0;\nfor (int i = 0; i < n - 1; i++) {\n  total += a[i];\n}\n',
  line_count: 4,
  blanks: [],
  answer: { bug_ranges: [], blanks: {} },
  revision: 0,
  saved_at: null,
  status: 'IN_PROGRESS',
  deadline: null,
  submitted_at: null,
  ...overrides,
});

describe('PracticalAttemptPageComponent', () => {
  let fixture: ComponentFixture<PracticalAttemptPageComponent>;
  let http: HttpTestingController;
  let navigate: ReturnType<typeof vi.spyOn>;
  const toast = { error: vi.fn(), success: vi.fn(), info: vi.fn() };

  beforeEach(() => {
    toast.success.mockClear();
    toast.info.mockClear();
    toast.error.mockClear();
    TestBed.configureTestingModule({
      imports: [PracticalAttemptPageComponent],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor, caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideSpanishI18n(),
        provideRouter([{ path: 'platform/login', component: LoginStub }]),
        provideChallengeRetestStub(),
        { provide: AuthService, useValue: { clearLocalSession: vi.fn() } },
        { provide: ToastService, useValue: toast },
      ],
    });
    TestBed.overrideComponent(PracticalAttemptPageComponent, {
      remove: { imports: [AttemptEntryComponent, SqlAttemptComponent] },
      add: { imports: [EntryStub, SqlStub] },
    });
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(PracticalAttemptPageComponent);
    fixture.componentRef.setInput('attemptId', ATTEMPT);
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
    // The page reads the course only to name its breadcrumb; most tests never look at it.
    http
      .match(req => req.url.includes('/course-cohorts/'))
      .filter(req => !req.cancelled)
      .forEach(req => req.flush({}));
    http.verify();
  });

  const load = async (view: InlineAttemptViewWire): Promise<void> => {
    fixture.detectChanges();
    http.expectOne(BASE).flush(attemptDetail());
    await settle();
    http.expectOne(`${BASE}/inline`).flush(view);
    await settle();
  };

  const attemptDetail = (
    mode: ResolutionMode = ResolutionMode.Inline,
    attemptId = ATTEMPT,
  ): Record<string, string> => ({
    id: attemptId,
    practical_challenge_id: 'challenge-1',
    challenge_title: 'Encontrá el error',
    statement: 'La suma no incluye el último elemento.',
    status: 'IN_PROGRESS',
    resolution_mode: mode,
    creation_datetime: '2026-10-14T12:00:00Z',
  });

  const settle = async (): Promise<void> => {
    for (let round = 0; round < 4; round++) {
      fixture.detectChanges();
      await Promise.resolve();
    }
    fixture.detectChanges();
  };

  const lineButtons = (): HTMLButtonElement[] =>
    Array.from(
      elementOf(fixture).querySelectorAll<HTMLButtonElement>('app-code-line-picker button'),
    );

  const buttonWithText = (text: string): HTMLElement => {
    const button = Array.from(elementOf(fixture).querySelectorAll<HTMLElement>('button')).find(
      element => element.textContent?.includes(text),
    );
    if (!button) throw new Error(`No button with text ${text}`);
    return button;
  };

  it('keeps the same launch view while the provisional route receives its real attempt', async () => {
    fixture.componentRef.setInput('attemptId', 'pending');
    fixture.detectChanges();
    const launch = elementOf(fixture).querySelector('app-attempt-entry');
    expect(launch).not.toBeNull();
    http.expectNone('/api/practical-challenge/attempts/pending');
    fixture.componentRef.setInput('attemptId', ATTEMPT);
    fixture.detectChanges();
    expect(elementOf(fixture).querySelector('app-attempt-entry')).toBe(launch);
    http.expectOne(BASE).flush(attemptDetail(ResolutionMode.Workspace));
    await settle();
    expect(elementOf(fixture).querySelector('app-attempt-entry')).toBe(launch);
  });

  it('still opens an inline attempt after the provisional route receives its identity', async () => {
    fixture.componentRef.setInput('attemptId', 'pending');
    fixture.detectChanges();
    fixture.componentRef.setInput('attemptId', ATTEMPT);
    fixture.detectChanges();
    http.expectOne(BASE).flush(attemptDetail(ResolutionMode.Inline));
    await settle();
    http.expectOne(`${BASE}/inline`).flush(bugHunting());
    await settle();
    expect(elementOf(fixture).querySelector('app-attempt-entry')).toBeNull();
    expect(textOf(fixture)).toContain('Encontrá el error');
  });

  it('opens the attempt entry for a workspace attempt, without probing the inline endpoint', async () => {
    fixture.detectChanges();
    http.expectOne(BASE).flush(attemptDetail(ResolutionMode.Workspace));
    await settle();

    expect(textOf(fixture)).toContain('launch page');
    http.expectNone(`${BASE}/inline`);
  });

  it('still opens the attempt entry if an inline attempt answers not-inline', async () => {
    fixture.detectChanges();
    http.expectOne(BASE).flush(attemptDetail());
    await settle();
    http
      .expectOne(`${BASE}/inline`)
      .flush(
        { type: 'https://tpi.utn.frc/errors/not-inline-attempt', status: 409 },
        { status: 409, statusText: 'Conflict' },
      );
    await settle();

    expect(textOf(fixture)).toContain('launch page');
  });

  it('opens the SQL workspace for an SQL attempt, which reads its own result', async () => {
    await load(bugHunting({ challenge_type: ChallengeType.SqlQuery, status: 'SUBMITTED' }));

    expect(textOf(fixture)).toContain('sql workspace');
    expect(textOf(fixture)).not.toContain('Encontrá el error');
    http.expectNone(`${BASE}/inline/result`);
  });

  it('takes an SQL attempt as settled once its own screen has the grade', async () => {
    await load(bugHunting({ challenge_type: ChallengeType.SqlQuery, status: 'SUBMITTED' }));
    const sql = fixture.debugElement.query(element => element.name === 'app-sql-attempt')
      .componentInstance as SqlStub;

    expect(fixture.componentInstance.settled()).toBe(false);
    sql.result.set({ quality: 100 });

    expect(fixture.componentInstance.settled()).toBe(true);
  });

  it('says SQL challenges are switched off when the inline read answers it', async () => {
    fixture.detectChanges();
    http.expectOne(BASE).flush(attemptDetail());
    await settle();
    http.expectOne(`${BASE}/inline`).flush(
      {
        type: 'https://tpi.utn.frc/errors/unsupported-language',
        status: 422,
        params: { language: 'SQL' },
      },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await settle();

    expect(textOf(fixture)).toContain('Los desafíos SQL no están habilitados');
  });

  describe('when the attempt detail does not say how it is solved (practical does not send it)', () => {
    const withoutMode = (): Record<string, string> => {
      const detail = attemptDetail();
      delete detail['resolution_mode'];
      return detail;
    };

    it('asks the inline endpoint and solves an inline attempt in the browser', async () => {
      fixture.detectChanges();
      http.expectOne(BASE).flush(withoutMode());
      await settle();
      http.expectOne(`${BASE}/inline`).flush(bugHunting());
      await settle();

      expect(textOf(fixture)).not.toContain('launch page');
      expect(lineButtons().length).toBeGreaterThan(0);
    });

    it('opens the attempt entry when the inline endpoint answers not-inline', async () => {
      fixture.detectChanges();
      http.expectOne(BASE).flush(withoutMode());
      await settle();
      http
        .expectOne(`${BASE}/inline`)
        .flush(
          { type: 'https://tpi.utn.frc/errors/not-inline-attempt', status: 409 },
          { status: 409, statusText: 'Conflict' },
        );
      await settle();

      expect(textOf(fixture)).toContain('launch page');
    });
  });

  it('marks a bug range with two picks and autosaves it', async () => {
    await load(bugHunting());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    lineButtons()[1].click();
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('Empezaste a marcar un bug en la línea 2');
    lineButtons()[2].click();
    fixture.detectChanges();
    const range = (fixture.nativeElement as HTMLElement)
      .querySelector('.ranges-item')
      ?.textContent?.replace(/\s+/g, ' ')
      .trim();
    expect(range).toContain('Bug 1');
    expect(range).toContain('Líneas 2–3');

    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    const save = http.expectOne(`${BASE}/answer`);
    expect(save.request.method).toBe('PUT');
    expect(save.request.body).toEqual({
      revision: 0,
      bug_ranges: [{ from: 2, to: 3 }],
      blanks: {},
    });
    save.flush({ revision: 1, saved_at: '2026-10-14T12:00:00Z' });
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Respuesta guardada.');
  });

  it('debounces the autosave: edits close together are saved once, 2 s after the last one', async () => {
    await load(bugHunting());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const markLine = (index: number): void => {
      lineButtons()[index].click();
      lineButtons()[index].click();
      fixture.detectChanges();
    };

    expect(AUTOSAVE_DELAY_MS).toBe(2000);
    markLine(0);
    vi.advanceTimersByTime(1500);
    http.expectNone(`${BASE}/answer`);

    markLine(2);
    vi.advanceTimersByTime(1500);
    http.expectNone(`${BASE}/answer`);

    vi.advanceTimersByTime(500);
    const save = http.expectOne(`${BASE}/answer`);
    expect(save.request.body).toEqual({
      revision: 0,
      bug_ranges: [
        { from: 1, to: 1 },
        { from: 3, to: 3 },
      ],
      blanks: {},
    });
    save.flush({ revision: 1, saved_at: '2026-10-14T12:00:00Z' });
  });

  it('asks for confirmation, submits and goes back to the course without showing the grade', async () => {
    await load(bugHunting({ answer: { bug_ranges: [{ from: 2, to: 2 }] }, revision: 1 }));

    buttonWithText('Entregar').click();
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('Después no vas a poder cambiarla');
    buttonWithText('Sí, entregar').click();
    http.expectOne(`${BASE}/answer/submit`).flush({
      attempt_id: ATTEMPT,
      status: 'GRADED',
      quality: 100,
      submitted_at: '2026-10-14T12:00:00Z',
      items: [{ item_id: 'bugs', correct: true }],
    });
    fixture.detectChanges();

    expect(navigate).toHaveBeenCalledWith(['/courses'], { replaceUrl: true });
    expect(toast.success).toHaveBeenCalledWith('Entregaste tu respuesta.');
    expect(textOf(fixture)).not.toContain('Nota:');
    expect(textOf(fixture)).not.toContain('Encontraste exactamente los bugs.');
  });

  it('goes back to the roadmap unit the attempt was opened from', async () => {
    // The roadmap opens the attempt with its course and unit as query params.
    await TestBed.inject(Router).navigateByUrl('/?courseId=c-1&sectionId=s-1');
    await load(bugHunting({ answer: { bug_ranges: [{ from: 2, to: 2 }] }, revision: 1 }));

    fixture.componentInstance.submit();
    http.expectOne(`${BASE}/answer/submit`).flush({
      attempt_id: ATTEMPT,
      status: 'GRADED',
      quality: 100,
      submitted_at: '2026-10-14T12:00:00Z',
      items: [{ item_id: 'bugs', correct: true }],
    });
    fixture.detectChanges();

    expect(navigate).toHaveBeenCalledWith(['/roadmap/play', 'c-1', 's-1'], { replaceUrl: true });
  });

  it('warns about a bug selection that was started but not finished', async () => {
    await load(bugHunting());

    expect(elementOf(fixture).querySelector('[data-testid="pending-selection"]')).toBeNull();
    lineButtons()[1].click();
    fixture.detectChanges();

    const callout = elementOf(fixture).querySelector('[data-testid="pending-selection"]');
    expect(callout?.textContent).toContain('Selección sin terminar');
    expect(callout?.textContent).toContain('no terminaste la selección');
    buttonWithText('Entregar').click();
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('Tenés un bug sin terminar de marcar desde la línea 2');

    buttonWithText('Cancelar').click();
    fixture.detectChanges();
    expect(elementOf(fixture).querySelector('[data-testid="pending-selection"]')).toBeNull();
  });

  describe('one message per failure, on the page', () => {
    /** A problem+json failure the interceptor would toast unless the request opts out. */
    const failure = { type: '/problems/internal-error', title: 'Boom', status: 500 };
    const failed = { status: 500, statusText: 'Server Error' };

    it('shows a failed attempt read only in its callout', async () => {
      fixture.detectChanges();
      http.expectOne(BASE).flush(failure, failed);
      await settle();

      expect(textOf(fixture)).toContain('No se pudo cargar el intento');
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('opens the launch entry when Practical does not expose the attempt yet', async () => {
      fixture.detectChanges();
      http
        .expectOne(BASE)
        .flush(
          { type: 'https://tpi.utn.frc/errors/attempt-not-found', status: 404 },
          { status: 404, statusText: 'Not Found' },
        );
      await settle();

      expect(textOf(fixture)).toContain('launch page');
      expect(textOf(fixture)).not.toContain('No se pudo cargar el intento');
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('keeps the generic callout for an authentication failure, not a missing attempt', async () => {
      fixture.detectChanges();
      http
        .expectOne(BASE)
        .flush(
          { type: 'https://tpi.utn.frc/errors/not-authenticated', status: 401 },
          { status: 401, statusText: 'Unauthorized' },
        );
      await settle();

      expect(textOf(fixture)).toContain('No se pudo cargar el intento');
      expect(textOf(fixture)).not.toContain('launch page');
    });

    it('shows a failed autosave only in the save status', async () => {
      await load(bugHunting());
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      fixture.componentInstance.pickLine(1);
      fixture.componentInstance.pickLine(1);
      vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
      http.expectOne(`${BASE}/answer`).flush(failure, failed);
      fixture.detectChanges();

      expect(textOf(fixture)).toContain('No se pudo guardar');
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('shows a failed delivery only in its callout', async () => {
      await load(bugHunting({ answer: { bug_ranges: [{ from: 2, to: 2 }] }, revision: 1 }));
      fixture.componentInstance.submit();
      http.expectOne(`${BASE}/answer/submit`).flush(failure, failed);
      fixture.detectChanges();
      http.expectOne(`${BASE}/inline`).flush(bugHunting());
      await settle();

      expect(textOf(fixture)).toContain('No se pudo entregar');
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('shows a failed result read only in its callout', async () => {
      await load(bugHunting({ status: 'SUBMITTED' }));
      http.expectOne(`${BASE}/inline/result`).flush(failure, failed);
      await settle();

      expect(textOf(fixture)).toContain('No se pudo cargar el resultado');
      expect(toast.error).not.toHaveBeenCalled();
    });
  });

  it('reports a save made from another tab', async () => {
    await load(bugHunting());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    lineButtons()[0].click();
    lineButtons()[0].click();
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    http
      .expectOne(`${BASE}/answer`)
      .flush(
        { type: 'https://tpi.utn.frc/errors/stale-answer', status: 409 },
        { status: 409, statusText: 'Conflict' },
      );
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Hay una versión más nueva');
  });

  it('goes back to the course when the attempt was already submitted', async () => {
    await load(bugHunting({ status: 'SUBMITTED', submitted_at: '2026-10-14T12:00:00Z' }));

    http.expectOne(`${BASE}/inline/result`).flush({
      attempt_id: ATTEMPT,
      status: 'GRADED',
      quality: 0,
      items: [{ item_id: 'bugs', correct: false }],
    });
    await settle();
    fixture.detectChanges();

    expect(navigate).toHaveBeenCalledWith(['/courses'], { replaceUrl: true });
    expect(toast.info).toHaveBeenCalledWith('Este intento ya fue entregado.');
    expect(textOf(fixture)).not.toContain('Las líneas que marcaste no coinciden con los bugs.');
  });

  it('answers the blanks of a code completion with the options of each one', async () => {
    await load(
      bugHunting({
        challenge_type: ChallengeType.CodeCompletion,
        source: 'if ([[1]]) { max = a[i]; }',
        line_count: 1,
        blanks: [{ blank_id: 'cond', number: 1, options: ['a[i] > max', 'a[i] < max'] }],
      }),
    );
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    expect(textOf(fixture)).toContain('Arrastrá cada opción a su hueco');
    const root = elementOf(fixture);
    const code = root.querySelector('pre.code-fill');
    expect(code?.textContent).toContain('if (');
    expect(code?.textContent).not.toContain('[[1]]');
    // The blank is an empty slot in the code; its options wait in its own pool below.
    expect(code?.querySelector('.code-slot')?.textContent).toContain('Hueco 1');
    const poolChips = (): HTMLButtonElement[] =>
      Array.from(root.querySelectorAll<HTMLButtonElement>('#pool-cond .option-chip'));
    expect(poolChips().map(chip => chip.textContent?.trim())).toEqual(['a[i] > max', 'a[i] < max']);

    // A click places the option in its blank and takes it out of the pool.
    poolChips()[0].click();
    fixture.detectChanges();
    expect(code?.querySelector('.code-slot .option-chip')?.textContent?.trim()).toBe('a[i] > max');
    expect(poolChips().map(chip => chip.textContent?.trim())).toEqual(['a[i] < max']);
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);

    expect(http.expectOne(`${BASE}/answer`).request.body).toEqual({
      revision: 0,
      bug_ranges: [],
      blanks: { cond: 'a[i] > max' },
    });
  });

  it('sends the option of a blank back to its pool with a click, and drops only within the blank', async () => {
    await load(
      bugHunting({
        challenge_type: ChallengeType.CodeCompletion,
        source: 'int [[1]] = [[2]];',
        line_count: 1,
        blanks: [
          { blank_id: 'name', number: 1, options: ['x', 'y'] },
          { blank_id: 'value', number: 2, options: ['1', '2'] },
        ],
        answer: { bug_ranges: [], blanks: { name: 'x' } },
      }),
    );
    const root = elementOf(fixture);
    const page = fixture.componentInstance;

    // Each pool is connected to its own slot only.
    const pools = Array.from(root.querySelectorAll<HTMLElement>('.pool-options'));
    expect(pools.map(pool => pool.id)).toEqual(['pool-name', 'pool-value']);
    expect(
      page.poolOf({ blankId: 'name', number: 1, kind: 'OPTIONS', options: ['x', 'y'] }),
    ).toEqual(['y']);

    root.querySelector<HTMLButtonElement>('.code-slot .option-chip')?.click();
    fixture.detectChanges();
    expect(page.answer().blanks).toEqual({});
    expect(
      Array.from(root.querySelectorAll('#pool-name .option-chip')).map(chip =>
        chip.textContent?.trim(),
      ),
    ).toEqual(['x', 'y']);
  });

  it('lets the student write the blanks of a challenge without options', async () => {
    await load(
      bugHunting({
        challenge_type: ChallengeType.CodeCompletion,
        source: 'if ([[1]]) { max = a[i]; }',
        line_count: 1,
        blanks: [{ blank_id: 'cond', number: 1, kind: 'FREE_TEXT', options: [] }],
      }),
    );
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    expect(textOf(fixture)).toContain('Escribí directamente en cada hueco del código.');
    expect(elementOf(fixture).querySelector('generic-select')).toBeNull();
    const code = elementOf(fixture).querySelector('pre.code-fill');
    expect(code?.textContent).toContain('if (');
    expect(code?.textContent).toContain(') { max = a[i]; }');
    expect(code?.textContent).not.toContain('[[1]]');
    const input = code?.querySelector<HTMLInputElement>('generic-input input');
    if (!input) throw new Error('No blank input in the code');
    expect(input.maxLength).toBe(500);
    expect(input.labels?.[0]?.textContent).toContain('Hueco 1');
    // The kit's inline field: compact, named by a visually hidden label, sized in characters.
    const field = input.closest<HTMLElement>('generic-input');
    expect(field?.classList).toContain('is-inline');
    expect(field?.style.getPropertyValue('--tpi-chars')).toBe('10');
    input.value = 'a[i] > max && a[i] > 0';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(field?.style.getPropertyValue('--tpi-chars')).toBe('24');
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);

    expect(http.expectOne(`${BASE}/answer`).request.body).toEqual({
      revision: 0,
      bug_ranges: [],
      blanks: { cond: 'a[i] > max && a[i] > 0' },
    });
  });

  it.each([0, 500])(
    'keeps the latest answer and retries saving before delivery after HTTP %s',
    async status => {
      await load(bugHunting());
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const page = fixture.componentInstance;
      page.pickLine(2);
      page.pickLine(3);
      page.askSubmit();
      page.submit();
      http.expectOne(`${BASE}/answer`).flush({}, { status, statusText: 'Save failed' });
      http.expectNone(`${BASE}/answer/submit`);
      fixture.detectChanges();
      expect(page.answer().bugRanges).toEqual([{ from: 2, to: 3 }]);
      expect(page.submitting()).toBe(false);
      expect(textOf(fixture)).toContain('Conservamos tus cambios');
      page.submit();
      const retry = http.expectOne(`${BASE}/answer`);
      expect(retry.request.body).toEqual({
        revision: 0,
        bug_ranges: [{ from: 2, to: 3 }],
        blanks: {},
      });
      http.expectNone(`${BASE}/answer/submit`);
      retry.flush({ revision: 1, saved_at: '2026-10-14T12:00:00Z' });
      http
        .expectOne(`${BASE}/answer/submit`)
        .flush({ attempt_id: ATTEMPT, status: 'GRADED', quality: 100, items: [] });
    },
  );

  it('retries an autosave that failed before the student asked to submit', async () => {
    await load(bugHunting());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const page = fixture.componentInstance;
    page.pickLine(1);
    page.pickLine(1);
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    http.expectOne(`${BASE}/answer`).flush({}, { status: 500, statusText: 'Save failed' });
    page.submit();
    http.expectNone(`${BASE}/answer/submit`);
    http.expectOne(`${BASE}/answer`).flush({ revision: 1 });
    http
      .expectOne(`${BASE}/answer/submit`)
      .flush({ attempt_id: ATTEMPT, status: 'GRADED', items: [] });
  });

  it.each(['deadline-passed', 'attempt-frozen'])(
    'still delivers the stored answer when saving reports %s',
    async slug => {
      await load(bugHunting());
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const page = fixture.componentInstance;
      page.pickLine(1);
      page.pickLine(1);
      page.submit();
      http
        .expectOne(`${BASE}/answer`)
        .flush({ type: '/problems/' + slug, status: 409 }, { status: 409, statusText: 'Closed' });
      http
        .expectOne(`${BASE}/answer/submit`)
        .flush({ attempt_id: ATTEMPT, status: 'GRADED', items: [] });
    },
  );

  it('does not deliver or overwrite an answer with a stale revision', async () => {
    await load(bugHunting());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const page = fixture.componentInstance;
    page.pickLine(1);
    page.pickLine(1);
    page.submit();
    http
      .expectOne(`${BASE}/answer`)
      .flush(
        { type: '/problems/stale-answer', status: 409 },
        { status: 409, statusText: 'Conflict' },
      );
    page.submit();
    page.pickLine(2);
    page.pickLine(2);
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    http.expectNone(`${BASE}/answer`);
    http.expectNone(`${BASE}/answer/submit`);
    expect(page.answer().bugRanges).toEqual([{ from: 1, to: 1 }]);
  });
  const graded = (attemptId = ATTEMPT): InlineResultWire => ({
    attempt_id: attemptId,
    status: 'GRADED',
    quality: 100,
    items: [],
  });

  it('resets the grade and expired/confirmation state when the same page opens another attempt', async () => {
    await load(bugHunting());
    const page = fixture.componentInstance;
    page.askSubmit();
    page.submit();
    http.expectOne(`${BASE}/answer/submit`).flush(graded());
    page.onTimeUp();
    fixture.componentRef.setInput('attemptId', 'attempt-2');
    fixture.detectChanges();
    http
      .expectOne('/api/practical-challenge/attempts/attempt-2')
      .flush(attemptDetail(ResolutionMode.Inline, 'attempt-2'));
    await settle();
    http
      .expectOne('/api/practical-challenge/attempts/attempt-2/inline')
      .flush(bugHunting({ attempt_id: 'attempt-2' }));
    await settle();
    fixture.detectChanges();
    expect(page.result()).toBeUndefined();
    expect(page.timeUp()).toBe(false);
    expect(page.confirmingSubmit()).toBe(false);
    expect(page.locked()).toBe(false);
    expect(textOf(fixture)).not.toContain('Nota:');
  });

  it('cancels the old autosave and does not carry its revision or pending delivery to the next attempt', async () => {
    await load(bugHunting());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const page = fixture.componentInstance;
    page.pickLine(1);
    page.pickLine(1);
    page.submit();
    const oldSave = http.expectOne(`${BASE}/answer`);
    fixture.componentRef.setInput('attemptId', 'attempt-2');
    fixture.detectChanges();
    http
      .expectOne('/api/practical-challenge/attempts/attempt-2')
      .flush(attemptDetail(ResolutionMode.Inline, 'attempt-2'));
    await settle();
    http
      .expectOne('/api/practical-challenge/attempts/attempt-2/inline')
      .flush(bugHunting({ attempt_id: 'attempt-2', revision: 7 }));
    await settle();
    fixture.detectChanges();
    expect(oldSave.cancelled).toBe(true);
    expect(page.revision()).toBe(7);
    expect(page.submitting()).toBe(false);
    page.pickLine(2);
    page.pickLine(2);
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    const nextSave = http.expectOne('/api/practical-challenge/attempts/attempt-2/answer');
    expect(nextSave.request.body).toEqual({
      revision: 7,
      bug_ranges: [{ from: 2, to: 2 }],
      blanks: {},
    });
    nextSave.flush({ revision: 8 });
    http.expectNone(`${BASE}/answer/submit`);
    http.expectNone('/api/practical-challenge/attempts/attempt-2/answer/submit');
  });

  it('discards a pending autosave timer when the attempt changes', async () => {
    await load(bugHunting());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const page = fixture.componentInstance;
    page.pickLine(1);
    page.pickLine(1);
    fixture.componentRef.setInput('attemptId', 'attempt-2');
    fixture.detectChanges();
    http
      .expectOne('/api/practical-challenge/attempts/attempt-2')
      .flush(attemptDetail(ResolutionMode.Inline, 'attempt-2'));
    await settle();
    http
      .expectOne('/api/practical-challenge/attempts/attempt-2/inline')
      .flush(bugHunting({ attempt_id: 'attempt-2' }));
    await settle();
    fixture.detectChanges();
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    http.expectNone(`${BASE}/answer`);
    http.expectNone('/api/practical-challenge/attempts/attempt-2/answer');
  });

  it('cancels an old grade request when another attempt opens', async () => {
    await load(bugHunting({ status: 'SUBMITTED' }));
    const oldResult = http.expectOne(`${BASE}/inline/result`);
    fixture.componentRef.setInput('attemptId', 'attempt-2');
    fixture.detectChanges();
    http
      .expectOne('/api/practical-challenge/attempts/attempt-2')
      .flush(attemptDetail(ResolutionMode.Inline, 'attempt-2'));
    await settle();
    http
      .expectOne('/api/practical-challenge/attempts/attempt-2/inline')
      .flush(bugHunting({ attempt_id: 'attempt-2' }));
    await Promise.resolve();
    fixture.detectChanges();
    expect(oldResult.cancelled).toBe(true);
    expect(fixture.componentInstance.result()).toBeUndefined();
    expect(fixture.componentInstance.locked()).toBe(false);
  });

  it('cancels a pending submission response when another attempt opens', async () => {
    await load(bugHunting());
    fixture.componentInstance.submit();
    const oldSubmit = http.expectOne(`${BASE}/answer/submit`);
    fixture.componentRef.setInput('attemptId', 'attempt-2');
    fixture.detectChanges();
    http
      .expectOne('/api/practical-challenge/attempts/attempt-2')
      .flush(attemptDetail(ResolutionMode.Inline, 'attempt-2'));
    await settle();
    http
      .expectOne('/api/practical-challenge/attempts/attempt-2/inline')
      .flush(bugHunting({ attempt_id: 'attempt-2' }));
    await settle();
    fixture.detectChanges();
    expect(oldSubmit.cancelled).toBe(true);
    fixture.componentInstance.submit();
    http
      .expectOne('/api/practical-challenge/attempts/attempt-2/answer/submit')
      .flush(graded('attempt-2'));
    expect(fixture.componentInstance.result()?.attemptId).toBe('attempt-2');
  });

  it('flushes pending edits before the client countdown locks the attempt', async () => {
    await load(bugHunting());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fixture.componentInstance.pickLine(2);
    fixture.componentInstance.pickLine(2);
    fixture.componentInstance.onTimeUp();
    fixture.detectChanges();
    const save = http.expectOne(`${BASE}/answer`);
    expect(save.request.body).toEqual({
      revision: 0,
      bug_ranges: [{ from: 2, to: 2 }],
      blanks: {},
    });
    expect(fixture.componentInstance.locked()).toBe(true);
    save.flush({ revision: 1, saved_at: new Date().toISOString() });
    http.expectOne(`${BASE}/inline/result`).flush(graded());
    await settle();
    fixture.detectChanges();
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    fixture.detectChanges();
    http.expectNone(`${BASE}/answer`);
    http.expectNone(`${BASE}/answer/submit`);
    expect(navigate).toHaveBeenCalledWith(['/courses'], { replaceUrl: true });
  });

  it('polls for the server deadline freeze and goes back to the course once it is graded', async () => {
    await load(bugHunting());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fixture.componentInstance.onTimeUp();
    fixture.detectChanges();
    expect(fixture.componentInstance.locked()).toBe(true);
    http
      .expectOne(`${BASE}/inline/result`)
      .flush({ attempt_id: ATTEMPT, status: 'IN_PROGRESS', items: [] });
    await settle();
    fixture.detectChanges();
    vi.advanceTimersByTime(RESULT_POLL_INTERVAL_MS);
    fixture.detectChanges();
    http.expectOne(`${BASE}/inline/result`).flush(graded());
    await settle();
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith(['/courses'], { replaceUrl: true });
    vi.advanceTimersByTime(RESULT_POLL_INTERVAL_MS);
    fixture.detectChanges();
    http.expectNone(`${BASE}/inline/result`);
    http.expectNone(`${BASE}/answer/submit`);
  });

  it('offers a visible retry when reading a submitted result fails', async () => {
    await load(bugHunting({ status: 'SUBMITTED' }));
    http.expectOne(`${BASE}/inline/result`).flush({}, { status: 500, statusText: 'Offline' });
    await settle();
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('No se pudo cargar el resultado');
    expect(elementOf(fixture).querySelector('[role="alert"]')).not.toBeNull();
    buttonWithText('Reintentar').click();
    fixture.detectChanges();
    http.expectOne(`${BASE}/inline/result`).flush(graded());
    await settle();
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith(['/courses'], { replaceUrl: true });
  });

  it('stops automatic polling after an intermediate error and allows manual recovery', async () => {
    await load(bugHunting());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fixture.componentInstance.onTimeUp();
    fixture.detectChanges();
    http.expectOne(`${BASE}/inline/result`).flush({ attempt_id: ATTEMPT, status: 'IN_PROGRESS' });
    await settle();
    fixture.detectChanges();
    vi.advanceTimersByTime(RESULT_POLL_INTERVAL_MS);
    fixture.detectChanges();
    http.expectOne(`${BASE}/inline/result`).flush({}, { status: 503, statusText: 'Unavailable' });
    await settle();
    fixture.detectChanges();
    expect(fixture.componentInstance.resultUnavailable()).toBe(true);
    vi.advanceTimersByTime(RESULT_POLL_INTERVAL_MS * MAX_RESULT_POLLS);
    fixture.detectChanges();
    http.expectNone(`${BASE}/inline/result`);
    buttonWithText('Reintentar').click();
    fixture.detectChanges();
    http.expectOne(`${BASE}/inline/result`).flush(graded());
    await settle();
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith(['/courses'], { replaceUrl: true });
    expect(fixture.componentInstance.resultUnavailable()).toBe(false);
    vi.advanceTimersByTime(RESULT_POLL_INTERVAL_MS);
    fixture.detectChanges();
    http.expectNone(`${BASE}/inline/result`);
  });

  it('bounds result polling and lets the student retry after the backend takes longer', async () => {
    await load(bugHunting());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fixture.componentInstance.onTimeUp();
    fixture.detectChanges();
    http.expectOne(`${BASE}/inline/result`).flush({ attempt_id: ATTEMPT, status: 'IN_PROGRESS' });
    await settle();
    fixture.detectChanges();
    for (let poll = 0; poll < MAX_RESULT_POLLS; poll++) {
      vi.advanceTimersByTime(RESULT_POLL_INTERVAL_MS);
      fixture.detectChanges();
      http.expectOne(`${BASE}/inline/result`).flush({ attempt_id: ATTEMPT, status: 'IN_PROGRESS' });
      await settle();
      fixture.detectChanges();
    }
    vi.advanceTimersByTime(RESULT_POLL_INTERVAL_MS);
    fixture.detectChanges();
    http.expectNone(`${BASE}/inline/result`);
    expect(textOf(fixture)).toContain('No se pudo cargar el resultado');
    buttonWithText('Reintentar').click();
    fixture.detectChanges();
    http.expectOne(`${BASE}/inline/result`).flush(graded());
    await settle();
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith(['/courses'], { replaceUrl: true });
  });
  it('reads the result immediately when an already-expired attempt opens', async () => {
    await load(bugHunting({ deadline: new Date(Date.now() - 1000).toISOString() }));
    fixture.detectChanges();
    expect(fixture.componentInstance.timeUp()).toBe(true);
    http.expectOne(`${BASE}/inline/result`).flush(graded());
    await settle();
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith(['/courses'], { replaceUrl: true });
  });

  it('cancels an expired attempt poll timer when another attempt opens', async () => {
    await load(bugHunting());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fixture.componentInstance.onTimeUp();
    fixture.detectChanges();
    http.expectOne(`${BASE}/inline/result`).flush({ attempt_id: ATTEMPT, status: 'IN_PROGRESS' });
    await settle();
    fixture.detectChanges();
    fixture.componentRef.setInput('attemptId', 'attempt-2');
    fixture.detectChanges();
    http
      .expectOne('/api/practical-challenge/attempts/attempt-2')
      .flush(attemptDetail(ResolutionMode.Inline, 'attempt-2'));
    await settle();
    http
      .expectOne('/api/practical-challenge/attempts/attempt-2/inline')
      .flush(bugHunting({ attempt_id: 'attempt-2' }));
    await settle();
    fixture.detectChanges();
    vi.advanceTimersByTime(RESULT_POLL_INTERVAL_MS);
    fixture.detectChanges();
    http.expectNone(`${BASE}/inline/result`);
    http.expectNone('/api/practical-challenge/attempts/attempt-2/inline/result');
    expect(fixture.componentInstance.locked()).toBe(false);
  });

  describe('breadcrumb hierarchy', () => {
    it('binds course breadcrumb when courseId query param is present', () => {
      let bound: (() => ParentCrumb) | undefined;
      vi.spyOn(BreadcrumbService.prototype, 'bindParentCrumb').mockImplementation(factory => {
        bound = factory;
      });

      const compFixture = TestBed.createComponent(PracticalAttemptPageComponent);
      compFixture.componentRef.setInput('attemptId', ATTEMPT);
      compFixture.detectChanges();

      expect(bound).toBeDefined();
      // This second page asked for its own attempt; nothing here answers it.
      compFixture.destroy();
      http.match(() => true);
    });
  });
});
