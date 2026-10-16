import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { NpcDialogueComponent, type NpcDialogueFrame } from './npc-dialogue.component';

const FRAME: NpcDialogueFrame = {
  text: '¿Qué imprime?',
  code: 'print(1)',
  options: [
    { id: 'answer-0', label: '1' },
    { id: 'bye', label: 'Chau' },
  ],
};

describe('NpcDialogueComponent', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });
  afterEach(() => vi.useRealTimers());

  function render(frame: NpcDialogueFrame = FRAME): {
    fixture: ComponentFixture<NpcDialogueComponent>;
    el: HTMLElement;
  } {
    const fixture = TestBed.createComponent(NpcDialogueComponent);
    fixture.componentRef.setInput('speaker', 'Zorg');
    fixture.componentRef.setInput('frame', frame);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el };
  }

  it('types the text out and only then shows the code and the options', () => {
    const { fixture, el } = render();
    expect(el.querySelector('.npc-dialogue-text')?.textContent?.trim()).toBe('');
    expect(el.querySelector('.npc-dialogue-options')).toBeNull();

    vi.advanceTimersByTime(2000);
    fixture.detectChanges();
    expect(el.querySelector('.npc-dialogue-text')?.textContent?.trim()).toBe(FRAME.text);
    expect(el.querySelector('.npc-dialogue-code')?.textContent).toContain('print(1)');
    expect(el.querySelectorAll('.npc-dialogue-options generic-button').length).toBe(2);
  });

  it('clicking the box skips the typing', () => {
    const { fixture, el } = render();
    el.querySelector<HTMLButtonElement>('.npc-dialogue-body')!.click();
    fixture.detectChanges();
    expect(el.querySelector('.npc-dialogue-text')?.textContent?.trim()).toBe(FRAME.text);
  });

  it('emits the picked option and "bye" from the close button', () => {
    const { fixture, el } = render();
    const picked: string[] = [];
    fixture.componentInstance.choose.subscribe(id => picked.push(id));
    el.querySelector<HTMLButtonElement>('.npc-dialogue-body')!.click();
    fixture.detectChanges();
    el.querySelector<HTMLElement>('.npc-dialogue-options button')!.click();
    el.querySelector<HTMLButtonElement>('button[aria-label="Esc ✕"]')!.click();
    expect(picked).toEqual(['answer-0', 'bye']);
  });

  it('is a modal dialog in a kit card, named after the speaker', () => {
    const { el } = render();
    const dialog = el.querySelector('[role="dialog"]');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(dialog?.querySelector('generic-card')).toBeTruthy();
    const titleId = dialog?.getAttribute('aria-labelledby') ?? '';
    expect(document.getElementById(titleId)?.textContent?.trim()).toBe('Charla con Zorg');
  });

  it('takes the focus when it opens and gives it back when it closes', async () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();

    const { fixture, el } = render();
    await fixture.whenStable();
    expect(document.activeElement).toBe(el.querySelector('[role="dialog"]'));

    fixture.destroy();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });
});
