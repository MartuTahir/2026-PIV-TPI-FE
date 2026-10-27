import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { CorrectionGradeFormComponent } from './correction-grade-form.component';

describe('CorrectionGradeFormComponent', () => {
  let fixture: ComponentFixture<CorrectionGradeFormComponent>;
  let typed: string[];
  let settled: number;

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const buttonWith = (text: string): HTMLButtonElement | undefined =>
    Array.from(host().querySelectorAll('button')).find(button =>
      button.textContent?.trim().includes(text),
    );

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(CorrectionGradeFormComponent);
    fixture.componentRef.setInput('max', '40,00');
    fixture.componentRef.setInput('maxFeedbackLength', 2000);
    fixture.componentRef.setInput('presets', [
      { label: '0', value: '0,00' },
      { label: 'Mitad', value: '20,00' },
      { label: 'Máximo', value: '40,00' },
    ]);
    typed = [];
    settled = 0;
    fixture.componentInstance.gradeChange.subscribe(value => typed.push(value));
    fixture.componentInstance.settle.subscribe(() => settled++);
    fixture.detectChanges();
  });

  it('shows the maximum next to the grade field', () => {
    expect(host().querySelector('.grade-row')?.textContent).toContain('/ 40,00');
  });

  it('fills the grade with a shortcut, named after the value it sets', () => {
    const half = buttonWith('Mitad')!;
    expect(half.getAttribute('aria-label')).toBe('Poner 20,00 de nota');

    half.click();

    expect(typed).toEqual(['20,00']);
  });

  it('settles when the grade field is submitted with Enter', () => {
    host()
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    expect(settled).toBe(1);
  });

  it('does not settle on submit while another grade is on its way', () => {
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();

    host()
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    expect(settled).toBe(0);
  });

  it('asks for a reason only when the answer already has a grade', () => {
    expect(host().textContent).not.toContain('Motivo');

    fixture.componentRef.setInput('settled', true);
    fixture.detectChanges();

    expect(host().querySelectorAll('textarea').length).toBe(2);
  });
});
