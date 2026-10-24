import { OverlayContainer } from '@angular/cdk/overlay';
import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericPopover,
  GenericStatusIcon,
  GenericTitle,
  PopoverPlacement,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../i18n';
import type { I18nParams } from '../../i18n';
import { HelpTopic } from './help-hint.models';

/**
 * Info button next to a concept that opens a short help, step by step.
 *
 * Built only from the library: `GenericPopover` (placement, focus, `Esc`, outside click),
 * `GenericStatusIcon` (the "i"), `GenericButton` and `GenericTitle`. The topic comes from the
 * feature (`help-topics.ts`) and every text goes through the translation dictionaries.
 *
 * Keyboard: `Enter` or `→` goes forward, `←` goes back, `Esc` closes and the focus returns to
 * the button. The document is listened to only while the help is open.
 */
@Component({
  selector: 'app-help-hint',
  standalone: true,
  imports: [GenericButton, GenericPopover, GenericStatusIcon, GenericTitle, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './help-hint.component.html',
  styleUrl: './help-hint.component.css',
})
export class HelpHintComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly document = inject(DOCUMENT);
  private readonly overlays = inject(OverlayContainer);
  private readonly root = viewChild<ElementRef<HTMLElement>>('root');

  private readonly i18n = inject(I18nPort);

  /** What to explain, as translation keys. Leave it unset to pass `title` and `steps` instead. */
  readonly topic = input<HelpTopic | null>(null);

  /** Values for the placeholders of the topic's title and steps, e.g. `{ max: 3 }`. */
  readonly params = input<I18nParams>({});

  /** Already translated title, used when there is no `topic` (e.g. a field help built in code). */
  readonly title = input('');

  /** Already translated steps, used when there is no `topic`. */
  readonly steps = input<readonly string[]>([]);

  /** Size of the "i" in px; 16 by default. Its touch target stays at least 24 x 24 px. */
  readonly iconSize = input(16);

  /** Accessible name of the button; by default "Ayuda: <title>". */
  readonly buttonLabel = input('');

  /**
   * Side of the button where the pop opens (it flips by itself when there is no room). A screen
   * that places the button at the right edge can ask for `left`.
   */
  readonly placement = input<PopoverPlacement>('right');

  protected readonly open = signal(false);
  /** Current step. It goes back to the first one when the topic changes. */
  protected readonly index = linkedSignal<readonly string[], number>({
    source: () => this.stepTexts(),
    computation: () => 0,
  });
  /** The pop is fading out: it closes when that finishes. */
  private closing = false;
  /** Counts the closings: a fade-out that ends late must not close a help opened again meanwhile. */
  private closeRun = 0;

  /** Title of the pop, from the topic key or the given text. */
  protected readonly titleText = computed(() => {
    this.i18n.lang();
    const topic = this.topic();
    return topic ? this.i18n.t(topic.titleKey, this.params()) : this.title();
  });
  /** Text of every step, from the topic keys or the given texts. */
  protected readonly stepTexts = computed<readonly string[]>(() => {
    this.i18n.lang();
    const topic = this.topic();
    return topic ? topic.stepKeys.map(key => this.i18n.t(key, this.params())) : this.steps();
  });
  protected readonly triggerText = computed(() => {
    this.i18n.lang();
    return this.buttonLabel() || this.i18n.t('core.helpHint.trigger', { topic: this.titleText() });
  });
  protected readonly total = computed(() => this.stepTexts().length);
  protected readonly stepText = computed(() => this.stepTexts()[this.index()]);
  protected readonly isFirst = computed(() => this.index() === 0);
  protected readonly isLast = computed(() => this.index() === this.total() - 1);

  constructor() {
    // The document is listened to only while the help is open: the keys of the steps, and the
    // Escape and the click outside, which the library would close at once (see `requestClose`).
    // The click outside is a `click`, like the CDK: scrolling or dragging on a phone does not close it.
    effect(onCleanup => {
      if (!this.open()) return;
      const onEscape = (event: KeyboardEvent): void => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
        // Only the Escape of the help, of its button or of a page with nothing focused is ours: the
        // one of another overlay, a native <dialog>, a drawer or a shortcut belongs to them.
        if (!this.isOwnEscape(event.target)) return;
        event.stopImmediatePropagation();
        event.preventDefault();
        this.requestClose();
      };
      const onPointer = (event: Event): void => {
        const target = event.target as Node | null;
        const panel = this.panelElement();
        if (!target || !panel) return;
        if (panel.contains(target) || this.host.nativeElement.contains(target)) return;
        // Like the library: a click inside another overlay (a toast, a select) does not close it.
        if (this.fromAnotherOverlay(target)) return;
        this.requestClose();
      };
      const onSteps = (event: KeyboardEvent): void => this.onStepsKeydown(event);
      this.document.addEventListener('keydown', onEscape, true);
      this.document.addEventListener('click', onPointer, true);
      this.document.addEventListener('keydown', onSteps);
      onCleanup(() => {
        this.document.removeEventListener('keydown', onEscape, true);
        this.document.removeEventListener('click', onPointer, true);
        this.document.removeEventListener('keydown', onSteps);
      });
    });
  }

  /** Forward; on the last step it closes ("Entendido"). */
  protected next(): void {
    if (this.closing) return;
    if (this.isLast()) {
      this.requestClose();
      return;
    }
    this.index.update(value => value + 1);
  }

  /** Back, never past the first step. */
  protected previous(): void {
    if (this.closing || this.isFirst()) return;
    // "Anterior" is not drawn on the first step. If it has the focus, hand it to "Siguiente" before
    // it goes: otherwise the focus falls to <body> and the keyboard stops working in the pop.
    if (this.index() === 1) this.focusPrimaryIfPreviousHasIt();
    this.index.update(value => value - 1);
  }

  /** Moves the focus to the main button of the pop, only if "Anterior" (about to go) has it. */
  private focusPrimaryIfPreviousHasIt(): void {
    const buttons = this.panelElement()?.querySelectorAll<HTMLButtonElement>('.nav button');
    if (!buttons || buttons.length < 2) return;
    if (this.document.activeElement === buttons[0]) buttons[buttons.length - 1].focus();
  }

  /** Always starts from the first step the next time it opens. */
  protected onClosed(): void {
    this.closeRun++;
    this.closing = false;
    this.index.set(0);
  }

  /**
   * Closes the way the approved mock does: the pop fades out for 200 ms. Without motion (or
   * without a panel to animate) it closes at once.
   *
   * While the help is open, its Escape listener runs in the capture phase of the document and
   * stops the event (`stopImmediatePropagation`), so no other Escape listener of the page hears it.
   * It only does so when the Escape comes from the help, from its button or from a page with nothing
   * focused (see `isOwnEscape`): the Escape of another overlay, a native <dialog>, a drawer or a
   * shortcut on a focused element is never taken. It lets go as soon as the help closes.
   *
   * TODO(ui-kit#140): replace this by the exit animation of `GenericPopover` when it has one.
   * Until then only Escape, the click outside, "Cerrar" and "Entendido" fade out; the other ways
   * of closing (Tab out, the "i" button, scroll) are closed at once by the library.
   */
  protected requestClose(): void {
    if (!this.open() || this.closing) return;
    const panel = this.panelElement();
    if (!panel || typeof panel.animate !== 'function' || this.prefersReducedMotion()) {
      this.open.set(false);
      return;
    }
    this.closing = true;
    const run = ++this.closeRun;
    const finish = (): void => {
      if (run !== this.closeRun) return;
      this.closing = false;
      this.open.set(false);
    };
    panel
      .animate(
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'scale(0.97)' },
        ],
        { duration: 200, easing: 'ease-in', fill: 'forwards' },
      )
      .finished.then(finish, finish);
  }

  /** True when an Escape is for this help: from its panel, its button, or a page with nothing focused. */
  private isOwnEscape(target: EventTarget | null): boolean {
    if (!(target instanceof Node)) return true;
    const { body, documentElement } = this.document;
    if (target === body || target === documentElement) return true;
    return !!this.panelElement()?.contains(target) || this.host.nativeElement.contains(target);
  }

  /** True when the event comes from an overlay that is not this help (not ours to close). */
  private fromAnotherOverlay(target: EventTarget | null): boolean {
    if (!(target instanceof Node)) return false;
    const panel = this.panelElement();
    return this.overlays.getContainerElement().contains(target) && !panel?.contains(target);
  }

  private prefersReducedMotion(): boolean {
    const view = this.document.defaultView;
    return !!view?.matchMedia && view.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /**
   * The panel lives in the overlay (outside this component's DOM), so the keys are read from the
   * document and only count when the event comes from inside this hint's own panel.
   */
  private onStepsKeydown(event: KeyboardEvent): void {
    if (!this.open() || this.closing || event.defaultPrevented || event.isComposing) return;
    const panel = this.panelElement();
    const target = event.target as HTMLElement | null;
    if (!panel || !target || !panel.contains(target)) return;

    // A focused control (a button, a link) handles Enter by itself: do not do it twice.
    const onControl = target.closest('button, a, input, select, textarea') !== null;
    if (event.key === 'Enter' && !onControl) {
      event.preventDefault();
      this.next();
    } else if (event.key === 'ArrowRight' && !this.isLast()) {
      event.preventDefault();
      this.next();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.previous();
    }
  }

  private panelElement(): HTMLElement | null {
    return this.root()?.nativeElement.closest<HTMLElement>('[role="dialog"]') ?? null;
  }
}
