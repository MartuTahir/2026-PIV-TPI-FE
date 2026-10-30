import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';

import { GradeAdjustmentFormComponent } from './grade-adjustment-form.component';

describe('GradeAdjustmentFormComponent', () => {
  let fixture: ComponentFixture<GradeAdjustmentFormComponent>;
  let root: HTMLElement;

  const component = (): GradeAdjustmentFormComponent => fixture.componentInstance;
  const text = (): string => root.textContent ?? '';
  const flush = (): void => {
    TestBed.tick();
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GradeAdjustmentFormComponent],
      providers: [provideFakeI18n()],
    });
    fixture = TestBed.createComponent(GradeAdjustmentFormComponent);
    root = fixture.nativeElement as HTMLElement;
    flush();
  });

  it('shows no error while the section is empty', () => {
    expect(component().qualityError()).toBe('');
    expect(component().reasonError()).toBe('');
    expect(text()).not.toContain('practicalReview.code.review.grade.held');
  });

  it('shows the grade in force, or that there is none', () => {
    expect(component().currentText()).toBe('practicalReview.code.review.grade.none');

    fixture.componentRef.setInput('currentQuality', 70);
    flush();
    expect(component().currentText()).toBe('70');
  });

  it('asks for the reason once a grade is typed, and for the grade once a reason is', () => {
    component().quality.set('80');
    flush();
    expect(component().reasonError()).toBe(
      'practicalReview.code.review.grade.errors.reason.required',
    );
    expect(component().qualityError()).toBe('');

    component().quality.set('');
    component().reason.set('Compila.');
    flush();
    expect(component().qualityError()).toBe(
      'practicalReview.code.review.grade.errors.quality.required',
    );
  });

  it('flags a grade that is not 0 to 100 with two decimals', () => {
    component().quality.set('80.005');
    component().reason.set('Motivo');
    flush();

    expect(component().qualityError()).toBe(
      'practicalReview.code.review.grade.errors.quality.invalid',
    );
  });

  it('offers the waiver only for an attempt that failed its minimums, and explains it once checked', () => {
    const box = (): HTMLInputElement | null => root.querySelector('generic-checkbox input');
    expect(box()).toBeNull();
    fixture.componentRef.setInput('requiredMinimumsMet', true);
    flush();
    expect(box()).toBeNull();

    fixture.componentRef.setInput('requiredMinimumsMet', false);
    flush();
    expect(text()).toContain('practicalReview.code.review.grade.minimums.failedNotice');
    expect(text()).not.toContain('practicalReview.code.review.grade.minimums.waiveNotice');

    box()?.click();
    flush();
    expect(component().minimumsWaived()).toBe(true);
    expect(text()).toContain('practicalReview.code.review.grade.minimums.waiveNotice');
  });

  it('offers the re-corrected grade only when there is one, and takes it as the final grade', () => {
    expect(text()).not.toContain('practicalReview.code.review.grade.useRegrade');

    fixture.componentRef.setInput('regradeQuality', 72.5);
    flush();
    expect(text()).toContain('practicalReview.code.review.grade.useRegrade');

    component().useRegrade();
    expect(component().quality()).toBe('72.5');
  });
});
