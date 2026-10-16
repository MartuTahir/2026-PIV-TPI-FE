import { OverlayContainer } from '@angular/cdk/overlay';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { vi } from 'vitest';

import { GenericPopover } from '@2026-p4-fe/ui';

import { AuthService } from '../../auth/auth.service';
import { provideFakeI18n } from '../../i18n/i18n-testing';
import { HelpHintComponent } from './help-hint.component';
import { HelpMascotStage } from './mascot/help-mascot-stage.service';
import {
  HELP_MASCOT_SOURCE,
  HelpMascot,
  HelpSources,
  HelpStepKeys,
  HelpTopic,
} from './help-hint.models';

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
  sources: ['definido por el dueño del tema, 2026-10-15'],
};

describe('HelpHintComponent', () => {
  let fixture: ComponentFixture<HelpHintComponent>;
  const stage = {
    show: vi.fn<HelpMascotStage['show']>(() => Promise.resolve()),
    hide: vi.fn<HelpMascotStage['hide']>(() => Promise.resolve()),
    hop: vi.fn<HelpMascotStage['hop']>(),
    cheer: vi.fn<HelpMascotStage['cheer']>(),
    speak: vi.fn<HelpMascotStage['speak']>(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  function create(
    options: { role?: string | null; topic?: HelpTopic; mascot?: HelpMascot } = {},
  ): void {
    const { role = 'student', topic = COINS, mascot = null } = options;
    TestBed.configureTestingModule({
      providers: [
        provideFakeI18n(DICTIONARY),
        {
          provide: AuthService,
          useValue: { currentUser: signal(role === null ? null : { role }) },
        },
        { provide: HELP_MASCOT_SOURCE, useValue: { mascot: signal(mascot) } },
        { provide: HelpMascotStage, useValue: stage },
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
    expect(panel()!.querySelector('.step')?.getAttribute('aria-live')).toBe('polite');
    expect(buttonLabels()).toEqual(['Cerrar la ayuda', 'Siguiente']);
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

  describe('mascot (dormant until a source provides one)', () => {
    function gapOfPopover(): number {
      const popover = fixture.debugElement.query(By.directive(GenericPopover));
      return (popover.componentInstance as GenericPopover).gap();
    }

    it('puts the pet of a student on stage when the help opens', async () => {
      create({ role: 'student', mascot: { kind: 'fox' } });

      await open();

      expect(stage.show).toHaveBeenCalledTimes(1);
      expect(stage.show.mock.calls[0][0].kind).toBe('fox');
    });

    it('leaves room for it between the button and the pop', () => {
      create({ role: 'student', mascot: { kind: 'fox' } });

      expect(gapOfPopover()).toBe(120);
    });

    it('takes it down when the help closes', async () => {
      create({ role: 'student', mascot: { kind: 'fox' } });
      await open();

      await press('Escape');

      expect(stage.hide).toHaveBeenCalledTimes(1);
    });

    it('hops when the step changes and cheers on the last one', async () => {
      create({ role: 'student', mascot: { kind: 'fox' } });
      await open();

      await press('Enter');
      expect(stage.hop).toHaveBeenCalledTimes(1);
      expect(stage.cheer).not.toHaveBeenCalled();

      await press('Enter');
      expect(stage.cheer).toHaveBeenCalledTimes(1);
    });

    it('talks for about as long as the step takes to read', async () => {
      create({ role: 'student', mascot: { kind: 'fox' } });
      await open();
      await press('Enter');

      const calls = stage.speak.mock.calls;
      const seconds = calls[calls.length - 1][0];

      expect(seconds).toBeGreaterThanOrEqual(0.8);
      expect(seconds).toBeLessThanOrEqual(2.4);
    });

    describe('where it stands', () => {
      const rect = (left: number, width: number): DOMRect =>
        ({ left, right: left + width, top: 200, width, height: 180, bottom: 380 }) as DOMRect;

      async function areaWith(button: DOMRect, pop: DOMRect): Promise<unknown> {
        create({ role: 'student', mascot: { kind: 'fox' } });
        await open();
        vi.spyOn(trigger()!, 'getBoundingClientRect').mockReturnValue(button);
        vi.spyOn(panel()!, 'getBoundingClientRect').mockReturnValue(pop);
        return stage.show.mock.calls[0][0].area();
      }

      it('stands between the button and the pop when the pop opens to the right', async () => {
        expect(await areaWith(rect(100, 24), rect(244, 360))).toEqual({
          left: 132,
          top: 200,
          width: 112,
          height: 180,
        });
      });

      it('stands between them too when the pop flips to the left of the button', async () => {
        expect(await areaWith(rect(700, 24), rect(220, 360))).toEqual({
          left: 580,
          top: 200,
          width: 112,
          height: 180,
        });
      });

      it('has no place when the pop opens above or below the button', async () => {
        expect(await areaWith(rect(300, 24), rect(200, 360))).toBeNull();
      });

      it('has no place when the column would fall outside the screen', async () => {
        expect(await areaWith(rect(0, 24), rect(100, 360))).toBeNull();
      });
    });

    it('takes it down when the window gets too narrow and brings it back once when wide', async () => {
      const original = window.innerWidth;
      const resizeTo = async (width: number): Promise<void> => {
        Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
        window.dispatchEvent(new Event('resize'));
        await settle();
      };
      create({ role: 'student', mascot: { kind: 'fox' } });
      try {
        await open();
        expect(stage.show).toHaveBeenCalledTimes(1);

        await resizeTo(400);
        expect(stage.hide).toHaveBeenCalledTimes(1);

        await resizeTo(1024);
        expect(stage.show).toHaveBeenCalledTimes(2);
        await resizeTo(1100);
        expect(stage.show).toHaveBeenCalledTimes(2);
      } finally {
        Object.defineProperty(window, 'innerWidth', { value: original, configurable: true });
      }
    });

    it('never shows it to a role that is not a student', async () => {
      create({ role: 'teacher', mascot: { kind: 'fox' } });

      await open();

      expect(stage.show).not.toHaveBeenCalled();
      expect(gapOfPopover()).toBe(8);
    });

    it('shows no mascot for a pet that has no model (the pop works the same)', async () => {
      create({ role: 'student', mascot: { kind: 'owl' } });

      await open();

      expect(stage.show).not.toHaveBeenCalled();
      expect(gapOfPopover()).toBe(8);
      expect(stepText()).toBe('Primer paso.');
    });

    it('does not touch the stage at all while there is no mascot source', async () => {
      create({ role: 'student' });

      await open();
      await press('Enter');
      await press('Escape');

      expect(stage.show).not.toHaveBeenCalled();
      expect(stage.hop).not.toHaveBeenCalled();
      expect(stage.hide).not.toHaveBeenCalled();
    });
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
