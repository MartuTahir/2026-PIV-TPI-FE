import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { fakeHttpResource } from '../../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { IntegrityReviewList } from '../../data-access/integrity-review.models';
import { IntegrityReviewService } from '../../data-access/integrity-review.service';
import { IntegrityReviewPageComponent } from './integrity-review-page.component';

describe('IntegrityReviewPageComponent', () => {
  let fixture: ComponentFixture<IntegrityReviewPageComponent>;
  // Like the real `httpResource`, `value()` throws while `error()` is set.
  const list = fakeHttpResource<IntegrityReviewList | undefined>({
    items: [
      {
        evaluationId: 'eval-1',
        contentId: 'content-1',
        challengeId: 'challenge-1',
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
  const result = list.value;
  const page = signal(0);
  const size = signal(10);
  const challengeId = signal('');
  const challengeTitles = signal(
    new Map([
      ['challenge-1', 'Parcial de Java'],
      ['challenge-2', 'Arreglos'],
    ]),
  );
  const service = {
    list,
    page,
    size,
    challengeId,
    challengeTitles,
  };
  beforeEach(() => {
    list.error.set(undefined);
    list.reload.mockReset();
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
    expect(root.textContent).toContain('Parcial de Java');
    expect(root.textContent).not.toContain('content-1');
    expect(root.querySelector('a[href*="eval-1"]')).not.toBeNull();
    expect(root.textContent).toContain('Ana Pérez');
  });
  it('shows the load error with a retry when the queue fails, instead of freezing', () => {
    list.error.set(new Error('down'));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('app-error-state')?.textContent).toContain(
      'No pudimos cargar la revisión',
    );
    [...root.querySelectorAll('app-error-state generic-button')]
      .find(element => element.textContent?.includes('Reintentar'))
      ?.dispatchEvent(new Event('click'));
    expect(list.reload).toHaveBeenCalledTimes(1);
  });
  it('shows the unavailable-student label when the name is null', () => {
    result.update(
      value =>
        value && { ...value, items: value.items.map(item => ({ ...item, studentName: null })) },
    );
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Alumno no disponible');
  });
  it('uses the singular for one open alert and one flagged question', () => {
    result.update(
      value => value && { ...value, items: value.items.map(item => ({ ...item, openFlags: 1 })) },
    );
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('1 alerta abierta');
    expect(text).toContain('1 pregunta señalada');
  });
  it('names an attempt whose challenge the engine does not list with a generic title', () => {
    result.update(
      value =>
        value && { ...value, items: value.items.map(item => ({ ...item, challengeId: 'other' })) },
    );
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Desafío sin nombre');
  });
  it('filters by the professor challenges by title, sorted, and resets to the first page', () => {
    const options = (
      fixture.componentInstance as unknown as { challengeOptions(): { label: string }[] }
    ).challengeOptions();
    expect(options.map(option => option.label)).toEqual([
      'Todos los desafíos',
      'Arreglos',
      'Parcial de Java',
    ]);
    page.set(3);
    (fixture.componentInstance as unknown as { setChallenge(value: string): void }).setChallenge(
      'challenge-1',
    );
    expect(challengeId()).toBe('challenge-1');
    expect(page()).toBe(0);
  });
});
