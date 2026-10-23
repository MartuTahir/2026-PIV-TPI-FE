import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { IntegrityReviewDetail } from '../../data-access/integrity-review.models';
import { IntegrityReviewService } from '../../data-access/integrity-review.service';
import { IntegrityReviewDetailPageComponent } from './integrity-review-detail-page.component';

describe('IntegrityReviewDetailPageComponent', () => {
  let fixture: ComponentFixture<IntegrityReviewDetailPageComponent>;
  const detail = signal<IntegrityReviewDetail | undefined>({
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
  });
  const service = {
    challengeTitles: signal(new Map([['challenge-1', 'Parcial de Java']])),
    detail: vi.fn(() => ({
      value: detail,
      isLoading: signal(false),
      error: signal(undefined),
      reload: vi.fn(),
    })),
  };
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [IntegrityReviewDetailPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: IntegrityReviewService, useValue: service },
      ],
    });
    fixture = TestBed.createComponent(IntegrityReviewDetailPageComponent);
    fixture.detectChanges();
  });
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
});
