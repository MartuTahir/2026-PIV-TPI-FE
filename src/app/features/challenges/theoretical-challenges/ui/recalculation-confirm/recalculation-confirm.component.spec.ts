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

  it('is a modal dialog named by its title that reads the warning with the count (CI-66)', () => {
    const host = render(IMPACT);

    const dialog = host.querySelector('[role="dialog"]')!;
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-label')).toContain('Confirmar el recálculo');
    expect(dialog.textContent).toContain('Esto recalcula 20 entregas; algunas notas pueden bajar.');
  });

  it('asks for a reason and waits for the save: busy, nothing can be pressed or dismissed', () => {
    const host = render(IMPACT);
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();

    const actions = [...host.querySelectorAll<HTMLButtonElement>('.impact-actions button')];
    expect(actions.length).toBe(2);
    expect(actions.every(action => action.disabled)).toBe(true);
    expect(host.textContent).toContain('Guardando…');
    // Not dismissable while busy: the dialog has no close button.
    expect(host.querySelector('.tpi-modal-head button')).toBeNull();
    expect(fixture.componentInstance.open()).toBe(true);
  });

  it('stays open when confirmed: the page closes it once the save answers', () => {
    const host = render(IMPACT);
    button(host, 'Recalcular y guardar').click();
    fixture.detectChanges();

    expect(events).toEqual(['confirmed']);
    expect(fixture.componentInstance.open()).toBe(true);
  });

  it('says how many answers go back to the queue only when there are some', () => {
    expect(render(IMPACT).querySelector('.impact-queue')).toBeNull();

    const host = render({ ...IMPACT, requeuedAnswers: 3 });
    expect(host.querySelector('.impact-queue')?.textContent).toContain(
      '3 respuestas vuelven a tu cola de corrección.',
    );
  });

  it('reads one submission, one answer and one recalculation in singular', () => {
    const one: ImpactSummary = {
      submissions: 1,
      requeuedAnswers: 1,
      contents: [{ contentId: 'c-1', courseCohortId: null, submissions: 1 }],
      questions: [{ label: '', submissions: 1 }],
    };
    const host = render(one);
    expect(host.textContent).toContain('Esto recalcula 1 entrega; algunas notas pueden bajar.');
    expect(host.querySelector('.impact-queue')?.textContent).toContain(
      '1 respuesta vuelve a tu cola de corrección.',
    );
    expect(host.querySelector('.impact-content-count')?.textContent?.trim()).toBe('1 entrega');

    const composition = render({
      ...one,
      questions: [
        { label: 'Pregunta 1: A', submissions: 1 },
        { label: 'Pregunta 2: B', submissions: 0 },
      ],
    });
    const counts = Array.from(composition.querySelectorAll('.impact-content-count')).map(count =>
      count.textContent?.trim(),
    );
    expect(counts).toEqual(['1 entrega', '0 entregas', '1 recálculo']);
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

  describe('course of each affected content (UUID-008)', () => {
    const COHORT = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
    const withContents = (contents: ImpactSummary['contents']): ImpactSummary => ({
      ...IMPACT,
      contents,
    });
    const labels = (host: HTMLElement): string[] =>
      Array.from(host.querySelectorAll('.impact-content-name')).map(
        node => node.textContent?.trim() ?? '',
      );

    it('never shows the cohort id, not even shortened', () => {
      const host = render(
        withContents([{ contentId: 'c-1', courseCohortId: COHORT, submissions: 5 }]),
      );
      expect(host.textContent).not.toContain(COHORT.slice(0, 8));
      expect(host.textContent).not.toContain(COHORT);
    });

    it('says the course is not identified when its name is not known', () => {
      const host = render(
        withContents([{ contentId: 'c-1', courseCohortId: COHORT, submissions: 5 }]),
      );
      expect(labels(host)).toEqual(['Contenido 1 · curso sin identificar']);
    });

    it('names the course when the page knows it', () => {
      fixture = TestBed.createComponent(RecalculationConfirmComponent);
      fixture.componentRef.setInput(
        'impact',
        withContents([{ contentId: 'c-1', courseCohortId: COHORT, submissions: 5 }]),
      );
      fixture.componentRef.setInput('courseNames', new Map([[COHORT, 'Programación IV']]));
      fixture.componentInstance.open.set(true);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      expect(labels(host)).toEqual(['Contenido 1 · curso Programación IV']);
      expect(host.textContent).not.toContain(COHORT.slice(0, 8));
    });

    it('keeps the label of a content without a course', () => {
      const host = render(
        withContents([{ contentId: 'c-1', courseCohortId: null, submissions: 5 }]),
      );
      expect(labels(host)).toEqual(['Contenido 1 · curso sin identificar']);
    });

    it('treats a blank course name as not identified', () => {
      fixture = TestBed.createComponent(RecalculationConfirmComponent);
      fixture.componentRef.setInput(
        'impact',
        withContents([{ contentId: 'c-1', courseCohortId: COHORT, submissions: 5 }]),
      );
      fixture.componentRef.setInput('courseNames', new Map([[COHORT, '  ']]));
      fixture.componentInstance.open.set(true);
      fixture.detectChanges();
      expect(labels(fixture.nativeElement as HTMLElement)).toEqual([
        'Contenido 1 · curso sin identificar',
      ]);
    });

    it('names each content by its own course and position', () => {
      const other = '9f8e7d6c-5b4a-4392-8170-6f5e4d3c2b1a';
      fixture = TestBed.createComponent(RecalculationConfirmComponent);
      fixture.componentRef.setInput(
        'impact',
        withContents([
          { contentId: 'c-1', courseCohortId: COHORT, submissions: 5 },
          { contentId: 'c-2', courseCohortId: other, submissions: 3 },
        ]),
      );
      fixture.componentRef.setInput('courseNames', new Map([[COHORT, 'Programación IV']]));
      fixture.componentInstance.open.set(true);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      expect(labels(host)).toEqual([
        'Contenido 1 · curso Programación IV',
        'Contenido 2 · curso sin identificar',
      ]);
      expect(host.textContent).not.toContain(other.slice(0, 8));
    });
  });
});
