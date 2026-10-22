import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { IntegrityReviewDetail } from '../../data-access/integrity-review.models';
import { IntegrityReviewService } from '../../data-access/integrity-review.service';
import { IntegrityReviewDetailPageComponent } from './integrity-review-detail-page.component';

describe('IntegrityReviewDetailPageComponent', () => {
  let fixture: ComponentFixture<IntegrityReviewDetailPageComponent>;
  let httpMock: HttpTestingController;

  const CONTACT_URL = '/corrections/integrity/eval-1/flags/f-1/contact';

  const initialDetail: IntegrityReviewDetail = {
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
  };
  const detail = signal<IntegrityReviewDetail | undefined>(initialDetail);
  const reload = vi.fn();
  const service = {
    challengeTitles: signal(new Map([['challenge-1', 'Parcial de Java']])),
    detail: vi.fn(() => ({
      value: detail,
      isLoading: signal(false),
      error: signal(undefined),
      reload,
    })),
  };

  const setFlagStatus = (status: string): void => {
    detail.update(
      value =>
        value && {
          ...value,
          questions: value.questions.map(question => ({
            ...question,
            flags: question.flags.map(flag => ({ ...flag, status })),
          })),
        },
    );
    fixture.detectChanges();
  };

  beforeEach(() => {
    detail.set(initialDetail);
    reload.mockReset();
    TestBed.configureTestingModule({
      imports: [IntegrityReviewDetailPageComponent],
      providers: [
        provideSpanishI18n(),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ evaluationId: 'eval-1' })),
            snapshot: { paramMap: convertToParamMap({ evaluationId: 'eval-1' }) },
          },
        },
        { provide: IntegrityReviewService, useValue: service },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(IntegrityReviewDetailPageComponent);
    fixture.detectChanges();
  });

  afterEach(() => httpMock.verify());

  it('shows questions in order, the suspicious badge, and readable event text', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text.indexOf('Primera')).toBeLessThan(text.indexOf('Segunda'));
    expect(text).toContain('Sospechosa');
    expect(text).toContain('1 alerta');
    expect(text).not.toContain('1 alertas');
    expect(text).toContain('Parcial de Java');
    expect(text).toContain('Pegó 60 caracteres de afuera');
    expect(text).toContain('Ana Pérez');
  });

  it('shows the unavailable-student label when the name is null', () => {
    detail.update(value => value && { ...value, studentName: null });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Alumno no disponible');
  });

  it('shows the contact form for an open alert and not for a dismissed one', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-integrity-contact-form')).not.toBeNull();

    setFlagStatus('DISMISSED');

    expect(host.querySelector('app-integrity-contact-form')).toBeNull();
  });

  it('posts the message to the contact endpoint of the alert and reloads the detail', () => {
    const host = fixture.nativeElement as HTMLElement;
    const textarea = host.querySelector('textarea')!;
    textarea.value = 'Pasá por mi consulta.';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    Array.from(host.querySelectorAll('button'))
      .find(candidate => candidate.textContent?.includes('Contactar al alumno'))!
      .click();

    const request = httpMock.expectOne(req => req.url.endsWith(CONTACT_URL));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ message: 'Pasá por mi consulta.' });
    request.flush({ contactId: 'c-1', flagStatus: 'CONTACTED', notified: true });
    fixture.detectChanges();

    expect(reload).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain('El alumno recibió la notificación con tu mensaje.');
  });

  it('keeps the message and shows the failure when the back is unavailable', () => {
    const host = fixture.nativeElement as HTMLElement;
    const textarea = host.querySelector('textarea')!;
    textarea.value = 'Hola';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    Array.from(host.querySelectorAll('button'))
      .find(candidate => candidate.textContent?.includes('Contactar al alumno'))!
      .click();

    httpMock
      .expectOne(req => req.url.endsWith(CONTACT_URL))
      .flush('boom', { status: 503, statusText: 'Service Unavailable' });
    fixture.detectChanges();

    expect(host.querySelector('textarea')!.value).toBe('Hola');
    expect(host.textContent).toContain('Revisá tu conexión e intentá de nuevo.');
    expect(reload).not.toHaveBeenCalled();
  });
});
