import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { IntegrityReviewList } from '../../data-access/integrity-review.models';
import { IntegrityReviewService } from '../../data-access/integrity-review.service';
import { IntegrityReviewPageComponent } from './integrity-review-page.component';

describe('IntegrityReviewPageComponent', () => {
  let fixture: ComponentFixture<IntegrityReviewPageComponent>;
  const result = signal<IntegrityReviewList | undefined>({
    items: [
      {
        evaluationId: 'eval-1',
        contentId: 'content-1',
        contentTitle: 'Parcial 1',
        attemptLabel: 'Intento 2',
        studentName: 'Ana Pérez',
        submittedAt: '2026-10-20T12:00:00Z',
        openFlags: 2,
        flaggedQuestions: 1,
      },
    ],
    page: 0,
    size: 10,
    total: 1,
  });
  const page = signal(0);
  const size = signal(10);
  const contentId = signal('');
  const service = {
    list: { value: result, isLoading: signal(false), error: signal(undefined), reload: vi.fn() },
    page,
    size,
    contentId,
  };
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [IntegrityReviewPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: IntegrityReviewService, useValue: service },
      ],
    });
    fixture = TestBed.createComponent(IntegrityReviewPageComponent);
    fixture.detectChanges();
  });
  it('lists the attempt and navigates to its detail', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Parcial 1');
    expect(root.querySelector('a[href*="eval-1"]')).not.toBeNull();
    expect(root.textContent).toContain('Ana Pérez');
  });
  it('shows the unavailable-student label when the name is null', () => {
    result.update(
      value =>
        value && { ...value, items: value.items.map(item => ({ ...item, studentName: null })) },
    );
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Alumno no disponible');
  });
  it('resets to the first page when the content filter changes', () => {
    page.set(3);
    (fixture.componentInstance as unknown as { setContent(value: string): void }).setContent(
      'content-1',
    );
    expect(contentId()).toBe('content-1');
    expect(page()).toBe(0);
  });
});
