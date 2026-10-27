import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../../core/models/problem-details.model';
import {
  FakeHttpResource,
  fakeHttpResource,
} from '../../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { IntegrityResolutionService } from '../../data-access/integrity-resolution.service';
import { IntegrityReviewDetail } from '../../data-access/integrity-review.models';
import { IntegrityReviewService } from '../../data-access/integrity-review.service';
import { IntegrityResolution } from '../../data-access/integrity-resolution.models';
import { IntegrityReviewDetailPageComponent } from './integrity-review-detail-page.component';

const RESOLUTION: IntegrityResolution = {
  flagId: 'f-1',
  status: 'DISMISSED',
  gradeBefore: 80,
  gradeAfter: 80,
  resolvedFlags: ['f-1'],
};

const buildDetail = (): IntegrityReviewDetail => ({
  evaluationId: 'eval-1',
  challengeId: 'challenge-1',
  contentTitle: 'Parcial',
  attemptLabel: 'Intento 1',
  studentName: 'Ana Pérez',
  submittedAt: '2026-10-20T12:00:00Z',
  questions: [
    {
      itemVersionId: 2,
      order: 2,
      type: 'OPEN_ANSWER',
      statement: 'Segunda',
      flags: [],
      events: [],
      snapshots: [],
    },
    {
      itemVersionId: 1,
      order: 1,
      type: 'OPEN_ANSWER',
      statement: 'Primera',
      flags: [
        {
          flagId: 'f-1',
          code: 'EXTERNAL_PASTE',
          severity: 'REVIEW',
          status: 'OPEN',
          createdAt: '',
          evidenceSeqs: [1],
        },
        {
          flagId: 'f-2',
          code: 'LEFT_EXAM',
          severity: 'REVIEW',
          status: 'DISMISSED',
          createdAt: '',
          evidenceSeqs: [],
        },
      ],
      events: [
        {
          seq: 1,
          type: 'PASTE',
          clientTs: '2026-10-20T11:00:00Z',
          data: { length: 60, internal: false },
        },
      ],
      snapshots: [],
    },
  ],
});

describe('IntegrityReviewDetailPageComponent', () => {
  let fixture: ComponentFixture<IntegrityReviewDetailPageComponent>;
  let resource: FakeHttpResource<IntegrityReviewDetail | undefined>;
  let detail: FakeHttpResource<IntegrityReviewDetail | undefined>['value'];
  let reload: ReturnType<typeof vi.fn>;
  let http: HttpTestingController;

  const buttonWith = (host: HTMLElement, text: string): HTMLButtonElement | undefined =>
    Array.from(host.querySelectorAll('button')).find(candidate =>
      candidate.textContent?.trim().includes(text),
    );

  // The alert section of one flag, found by its label.
  const flagSection = (host: HTMLElement, label: string): HTMLElement =>
    Array.from(host.querySelectorAll<HTMLElement>('section.flag')).find(
      section => section.getAttribute('aria-label') === label,
    )!;

  // Asks to discard the first open alert and confirms the dialog.
  const discardFirstAlert = (host: HTMLElement): void => {
    buttonWith(host, 'Descartar')!.click();
    fixture.detectChanges();
    const dialog = host.querySelector<HTMLElement>('[role="alertdialog"]')!;
    buttonWith(dialog, 'Confirmar')!.click();
    fixture.detectChanges();
    fixture.detectChanges();
  };

  beforeEach(() => {
    // Like the real `httpResource`, `value()` throws while `error()` is set.
    resource = fakeHttpResource<IntegrityReviewDetail | undefined>(buildDetail());
    detail = resource.value;
    reload = resource.reload;
    const service = {
      challengeTitles: signal(new Map([['challenge-1', 'Parcial de Java']])),
      detail: vi.fn(() => resource),
    };
    TestBed.configureTestingModule({
      imports: [IntegrityReviewDetailPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ evaluationId: 'eval-1' })),
            snapshot: { paramMap: convertToParamMap({ evaluationId: 'eval-1' }) },
          },
        },
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: IntegrityReviewService, useValue: service },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(IntegrityReviewDetailPageComponent);
    fixture.detectChanges();
    // HU117: the page reads the contact history of each open alert on its first render; these tests do not use it.
    http
      .match(req => req.method === 'GET' && req.url.endsWith('/contacts'))
      .forEach(req => req.flush([]));
    fixture.detectChanges();
  });

  it('shows questions in order, the suspicious badge, and readable event text', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text.indexOf('Primera')).toBeLessThan(text.indexOf('Segunda'));
    expect(text).toContain('Sospechosa');
    expect(text).toContain('Parcial de Java');
    expect(text).toContain('Pegó 60 caracteres de afuera');
    expect(text).toContain('Ana Pérez');
  });

  it('shows the load error instead of freezing when the detail fails', () => {
    resource.error.set(new Error('down'));
    expect(() => fixture.detectChanges()).not.toThrow();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'No pudimos cargar la revisión',
    );
  });

  it('explains a refused decision the interceptor wrapped in an ApiError (HU116)', () => {
    const forbidden = new ApiError(
      {
        type: 'https://tpi.utn.frc/errors/access-denied',
        title: 'Forbidden',
        status: 403,
        detail: 'Not the owner.',
        instance: '/api/theoretical-challenge',
        requestId: 'request-1',
      },
      'access-denied',
    );
    vi.spyOn(TestBed.inject(IntegrityResolutionService), 'resolve').mockReturnValue(
      throwError(() => forbidden),
    );
    const host = fixture.nativeElement as HTMLElement;

    discardFirstAlert(host);

    expect(flagSection(host, 'Pegado desde afuera').textContent).toContain(
      'No tenés permiso para resolver esta alerta.',
    );
    expect(host.textContent).not.toContain('Not the owner.');
  });

  it('shows a statement with code as the student read it, never with its Markdown fences', () => {
    detail.update(
      value =>
        value && {
          ...value,
          questions: value.questions.map(question =>
            question.order === 1
              ? { ...question, statement: 'Mirá esto\n\n```\nls -la\n```' }
              : question,
          ),
        },
    );
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('app-statement-view generic-code-block')).not.toBeNull();
    expect(host.textContent).not.toContain('```');
  });

  it('describes a saved answer snapshot in words, not with its raw key', () => {
    detail.update(
      value =>
        value && {
          ...value,
          questions: value.questions.map(question =>
            question.order === 1
              ? {
                  ...question,
                  events: [
                    ...question.events,
                    { seq: 2, type: 'ANSWER_SNAPSHOT', clientTs: '2026-10-20T11:01:00Z', data: {} },
                  ],
                }
              : question,
          ),
        },
    );
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Se guardó una foto del texto de la respuesta');
    expect(text).not.toContain('integrity.events.ANSWER_SNAPSHOT');
  });

  it('shows the unavailable-student label when the name is null', () => {
    detail.update(value => value && { ...value, studentName: null });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Alumno no disponible');
  });

  it('says the text snapshots are no longer kept when retention cleared them (HU118)', () => {
    detail.update(value => value && { ...value, snapshotsPurgedAt: '2026-10-22T12:00:00Z' });
    fixture.detectChanges();
    const notices = (fixture.nativeElement as HTMLElement).querySelectorAll('.snapshots-purged');
    expect(notices.length).toBe(2);
    expect(notices[0].textContent).toContain('Las fotos del texto ya no se conservan');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Pegó 60 caracteres de afuera',
    );
  });

  it('shows no retention notice while the snapshots are kept (HU118)', () => {
    detail.update(value => value && { ...value, snapshotsPurgedAt: null });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.snapshots-purged')).toBeNull();
  });

  it('offers the decisions for an OPEN alert and not for a DISMISSED one (HU116)', () => {
    const host = fixture.nativeElement as HTMLElement;

    const open = flagSection(host, 'Pegado desde afuera');
    expect(buttonWith(open, 'Descartar')).toBeTruthy();
    expect(buttonWith(open, 'Anular pregunta')).toBeTruthy();
    expect(buttonWith(open, 'Anular intento')).toBeTruthy();

    const dismissed = flagSection(host, 'Salió del examen');
    expect(dismissed.querySelector('app-integrity-flag-actions')).toBeNull();
    expect(dismissed.querySelector('button')).toBeNull();
  });

  it('a confirmed discard sends the PATCH for that alert and reloads the review (HU116)', () => {
    const host = fixture.nativeElement as HTMLElement;

    discardFirstAlert(host);

    const request = http.expectOne(
      req =>
        req.method === 'PATCH' &&
        req.url.endsWith('/theoretical-challenge/corrections/integrity/eval-1/flags/f-1'),
    );
    expect(request.request.body).toEqual({ action: 'DISMISS' });
    request.flush(RESOLUTION);
    fixture.detectChanges();

    expect(reload).toHaveBeenCalledTimes(1);
    http.verify();
  });

  it('a 409 keeps the page, shows the conflict on that alert and does not reload (HU116)', () => {
    const host = fixture.nativeElement as HTMLElement;

    discardFirstAlert(host);
    http
      .expectOne(req => req.method === 'PATCH')
      .flush({ code: 'item.conflict' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();

    expect(flagSection(host, 'Pegado desde afuera').textContent).toContain(
      'La alerta no se puede resolver en este estado.',
    );
    expect(reload).not.toHaveBeenCalled();
    http.verify();
  });

  it('a 400 shows the invalid-reason message on that alert (HU116)', () => {
    const host = fixture.nativeElement as HTMLElement;

    discardFirstAlert(host);
    http
      .expectOne(req => req.method === 'PATCH')
      .flush({ code: 'reason.invalid' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(flagSection(host, 'Pegado desde afuera').textContent).toContain(
      'El motivo no es válido.',
    );
    http.verify();
  });
});
