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
    const close = el.querySelector<HTMLButtonElement>('.npc-dialogue-close')!;
    expect(close.getAttribute('aria-label')).toBe('Cerrar');
    close.click();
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

  describe('Enter continues the talk (T-69.1)', () => {
    const TALK: NpcDialogueFrame = {
      text: 'Hola, viajero',
      options: [
        { id: 'next', label: 'Seguir' },
        { id: 'bye', label: 'Chau' },
      ],
    };

    function pressEnter(
      target: EventTarget = document,
      init: KeyboardEventInit = {},
    ): KeyboardEvent {
      const enter = new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
        ...init,
      });
      target.dispatchEvent(enter);
      return enter;
    }

    function listen(fixture: ComponentFixture<NpcDialogueComponent>): string[] {
      const picked: string[] = [];
      fixture.componentInstance.choose.subscribe(id => picked.push(id));
      return picked;
    }

    it('first shows the whole line, then picks "Seguir"', () => {
      const { fixture, el } = render(TALK);
      const picked = listen(fixture);

      const first = pressEnter();
      fixture.detectChanges();
      expect(first.defaultPrevented).toBe(true);
      expect(el.querySelector('.npc-dialogue-text')?.textContent?.trim()).toBe(TALK.text);
      expect(picked).toEqual([]);

      pressEnter();
      expect(picked).toEqual(['next']);
    });

    it('also continues while the text has the focus (after clicking it to skip the typing)', () => {
      const { fixture, el } = render(TALK);
      const picked = listen(fixture);
      const text = el.querySelector<HTMLButtonElement>('.npc-dialogue-body')!;
      text.click();
      fixture.detectChanges();

      pressEnter(text);
      expect(picked).toEqual(['next']);
    });

    it('picks the only option when there is just one, like "Chau"', () => {
      const { fixture } = render({ text: 'Nos vemos', options: [{ id: 'bye', label: 'Chau' }] });
      const picked = listen(fixture);
      pressEnter();
      fixture.detectChanges();
      expect(picked).toEqual([]);

      const enter = pressEnter();
      expect(enter.defaultPrevented).toBe(true);
      expect(picked).toEqual(['bye']);
    });

    it('does nothing with two or more options and no "Seguir": the student picks one', () => {
      const { fixture } = render();
      const picked = listen(fixture);
      pressEnter();
      fixture.detectChanges();

      const enter = pressEnter();
      expect(enter.defaultPrevented).toBe(false);
      expect(picked).toEqual([]);
    });

    it('leaves Enter to a focused option or the close button', () => {
      const { fixture, el } = render(TALK);
      const picked = listen(fixture);
      vi.advanceTimersByTime(2000);
      fixture.detectChanges();

      const enter = pressEnter(el.querySelector<HTMLElement>('.npc-dialogue-options button')!);
      pressEnter(el.querySelector<HTMLElement>('.npc-dialogue-close')!);
      expect(enter.defaultPrevented).toBe(false);
      expect(picked).toEqual([]);
    });

    describe('choices like "Ir al cuestionario / Todavía no"', () => {
      const CHOICE: NpcDialogueFrame = {
        text: '¿Vamos?',
        options: [
          { id: 'go', label: 'Ir al cuestionario' },
          { id: 'bye', label: 'Todavía no' },
        ],
      };

      function pressTab(target: HTMLElement, shiftKey = false): KeyboardEvent {
        const tab = new KeyboardEvent('keydown', {
          key: 'Tab',
          shiftKey,
          bubbles: true,
          cancelable: true,
        });
        target.dispatchEvent(tab);
        return tab;
      }

      async function shown(): Promise<{
        fixture: ComponentFixture<NpcDialogueComponent>;
        el: HTMLElement;
        box: HTMLElement;
        options: HTMLButtonElement[];
      }> {
        const { fixture, el } = render(CHOICE);
        await fixture.whenStable();
        vi.advanceTimersByTime(2000);
        fixture.detectChanges();
        const box = el.querySelector<HTMLElement>('[role="dialog"]')!;
        const options = [...el.querySelectorAll<HTMLButtonElement>('.npc-dialogue-options button')];
        return { fixture, el, box, options };
      }

      it('Tab from the box goes straight to the first option, not to the close button', async () => {
        const { box, options } = await shown();
        expect(document.activeElement).toBe(box);

        const tab = pressTab(box);
        expect(tab.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(options[0]);
      });

      it('Tab from the text also goes to the first option', async () => {
        const { el, options } = await shown();
        const text = el.querySelector<HTMLElement>('.npc-dialogue-body')!;
        text.focus();
        pressTab(text);
        expect(document.activeElement).toBe(options[0]);
      });

      it('leaves Tab between the options and Shift+Tab to the browser', async () => {
        const { box, options } = await shown();
        expect(pressTab(options[0]).defaultPrevented).toBe(false);
        expect(pressTab(box, true).defaultPrevented).toBe(false);
      });

      it('does not move the focus to an option while the line is still being typed', async () => {
        const { fixture, el } = render(CHOICE);
        await fixture.whenStable();
        const box = el.querySelector<HTMLElement>('[role="dialog"]')!;
        expect(pressTab(box).defaultPrevented).toBe(false);
        expect(document.activeElement).toBe(box);
      });

      it('never picks an option by itself: Enter does nothing until one has the focus', async () => {
        const { fixture } = await shown();
        const picked = listen(fixture);
        expect(pressEnter().defaultPrevented).toBe(false);
        expect(picked).toEqual([]);
      });

      it('keeps the focus in the dialogue after picking, when the next line replaces the options', async () => {
        const { fixture, box, options } = await shown();
        const picked = listen(fixture);
        options[1].focus();
        options[1].click();
        fixture.componentRef.setInput('frame', TALK);
        fixture.detectChanges();

        expect(picked).toEqual(['bye']);
        expect(document.activeElement).toBe(box);
      });
    });

    it('ignores a held Enter, so a line is never skipped unread', () => {
      const { fixture, el } = render(TALK);
      const picked = listen(fixture);

      pressEnter(document, { repeat: true });
      fixture.detectChanges();
      expect(el.querySelector('.npc-dialogue-text')?.textContent?.trim()).toBe('');
      vi.advanceTimersByTime(2000);
      pressEnter(document, { repeat: true });
      expect(picked).toEqual([]);
    });
  });
});
