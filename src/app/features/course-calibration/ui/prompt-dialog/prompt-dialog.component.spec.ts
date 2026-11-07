import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericButton, GenericModal } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { PromptDialogComponent } from './prompt-dialog.component';

describe('PromptDialogComponent', () => {
  let fixture: ComponentFixture<PromptDialogComponent>;
  const text = (): string => document.body.textContent ?? '';
  const modal = (): GenericModal =>
    fixture.debugElement.query(By.directive(GenericModal)).componentInstance as GenericModal;
  const buttons = (): string[] =>
    fixture.debugElement
      .queryAll(By.directive(GenericButton))
      .map(item => ((item.nativeElement as HTMLElement).textContent ?? '').trim());

  const show = (inputs: Record<string, unknown>): void => {
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PromptDialogComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(PromptDialogComponent);
    show({
      phase: 'edit',
      promptHead: 'Armá una rúbrica',
      attemptsUsed: 1,
    });
  });

  it('edits the prompt with Cancel and Send on the right, Send last', () => {
    expect(modal().title()).toBe('Pedido a la IA');
    expect(text()).toContain('Intentos sin información suficiente: 1 de 3.');
    expect(buttons().slice(-2)).toEqual(['Cancelar', 'Enviar']);
    const send = vi.fn();
    fixture.componentInstance.send.subscribe(send);
    const enviar = fixture.debugElement.queryAll(By.directive(GenericButton)).at(-1)!;
    (enviar.nativeElement as HTMLElement).querySelector('button')!.click();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('shows the criteria block read only between two editable texts', () => {
    show({
      promptHead: 'Intro',
      criteriaBlock: '- Claridad (clave claridad, peso 60 %)',
      promptTail: 'Cierre',
    });
    const block = document.body.querySelector('[data-testid="prompt-criteria"]');
    expect(block?.textContent).toBe('- Claridad (clave claridad, peso 60 %)');
    expect(block?.closest('textarea')).toBeNull();
    expect(document.body.querySelectorAll('textarea')).toHaveLength(2);
    expect(text()).toContain('Se arma con tus criterios');
    const heads: string[] = [];
    const tails: string[] = [];
    fixture.componentInstance.headChange.subscribe(value => heads.push(value));
    fixture.componentInstance.tailChange.subscribe(value => tails.push(value));
    const [head, tail] = Array.from(document.body.querySelectorAll('textarea'));
    head.value = 'Intro nueva';
    head.dispatchEvent(new Event('input'));
    tail.value = 'Cierre nuevo';
    tail.dispatchEvent(new Event('input'));
    expect(heads).toEqual(['Intro nueva']);
    expect(tails).toEqual(['Cierre nuevo']);
  });

  it('does not send the criteria block alone: the teacher has to write something', () => {
    show({
      promptHead: ' ',
      criteriaBlock: '- Claridad (clave claridad, peso 60 %)',
      promptTail: '',
    });
    const enviar = fixture.debugElement.queryAll(By.directive(GenericButton)).at(-1)!;
    expect((enviar.nativeElement as HTMLElement).querySelector('button')!.disabled).toBe(true);
  });

  it('keeps one editable text when the prompt has no criteria block', () => {
    expect(document.body.querySelector('[data-testid="prompt-criteria"]')).toBeNull();
    expect(document.body.querySelectorAll('textarea')).toHaveLength(1);
  });

  it('cannot be closed while the AI works, and says how long it has been', () => {
    show({ phase: 'checking', sentAt: 0, now: 75_000 });
    expect(modal().title()).toBe('Prompt enviado');
    expect(modal().dismissable()).toBe(false);
    expect(text()).toContain('La IA está revisando tu pedido.');
    expect(text()).toContain('Lleva 01:15');
    show({ phase: 'proposing' });
    expect(text()).toContain('La IA está armando la propuesta.');
  });

  it('lists what is missing per criterion and offers to fix the criteria', () => {
    show({
      phase: 'missing',
      attemptsUsed: 2,
      missing: [{ name: 'Claridad', reason: 'No dice qué se observa en el alumno.' }],
    });
    expect(modal().title()).toBe('La IA necesita más datos');
    expect(text()).toContain('Claridad');
    expect(text()).toContain('2 / 3');
    expect(buttons().slice(-2)).toEqual(['Editar el pedido', 'Corregir criterios']);
  });

  it('counts down the block and lets the teacher try again when it is over', () => {
    show({ phase: 'blocked', blockedUntil: 125_000, now: 0 });
    expect(text()).toContain('02:05');
    expect(buttons()).not.toContain('Volver a intentar');
    show({ now: 125_000 });
    expect(text()).toContain('Ya podés volver a intentar.');
    expect(buttons()).toContain('Volver a intentar');
  });

  it('explains a failure in plain words, never as the teacher’s fault for a server error', () => {
    show({ phase: 'failed', failure: 'BUDGET_EXHAUSTED' });
    expect(text()).toContain('El curso no tiene presupuesto de IA disponible.');
    show({ failure: 'UNKNOWN' });
    expect(text()).toContain('No es por tu rúbrica');
  });
});
