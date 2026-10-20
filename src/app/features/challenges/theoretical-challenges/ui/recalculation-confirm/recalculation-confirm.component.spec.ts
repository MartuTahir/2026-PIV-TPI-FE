import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { ImpactSummary } from '../../data-access/theory-bank.models';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { RecalculationConfirmComponent } from './recalculation-confirm.component';

describe('RecalculationConfirmComponent (HU51)', () => {
  let fixture: ComponentFixture<RecalculationConfirmComponent>;
  let events: string[];

  const IMPACT: ImpactSummary = {
    submissions: 20,
    requeuedAnswers: 0,
    contents: [{ contentId: 'c-1', courseCohortId: null, submissions: 20 }],
    questions: [{ label: '', submissions: 20 }],
  };

  const render = (impact: ImpactSummary): HTMLElement => {
    fixture = TestBed.createComponent(RecalculationConfirmComponent);
    fixture.componentRef.setInput('impact', impact);
    fixture.componentInstance.open.set(true);
    events = [];
    fixture.componentInstance.confirmed.subscribe(() => events.push('confirmed'));
    fixture.componentInstance.cancelled.subscribe(() => events.push('cancelled'));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const button = (host: HTMLElement, text: string): HTMLButtonElement =>
    Array.from(host.querySelectorAll('button')).find(candidate =>
      candidate.textContent?.includes(text),
    )!;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  it('is an alertdialog named by its title that reads the warning with the count (CI-66)', () => {
    const host = render(IMPACT);

    const dialog = host.querySelector('[role="alertdialog"]')!;
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(host.querySelector(`#${dialog.getAttribute('aria-labelledby')}`)?.textContent).toContain(
      'Confirmar el recálculo',
    );
    expect(
      host.querySelector(`#${dialog.getAttribute('aria-describedby')}`)?.textContent,
    ).toContain('Esto recalcula 20 entregas; algunas notas pueden bajar.');
  });

  it('says how many answers go back to the queue only when there are some', () => {
    expect(render(IMPACT).querySelector('.impact-queue')).toBeNull();

    const host = render({ ...IMPACT, requeuedAnswers: 3 });
    expect(host.querySelector('.impact-queue')?.textContent).toContain(
      '3 respuestas vuelven a tu cola de corrección.',
    );
  });

  it('hides the list of contents when no content has submissions', () => {
    expect(
      render({ submissions: 0, requeuedAnswers: 0, contents: [], questions: [] }).querySelector(
        'ul',
      ),
    ).toBeNull();
  });

  it('confirms with its button and cancels with the other one', () => {
    let host = render(IMPACT);
    button(host, 'Recalcular y guardar').click();
    expect(events).toEqual(['confirmed']);

    host = render(IMPACT);
    button(host, 'Cancelar').click();
    expect(events).toEqual(['cancelled']);
  });

  it('keeps the reason the professor types', () => {
    const host = render(IMPACT);
    const textarea = host.querySelector('textarea')!;
    textarea.value = 'la correcta era la B';
    textarea.dispatchEvent(new Event('input'));

    expect(fixture.componentInstance.reason()).toBe('la correcta era la B');
    expect(textarea.maxLength).toBe(500);
  });
});
