import { ComponentFixture, TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

import { provideSystemSettingsTesting } from '../../../../../core/config/system-settings/system-settings.testing';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { GradeCorrection } from '../../data-access/code-review.models';
import { GradeCorrectionStripComponent } from './grade-correction-strip.component';

const render = (
  correction: GradeCorrection,
  canChange = false,
): ComponentFixture<GradeCorrectionStripComponent> => {
  TestBed.configureTestingModule({
    imports: [GradeCorrectionStripComponent],
    providers: [provideSystemSettingsTesting(), provideSpanishI18n()],
  });
  const fixture = TestBed.createComponent(GradeCorrectionStripComponent);
  fixture.componentRef.setInput('correction', correction);
  fixture.componentRef.setInput('canChange', canChange);
  fixture.detectChanges();
  return fixture;
};

const text = (fixture: ComponentFixture<GradeCorrectionStripComponent>): string =>
  (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';

describe('GradeCorrectionStripComponent', () => {
  it('shows the automatic grade struck through, the grade of the professor and the reason', () => {
    const fixture = render({
      original: 70,
      final: 75.5,
      reason: 'La rúbrica era más estricta',
      confirmedAt: '2026-10-09T12:00:00Z',
    });
    const was = (fixture.nativeElement as HTMLElement).querySelector('s');

    expect(was?.textContent?.trim()).toBe('70');
    expect(was?.getAttribute('aria-label')).toBe('antes 70');
    expect(text(fixture)).toContain('Nota de la IA');
    expect(text(fixture)).toContain('Nota del profesor 75,5');
    expect(text(fixture)).toContain('Motivo: La rúbrica era más estricta');
    expect(text(fixture)).toContain('Corregida el');
  });

  it('leaves out what the reader does not know', () => {
    const fixture = render({ original: null, final: 75, reason: null, confirmedAt: null });

    expect((fixture.nativeElement as HTMLElement).querySelector('s')).toBeNull();
    expect(text(fixture)).not.toContain('Nota de la IA');
    expect(text(fixture)).not.toContain('Motivo');
    expect(text(fixture)).not.toContain('Corregida el');
    expect(text(fixture)).toContain('Nota del profesor 75');
  });

  it('offers the change only to the teacher', () => {
    const teacher = render({ original: 70, final: 75, reason: null, confirmedAt: null }, true);
    let requested = 0;
    teacher.componentInstance.changeRequested.subscribe(() => requested++);
    Array.from((teacher.nativeElement as HTMLElement).querySelectorAll('button'))
      .find(element => element.textContent?.trim() === 'Cambiar')
      ?.click();
    expect(requested).toBe(1);
  });

  it('does not offer the change to the student', () => {
    const student = render({ original: 70, final: 75, reason: null, confirmedAt: null });
    expect((student.nativeElement as HTMLElement).querySelector('button')).toBeNull();
  });
});
