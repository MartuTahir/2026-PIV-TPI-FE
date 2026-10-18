import { Component, input } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { elementOf, textOf } from '../../../../../testing/dom.testing';
import { InlineAttemptViewWire } from '../../data-access/inline-attempt.models';
import { ChallengeType } from '../../data-access/practical-challenges.models';
import { AttemptLaunchPageComponent } from '../attempt-launch-page/attempt-launch-page.component';

import {
  AUTOSAVE_DELAY_MS,
  PracticalAttemptPageComponent,
} from './practical-attempt-page.component';

const ATTEMPT = 'attempt-1';
const BASE = `/api/practical-challenge/attempts/${ATTEMPT}`;

@Component({ selector: 'app-attempt-launch-page', template: 'launch page' })
class LaunchPageStub {
  readonly attemptId = input<string>();
}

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

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PracticalAttemptPageComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideSpanishI18n()],
    });
    TestBed.overrideComponent(PracticalAttemptPageComponent, {
      remove: { imports: [AttemptLaunchPageComponent] },
      add: { imports: [LaunchPageStub] },
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PracticalAttemptPageComponent);
    fixture.componentRef.setInput('attemptId', ATTEMPT);
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  const load = async (view: InlineAttemptViewWire): Promise<void> => {
    fixture.detectChanges();
    http.expectOne(`${BASE}/inline`).flush(view);
    await fixture.whenStable();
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

  it('renders the launch page for an attempt solved in the desktop app', async () => {
    fixture.detectChanges();
    http
      .expectOne(`${BASE}/inline`)
      .flush(
        { type: 'https://tpi.utn.frc/errors/not-inline-attempt', status: 409 },
        { status: 409, statusText: 'Conflict' },
      );
    await fixture.whenStable();
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('launch page');
  });

  it('marks a bug range with two picks and autosaves it', async () => {
    await load(bugHunting());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    lineButtons()[1].click();
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('Empezaste un rango en la línea 2');
    lineButtons()[2].click();
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('Bug 1: líneas 2–3');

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

  it('asks for confirmation, submits and shows the grade', async () => {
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

    expect(textOf(fixture)).toContain('Nota: 100 de 100');
    expect(textOf(fixture)).toContain('Encontraste exactamente los bugs.');
    expect(lineButtons().every(button => button.disabled)).toBe(true);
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

  it('loads the grade of an attempt that was already submitted', async () => {
    await load(bugHunting({ status: 'SUBMITTED', submitted_at: '2026-10-14T12:00:00Z' }));

    http.expectOne(`${BASE}/inline/result`).flush({
      attempt_id: ATTEMPT,
      status: 'GRADED',
      quality: 0,
      items: [{ item_id: 'bugs', correct: false }],
    });
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Las líneas que marcaste no coinciden con los bugs.');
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

    expect(textOf(fixture)).toContain('Elegí la opción de cada hueco directamente en el código.');
    const code = elementOf(fixture).querySelector('pre.code-fill');
    expect(code?.textContent).toContain('if (');
    expect(code?.textContent).not.toContain('[[1]]');
    const select = code?.querySelector<HTMLSelectElement>('generic-select select');
    if (!select) throw new Error('No blank select in the code');
    expect(select.labels?.[0]?.textContent).toContain('Hueco 1');
    select.value = 'a[i] > max';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);

    expect(http.expectOne(`${BASE}/answer`).request.body).toEqual({
      revision: 0,
      bug_ranges: [],
      blanks: { cond: 'a[i] > max' },
    });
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
    const field = input.closest<HTMLElement>('generic-input');
    expect(field?.style.width).toBe('10ch');
    input.value = 'a[i] > max && a[i] > 0';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(field?.style.width).toBe('24ch');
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
        .flush({ type: '/problems/' + slug }, { status: 409, statusText: 'Closed' });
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
      .flush({ type: '/problems/stale-answer' }, { status: 409, statusText: 'Conflict' });
    page.submit();
    page.pickLine(2);
    page.pickLine(2);
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    http.expectNone(`${BASE}/answer`);
    http.expectNone(`${BASE}/answer/submit`);
    expect(page.answer().bugRanges).toEqual([{ from: 1, to: 1 }]);
  });
});
