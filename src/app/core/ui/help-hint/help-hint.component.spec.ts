import { OverlayContainer } from '@angular/cdk/overlay';
import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { vi } from 'vitest';

import { GenericPopover } from '@2026-p4-fe/ui';

import { AuthService } from '../../auth/auth.service';
import { provideFakeI18n } from '../../i18n/i18n-testing';
import { HelpHintComponent } from './help-hint.component';
import { HelpSources, HelpStepKeys, HelpTopic } from './help-hint.models';

const DICTIONARY: Record<string, string> = {
  'core.helpHint.trigger': 'Ayuda: {{ topic }}',
  'core.helpHint.close': 'Cerrar la ayuda',
  'core.helpHint.previous': 'Anterior',
  'core.helpHint.next': 'Siguiente',
  'core.helpHint.done': 'Entendido',
  'core.helpHint.step': 'Paso {{ current }} de {{ total }}',
  'test.coins.title': 'Monedas',
  'test.coins.s1': 'Primer paso.',
  'test.coins.s2': 'Segundo paso.',
  'test.coins.s3': 'Tercer paso.',
  'test.xp.title': 'XP',
  'test.xp.s1': 'Un solo paso.',
};

const COINS: HelpTopic = {
  id: 'coins',
  titleKey: 'test.coins.title',
  stepKeys: ['test.coins.s1', 'test.coins.s2', 'test.coins.s3'],
  sources: ['tpi-accounting@0000000:docs/accounting-modelo.md'],
};

const XP: HelpTopic = {
  id: 'xp',
  titleKey: 'test.xp.title',
  stepKeys: ['test.xp.s1'],
  sources: ['defined by the owner of the topic, 2026-10-15'],
};

describe('HelpHintComponent', () => {
  let fixture: ComponentFixture<HelpHintComponent>;
  let user: WritableSignal<{ role: string } | null>;

  afterEach(() => vi.restoreAllMocks());

  function create(options: { role?: string | null; topic?: HelpTopic } = {}): void {
    const { role = 'student', topic = COINS } = options;
    user = signal(role === null ? null : { role });
    TestBed.configureTestingModule({
      providers: [
        provideFakeI18n(DICTIONARY),
        { provide: AuthService, useValue: { currentUser: user } },
      ],
    });
    fixture = TestBed.createComponent(HelpHintComponent);
    fixture.componentRef.setInput('topic', topic);
    fixture.detectChanges();
  }

  function trigger(): HTMLButtonElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[aria-haspopup="dialog"]',
    );
  }

  function panel(): HTMLElement | null {
    return document.querySelector<HTMLElement>('[role="dialog"]');
  }

  function stepText(): string {
    return panel()?.querySelector('.step')?.textContent?.trim() ?? '';
  }

  /** What a user (or a screen reader) gets from a button: its text, or its aria-label. */
  function labelOf(button: HTMLButtonElement): string {
    const text = button.textContent?.trim();
    return text ? text : (button.getAttribute('aria-label') ?? '');
  }

  function buttonLabels(): string[] {
    return Array.from(panel()?.querySelectorAll<HTMLButtonElement>('button') ?? []).map(labelOf);
  }

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function open(): Promise<void> {
    trigger()!.click();
    await settle();
  }

  async function press(key: string): Promise<void> {
    panel()!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    await settle();
  }

  async function clickButton(label: string): Promise<void> {
    const button = Array.from(panel()!.querySelectorAll<HTMLButtonElement>('button')).find(
      candidate => labelOf(candidate) === label,
    );
    button!.click();
    await settle();
  }

  it('shows an info button named after the concept, with the help closed', () => {
    create();

    expect(trigger()!.getAttribute('aria-label')).toBe('Ayuda: Monedas');
    expect(trigger()!.getAttribute('aria-expanded')).toBe('false');
    expect(panel()).toBeNull();
  });

  it('opens a dialog named after the concept with the first step', async () => {
    create();

    await open();

    expect(panel()!.getAttribute('aria-label')).toBe('Monedas');
    expect(stepText()).toBe('Primer paso.');
    expect(trigger()!.getAttribute('aria-expanded')).toBe('true');
  });

  it('announces the step to screen readers and shows no "Anterior" on the first one', async () => {
    create();

    await open();

    expect(panel()!.querySelector('.tpi-sr-only')?.textContent?.trim()).toBe('Paso 1 de 3');
    expect(panel()!.querySelector('.live')?.getAttribute('aria-live')).toBe('polite');
    expect(panel()!.querySelector('.live')?.getAttribute('aria-atomic')).toBe('true');
    expect(buttonLabels()).toEqual(['Cerrar la ayuda', 'Siguiente']);
  });

  it('announces the number of the step together with its text, number first', async () => {
    create();
    await open();
    const live = (): string =>
      (panel()!.querySelector('.live')?.textContent ?? '').replace(/\s+/g, ' ').trim();
    expect(live()).toBe('Paso 1 de 3 Primer paso.');

    await clickButton('Siguiente');

    expect(live()).toBe('Paso 2 de 3 Segundo paso.');
  });

  it('keeps the height of the longest step with an invisible copy of every step', async () => {
    create();
    await open();

    const copies = Array.from(panel()!.querySelectorAll('.sizer .step-size'));

    expect(copies.map(copy => copy.textContent?.trim())).toEqual([
      'Primer paso.',
      'Segundo paso.',
      'Tercer paso.',
    ]);
    expect(panel()!.querySelector('.sizer')?.getAttribute('aria-hidden')).toBe('true');
    // The copies are not the text of the step: that one is only in the live region.
    expect(stepText()).toBe('Primer paso.');
  });

  it('goes forward and back with the buttons', async () => {
    create();
    await open();

    await clickButton('Siguiente');
    expect(stepText()).toBe('Segundo paso.');
    expect(buttonLabels()).toContain('Anterior');

    await clickButton('Anterior');
    expect(stepText()).toBe('Primer paso.');
  });

  it('keeps the focus inside the pop when it goes back to the first step', async () => {
    create();
    await open();
    await clickButton('Siguiente');
    const previous = Array.from(panel()!.querySelectorAll<HTMLButtonElement>('button')).find(
      candidate => labelOf(candidate) === 'Anterior',
    )!;
    previous.focus();

    previous.click();
    await settle();

    const focused = document.activeElement as HTMLButtonElement;
    expect(panel()!.contains(focused)).toBe(true);
    expect(labelOf(focused)).toBe('Siguiente');
    // And the keyboard still works from there.
    focused.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await settle();
    expect(stepText()).toBe('Segundo paso.');
  });

  it('goes forward with Enter and the right arrow, and back with the left arrow', async () => {
    create();
    await open();

    await press('Enter');
    expect(stepText()).toBe('Segundo paso.');

    await press('ArrowRight');
    expect(stepText()).toBe('Tercer paso.');

    await press('ArrowLeft');
    expect(stepText()).toBe('Segundo paso.');
  });

  it('offers "Entendido" on the last step and closes with Enter', async () => {
    create();
    await open();
    await press('Enter');
    await press('Enter');

    expect(buttonLabels()).toContain('Entendido');

    await press('Enter');

    expect(panel()).toBeNull();
  });

  it('does not close with the right arrow on the last step', async () => {
    create();
    await open();
    await press('ArrowRight');
    await press('ArrowRight');

    await press('ArrowRight');

    expect(stepText()).toBe('Tercer paso.');
    expect(panel()).not.toBeNull();
  });

  it('closes with Escape and starts again from the first step', async () => {
    create();
    await open();
    await press('Enter');

    await press('Escape');
    expect(panel()).toBeNull();

    await open();
    expect(stepText()).toBe('Primer paso.');
  });

  it('does not close a help opened again while the old one was still fading out', async () => {
    const finishers: (() => void)[] = [];
    const animate = vi.fn(() => ({
      finished: new Promise<void>(resolve => finishers.push(resolve)),
    }));
    create();
    await open();
    Object.defineProperty(panel()!, 'animate', { value: animate, configurable: true });

    await press('Escape'); // starts the fade-out of the first opening
    trigger()!.click(); // the button closes it for good...
    await settle();
    await open(); // ...and the student opens it again
    finishers[0](); // the old fade-out ends late
    await settle();

    expect(animate).toHaveBeenCalledTimes(1);
    expect(panel()).not.toBeNull();
    expect(trigger()!.getAttribute('aria-expanded')).toBe('true');
  });

  describe('clicks and Escape that belong to another overlay', () => {
    let other: HTMLElement;

    beforeEach(() => {
      create();
      other = document.createElement('div');
      TestBed.inject(OverlayContainer).getContainerElement().appendChild(other);
    });

    afterEach(() => other.remove());

    it('keeps the help open on a click inside another overlay', async () => {
      await open();

      other.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      await settle();

      expect(panel()).not.toBeNull();
    });

    it('does not swallow the Escape of another overlay', async () => {
      await open();
      const reached = vi.fn();
      document.body.addEventListener('keydown', reached);

      other.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      document.body.removeEventListener('keydown', reached);

      // The overlay that owns that Escape still gets it: the help did not stop it.
      expect(reached).toHaveBeenCalledTimes(1);
    });

    it('still closes on a click on the page and on Escape from the page', async () => {
      await open();
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      await settle();
      expect(panel()).toBeNull();

      await open();
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await settle();
      expect(panel()).toBeNull();
    });
  });

  describe('listening to the document', () => {
    /** The events a spy was asked to listen to (or stop listening to) that matter here. */
    const kinds = (calls: readonly (readonly unknown[])[]): string[] =>
      calls.map(call => String(call[0])).filter(type => ['keydown', 'pointerdown'].includes(type));

    it('registers nothing while the help is closed', () => {
      const add = vi.spyOn(document, 'addEventListener');

      create();

      expect(kinds(add.mock.calls)).toEqual([]);
    });

    it('listens only while it is open and lets go when it closes', async () => {
      create();
      const add = vi.spyOn(document, 'addEventListener');
      const remove = vi.spyOn(document, 'removeEventListener');

      await open();
      expect(kinds(add.mock.calls).sort()).toEqual(['keydown', 'keydown', 'pointerdown']);

      await press('Escape');
      expect(kinds(remove.mock.calls).sort()).toEqual(['keydown', 'keydown', 'pointerdown']);
    });

    it('lets go when the help goes away while it is open (a change of role)', async () => {
      create({ role: 'student', topic: { ...COINS, audience: ['student'] } });
      await open();

      user.set({ role: 'teacher' });
      await settle();

      expect(trigger()).toBeNull();
      expect(panel()).toBeNull();
      // The Escape of the rest of the application is no longer swallowed.
      const reached = vi.fn();
      document.body.addEventListener('keydown', reached);
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      document.body.removeEventListener('keydown', reached);
      expect(reached).toHaveBeenCalledTimes(1);
    });
  });

  it('goes back to the first step when the topic changes with the help open', async () => {
    create();
    await open();
    await press('Enter');
    await press('Enter');
    expect(stepText()).toBe('Tercer paso.');

    fixture.componentRef.setInput('topic', XP);
    await settle();

    expect(stepText()).toBe('Un solo paso.');
    expect(panel()!.querySelector('.tpi-sr-only')?.textContent?.trim()).toBe('Paso 1 de 1');
  });

  it('opens towards the side it is asked for', () => {
    create();
    const popover = (): GenericPopover =>
      fixture.debugElement.query(By.directive(GenericPopover)).componentInstance as GenericPopover;
    expect(popover().placement()).toBe('right');

    fixture.componentRef.setInput('placement', 'left');
    fixture.detectChanges();

    expect(popover().placement()).toBe('left');
  });

  it('closes with the close button', async () => {
    create();
    await open();

    await clickButton('Cerrar la ayuda');

    expect(panel()).toBeNull();
  });

  it('works with a single step: no previous button and "Entendido" from the start', async () => {
    create({ topic: XP });

    await open();

    expect(stepText()).toBe('Un solo paso.');
    expect(panel()!.querySelectorAll('.dot').length).toBe(1);
    expect(buttonLabels()).toEqual(['Cerrar la ayuda', 'Entendido']);
  });

  it('renders nothing when the role is not in the audience', () => {
    create({ role: 'student', topic: { ...COINS, audience: ['teacher', 'admin'] } });

    expect(trigger()).toBeNull();
  });

  it('renders for a role that is in the audience', () => {
    create({ role: 'teacher', topic: { ...COINS, audience: ['teacher'] } });

    expect(trigger()).not.toBeNull();
  });

  it('shows the same help to every role when there is no audience', () => {
    create({ role: 'admin' });

    expect(trigger()).not.toBeNull();
  });

  it('only allows one to three steps and requires a source (compile-time rules)', () => {
    const topicWith = (stepKeys: HelpStepKeys, sources: HelpSources): HelpTopic => ({
      id: 'a',
      titleKey: 'k',
      stepKeys,
      sources,
    });

    // @ts-expect-error four steps are no longer a brief help
    const tooLong = topicWith(['1', '2', '3', '4'], ['s']);
    // @ts-expect-error a help without a source must not compile
    const noSource = topicWith(['1'], []);
    const valid = topicWith(['1', '2', '3'], ['s']);

    expect([tooLong.id, noSource.id, valid.id]).toEqual(['a', 'a', 'a']);
  });
});
