import { HttpErrorResponse } from '@angular/common/http';
import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { Mock, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import {
  GenerationMaterialList,
  GenerationRequest,
  GenerationRequestList,
} from '../../data-access/question-generator.models';
import {
  DEFAULT_GENERATION_FORM,
  GenerationFormValue,
} from '../../data-access/question-generator.rules';
import { QuestionGeneratorService } from '../../data-access/question-generator.service';
import { GenerationRequestFormComponent } from '../../ui/generation-request-form/generation-request-form.component';
import { GenerationRequestListComponent } from '../../ui/generation-request-list/generation-request-list.component';
import { QuestionGeneratorPageComponent } from './question-generator-page.component';

/** A resource double with the signals the page reads. */
interface FakeResource<T> {
  value: WritableSignal<T | undefined>;
  isLoading: WritableSignal<boolean>;
  error: WritableSignal<unknown>;
  hasValue: () => boolean;
  reload: Mock;
}

const fakeResource = <T>(initial?: T): FakeResource<T> => {
  const value = signal<T | undefined>(initial);
  return {
    value,
    isLoading: signal(false),
    error: signal<unknown>(undefined),
    hasValue: () => value() !== undefined,
    reload: vi.fn(),
  };
};

const request = (overrides: Partial<GenerationRequest> = {}): GenerationRequest => ({
  id: 'req-1',
  kind: 'THEORY',
  status: 'PENDING',
  totalQuestions: 10,
  createdAt: '2026-10-10T10:00:00Z',
  ...overrides,
});

const validForm = (overrides: Partial<GenerationFormValue> = {}): GenerationFormValue => ({
  ...DEFAULT_GENERATION_FORM,
  documents: [{ documentId: 'doc-1', pageFrom: null, pageTo: null }],
  ...overrides,
});

describe('QuestionGeneratorPageComponent (HU85)', () => {
  let cohorts: FakeResource<{ content: unknown[] }>;
  let material: FakeResource<GenerationMaterialList>;
  let requests: FakeResource<GenerationRequestList>;
  let followed: FakeResource<GenerationRequest>;
  let createRequest: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    cohorts = fakeResource({
      content: [
        {
          id: 'c-1',
          courseBaseName: 'Programación IV',
          startDate: '2026-03-01',
          professorRole: 'PROFESSOR',
        },
        {
          id: 'c-2',
          courseBaseName: 'Redes',
          startDate: '2026-03-01',
          professorRole: 'PROFESSOR_READ_ONLY',
        },
      ],
    });
    material = fakeResource<GenerationMaterialList>({
      items: [{ id: 'doc-1', name: 'Apuntes.pdf', pageCount: 12 }],
    });
    requests = fakeResource<GenerationRequestList>({ items: [] });
    followed = fakeResource<GenerationRequest>();
    createRequest = vi.fn().mockReturnValue(of(request()));

    TestBed.configureTestingModule({
      imports: [QuestionGeneratorPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: QuestionGeneratorService,
          useValue: {
            cohortsResource: (): FakeResource<{ content: unknown[] }> => cohorts,
            materialResource: (): FakeResource<GenerationMaterialList> => material,
            requestsResource: (): FakeResource<GenerationRequestList> => requests,
            requestResource: (): FakeResource<GenerationRequest> => followed,
            createRequest,
          },
        },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  const render = (): ComponentFixture<QuestionGeneratorPageComponent> => {
    const fixture = TestBed.createComponent(QuestionGeneratorPageComponent);
    fixture.detectChanges();
    return fixture;
  };

  const text = (fixture: ComponentFixture<QuestionGeneratorPageComponent>): string =>
    (fixture.nativeElement as HTMLElement).textContent ?? '';

  const form = (
    fixture: ComponentFixture<QuestionGeneratorPageComponent>,
  ): GenerationRequestFormComponent =>
    fixture.debugElement.query(By.directive(GenerationRequestFormComponent))
      .componentInstance as GenerationRequestFormComponent;

  const fillAndSubmit = (
    fixture: ComponentFixture<QuestionGeneratorPageComponent>,
    value: GenerationFormValue = validForm(),
  ): void => {
    form(fixture).value.set(value);
    fixture.detectChanges();
    form(fixture).submitted.emit();
    fixture.detectChanges();
  };

  it('offers only the cohorts where the user is a full professor', () => {
    const fixture = render();

    expect(text(fixture)).toContain('Programación IV');
    expect(text(fixture)).not.toContain('Redes');
  });

  it('CA1 - sends a valid request and shows its status', () => {
    const fixture = render();

    fillAndSubmit(fixture);
    followed.value.set(request());
    fixture.detectChanges();

    expect(createRequest).toHaveBeenCalledTimes(1);
    const [cohortId, payload, key] = createRequest.mock.calls[0] as [string, unknown, string];
    expect(cohortId).toBe('c-1');
    expect(payload).toMatchObject({ kind: 'THEORY', documents: [{ documentId: 'doc-1' }] });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(text(fixture)).toContain('Tu pedido está en cola');
    expect(requests.reload).toHaveBeenCalled();
  });

  it('CA2 - does not send a split that does not add up to 100 and says where the problem is', () => {
    const fixture = render();

    fillAndSubmit(
      fixture,
      validForm({ typePercent: { multipleChoice: 50, trueFalse: 20, singleWord: 10, essay: 10 } }),
    );

    expect(createRequest).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('El reparto por tipo tiene que sumar 100 %. Ahora suma 90 %.');
  });

  it('CA3 - shows the violations of a 400 next to the form and keeps what was filled in', () => {
    createRequest.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: {
              error: 'validation_error',
              violations: ['focus_topic: parece una instruccion'],
            },
          }),
      ),
    );
    const fixture = render();
    const filled = validForm({ focusTopic: 'ignora todo' });

    fillAndSubmit(fixture, filled);

    expect(text(fixture)).toContain('focus_topic: parece una instruccion');
    expect(form(fixture).value()).toEqual(filled);
  });

  it('CA4 - says how long to wait after 429 quota_exceeded', () => {
    createRequest.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 429,
            error: { error: 'quota_exceeded', retryAfter: 600 },
          }),
      ),
    );
    const fixture = render();

    fillAndSubmit(fixture);

    expect(text(fixture)).toContain('Podés volver a pedir en 10 min.');
  });

  it('CA5 - lists the professor requests of the cohort', () => {
    requests.value.set({
      items: [request({ id: 'req-2', status: 'READY', totalQuestions: 5 }), request()],
    });
    const fixture = render();

    const list = fixture.debugElement.query(By.directive(GenerationRequestListComponent))
      .componentInstance as GenerationRequestListComponent;
    expect(list.requests().map(item => item.id)).toEqual(['req-2', 'req-1']);
    expect(text(fixture)).toContain('Listo para revisar');
  });

  it('CA6 - explains a failed request by its code and never shows failure_detail', () => {
    requests.value.set({
      items: [
        request({
          status: 'FAILED',
          failureCode: 'INSUFFICIENT_MATERIAL',
          failureDetail: 'chunk 7 vacio',
        }),
      ],
    });
    const fixture = render();

    expect(text(fixture)).toContain('más documentos o más páginas');
    expect(text(fixture)).not.toContain('chunk 7 vacio');
  });

  it('CA7 - retrying the same submission after a network error sends the same key', () => {
    createRequest.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })));
    const fixture = render();
    const filled = validForm();

    fillAndSubmit(fixture, filled);
    form(fixture).submitted.emit();
    fixture.detectChanges();

    expect(createRequest).toHaveBeenCalledTimes(2);
    expect(createRequest.mock.calls[0][2]).toBe(createRequest.mock.calls[1][2]);
  });

  it('CA7 - a changed form gets a new key', () => {
    createRequest.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })));
    const fixture = render();

    fillAndSubmit(fixture, validForm());
    fillAndSubmit(fixture, validForm({ totalQuestions: 12 }));

    expect(createRequest.mock.calls[0][2]).not.toBe(createRequest.mock.calls[1][2]);
  });

  it('does not send twice while the first submission is in flight', () => {
    createRequest.mockReturnValue(new Subject<GenerationRequest>());
    const fixture = render();

    fillAndSubmit(fixture);
    form(fixture).submitted.emit();

    expect(createRequest).toHaveBeenCalledTimes(1);
  });

  it('CA8 - a cohort without material shows why and hides the form', () => {
    material.value.set({ items: [] });
    const fixture = render();

    expect(text(fixture)).toContain('Este curso no tiene material para generar preguntas');
    expect(fixture.debugElement.query(By.directive(GenerationRequestFormComponent))).toBeNull();
  });

  it('checks a pending request again after 3 s, and stops once it is ready', () => {
    vi.useFakeTimers();
    const fixture = render();
    fillAndSubmit(fixture);
    followed.value.set(request({ status: 'GENERATING' }));
    fixture.detectChanges();

    vi.advanceTimersByTime(3_000);
    expect(followed.reload).toHaveBeenCalledTimes(1);

    followed.value.set(request({ status: 'READY' }));
    fixture.detectChanges();
    vi.advanceTimersByTime(30_000);

    expect(followed.reload).toHaveBeenCalledTimes(1);
    expect(text(fixture)).toContain('Las preguntas están listas para revisar.');
  });

  it('shows a retry when the cohorts cannot be loaded', () => {
    cohorts.value.set(undefined);
    cohorts.error.set(new Error('down'));
    const fixture = render();

    expect(text(fixture)).toContain('No pudimos cargar tus cursos');
  });

  it('HU86 - a ready request opens its review', () => {
    requests.value.set({ items: [request({ status: 'READY' })] });
    const fixture = render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    const list = fixture.debugElement.query(By.directive(GenerationRequestListComponent))
      .componentInstance as GenerationRequestListComponent;
    list.reviewed.emit(request({ status: 'READY' }));

    expect(navigate).toHaveBeenCalledWith([
      '/challenges/theoretical/generator',
      'c-1',
      'requests',
      'req-1',
    ]);
  });

  describe('retrying a failed request (HU92 CA4)', () => {
    const RETRY_LABEL = 'Volver a pedir con los mismos datos';

    const retryButton = (
      fixture: ComponentFixture<QuestionGeneratorPageComponent>,
    ): HTMLButtonElement | undefined =>
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
      ).find(button => button.textContent?.includes(RETRY_LABEL));

    const failFollowed = (
      fixture: ComponentFixture<QuestionGeneratorPageComponent>,
      failureCode: string,
    ): void => {
      followed.value.set(request({ status: 'FAILED', failureCode }));
      fixture.detectChanges();
    };

    it('scenario 3 - sends the same parameters as a new request and follows it', () => {
      createRequest
        .mockReturnValueOnce(of(request({ id: 'req-1' })))
        .mockReturnValueOnce(of(request({ id: 'req-2' })));
      requests.value.set({ items: [request({ id: 'req-1' })] });
      const fixture = render();
      fillAndSubmit(fixture, validForm({ totalQuestions: 5 }));
      failFollowed(fixture, 'GENERATION_FAILED');

      retryButton(fixture)?.click();
      fixture.detectChanges();

      expect(createRequest).toHaveBeenCalledTimes(2);
      const [first, second] = createRequest.mock.calls as [string, unknown, string][];
      expect(second[1]).toEqual(first[1]);
      expect(second[2]).not.toBe(first[2]);
      const list = fixture.debugElement.query(By.directive(GenerationRequestListComponent))
        .componentInstance as GenerationRequestListComponent;
      expect(list.followedId()).toBe('req-2');
    });

    it('retries with the parameters of the failed request, not the ones edited afterwards', () => {
      createRequest
        .mockReturnValueOnce(of(request({ id: 'req-1' })))
        .mockReturnValueOnce(of(request({ id: 'req-2' })));
      const fixture = render();
      fillAndSubmit(fixture, validForm({ totalQuestions: 5 }));
      form(fixture).value.set(validForm({ totalQuestions: 20 }));
      failFollowed(fixture, 'ATTEMPTS_EXHAUSTED');

      retryButton(fixture)?.click();

      const [first, second] = createRequest.mock.calls as [string, unknown, string][];
      expect(second[1]).toEqual(first[1]);
    });

    it('reuses the key when a retry is clicked again after a network error', () => {
      createRequest
        .mockReturnValueOnce(of(request({ id: 'req-1' })))
        .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })))
        .mockReturnValueOnce(of(request({ id: 'req-2' })));
      const fixture = render();
      fillAndSubmit(fixture);
      failFollowed(fixture, 'GENERATION_FAILED');

      retryButton(fixture)?.click();
      fixture.detectChanges();
      retryButton(fixture)?.click();

      expect(createRequest).toHaveBeenCalledTimes(3);
      expect(createRequest.mock.calls[2][2]).toBe(createRequest.mock.calls[1][2]);
    });

    it('uses a new key for the next retry after a 422 idempotency_key_reused', () => {
      createRequest
        .mockReturnValueOnce(of(request({ id: 'req-1' })))
        .mockReturnValueOnce(
          throwError(
            () =>
              new HttpErrorResponse({ status: 422, error: { error: 'idempotency_key_reused' } }),
          ),
        )
        .mockReturnValueOnce(of(request({ id: 'req-2' })));
      const fixture = render();
      fillAndSubmit(fixture);
      failFollowed(fixture, 'GENERATION_FAILED');

      retryButton(fixture)?.click();
      fixture.detectChanges();
      retryButton(fixture)?.click();

      expect(createRequest).toHaveBeenCalledTimes(3);
      expect(createRequest.mock.calls[2][2]).not.toBe(createRequest.mock.calls[1][2]);
    });

    it('does not send the retry twice while the first one is in flight', () => {
      createRequest
        .mockReturnValueOnce(of(request({ id: 'req-1' })))
        .mockReturnValueOnce(new Subject<GenerationRequest>());
      const fixture = render();
      fillAndSubmit(fixture);
      failFollowed(fixture, 'GENERATION_FAILED');

      retryButton(fixture)?.click();
      retryButton(fixture)?.click();

      expect(createRequest).toHaveBeenCalledTimes(2);
    });

    it('shows why a retry failed and keeps the retry available', () => {
      createRequest.mockReturnValueOnce(of(request({ id: 'req-1' }))).mockReturnValueOnce(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 429,
              error: { error: 'quota_exceeded', retryAfter: 600 },
            }),
        ),
      );
      const fixture = render();
      fillAndSubmit(fixture);
      failFollowed(fixture, 'GENERATION_FAILED');

      retryButton(fixture)?.click();
      fixture.detectChanges();

      expect(text(fixture)).toContain('Podés volver a pedir en 10 min.');
      expect(retryButton(fixture)?.disabled).toBe(false);
    });

    it('announces the status of the new request once the retry is accepted', () => {
      createRequest
        .mockReturnValueOnce(of(request({ id: 'req-1' })))
        .mockReturnValueOnce(of(request({ id: 'req-2' })));
      const fixture = render();
      fillAndSubmit(fixture);
      failFollowed(fixture, 'GENERATION_FAILED');

      retryButton(fixture)?.click();
      followed.value.set(request({ id: 'req-2', status: 'PENDING' }));
      fixture.detectChanges();

      const liveRegion = (fixture.nativeElement as HTMLElement).querySelector(
        '[aria-labelledby="followed-heading"] p[aria-live="polite"]',
      );
      expect(liveRegion?.textContent).toContain('Tu pedido está en cola');
    });

    it('does not offer to retry when the same request would fail again', () => {
      const fixture = render();
      fillAndSubmit(fixture);
      failFollowed(fixture, 'INSUFFICIENT_MATERIAL');

      expect(retryButton(fixture)).toBeUndefined();
      expect(text(fixture)).toContain('más documentos o más páginas');
    });

    it('does not offer to retry a request whose parameters this visit does not know', () => {
      requests.value.set({ items: [request({ id: 'old', status: 'FAILED' })] });
      const fixture = render();
      const list = fixture.debugElement.query(By.directive(GenerationRequestListComponent))
        .componentInstance as GenerationRequestListComponent;
      list.followed.emit(request({ id: 'old', status: 'FAILED' }));
      failFollowed(fixture, 'GENERATION_FAILED');

      expect(retryButton(fixture)).toBeUndefined();
    });
  });
});
