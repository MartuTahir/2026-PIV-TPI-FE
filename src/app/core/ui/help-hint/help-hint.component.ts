import { DOCUMENT } from '@angular/common';
import { OverlayContainer } from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericIcon,
  GenericPopover,
  GenericStatusIcon,
  GenericTitle,
  PopoverPlacement,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../auth/auth.service';
import { I18nPort, TPipe } from '../../i18n';
import { HELP_MASCOT_SOURCE, HelpAudience, HelpTopic } from './help-hint.models';
import { HelpMascotStage } from './mascot/help-mascot-stage.service';
import { petSpec } from './mascot/help-mascot.catalog';
import type { StageArea } from './mascot/help-mascot.renderer';

/** Width in px of the free column beside the pop where the mascot stands. */
const MASCOT_COLUMN = 112;
/** The pop sits this far from the button when there is a mascot, so the mascot fits between. */
const MASCOT_GAP = MASCOT_COLUMN + 8;
const DEFAULT_GAP = 8;
/** Below this screen width there is no room beside the pop: the help shows without mascot. */
const MIN_WIDTH_FOR_MASCOT = 560;

/**
 * Info button next to a concept that opens a short help, step by step.
 *
 * Built only from the library: `GenericPopover` (placement, focus, `Esc`, outside click),
 * `GenericStatusIcon` (the "i"), `GenericButton` and `GenericTitle`. The topic comes from the
 * feature (`help-topics.ts`) and every text goes through the translation dictionaries.
 *
 * Keyboard: `Enter` or `→` goes forward, `←` goes back, `Esc` closes and the focus returns to
 * the button.
 *
 * The mascot is dormant by design. It exists only for students and only when
 * `HELP_MASCOT_SOURCE` provides a pet that has a model: until then nothing is created, no
 * canvas, no WebGL and no `three.js` download, and the pop looks exactly like the one of any
 * other role. Turning it on is providing that source (see `help-hint.models.ts`).
 */
@Component({
  selector: 'app-help-hint',
  standalone: true,
  imports: [GenericButton, GenericIcon, GenericPopover, GenericStatusIcon, GenericTitle, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './help-hint.component.html',
  styleUrl: './help-hint.component.css',
  host: {
    '(document:keydown)': 'onDocumentKeydown($event)',
    '(window:resize)': 'onResize()',
  },
})
export class HelpHintComponent {
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nPort);
  private readonly mascotSource = inject(HELP_MASCOT_SOURCE);
  private readonly stage = inject(HelpMascotStage);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly document = inject(DOCUMENT);
  private readonly overlays = inject(OverlayContainer);
  private readonly root = viewChild<ElementRef<HTMLElement>>('root');

  /** What to explain. */
  readonly topic = input.required<HelpTopic>();

  /** Side of the button where the pop opens (it flips by itself when there is no room). */
  readonly placement = input<PopoverPlacement>('right');

  protected readonly open = signal(false);
  protected readonly index = signal(0);
  private readonly wide = signal(this.hasRoomForMascot());
  /** True while this hint put its mascot on stage and has not taken it down yet. */
  private mascotShown = false;
  /** The pop is fading out and the mascot flying back: it closes when that finishes. */
  private closing = false;
  /** Counts the closings: a fade-out that ends late must not close a help opened again meanwhile. */
  private closeRun = 0;

  private readonly role = computed<string | null>(() => this.auth.currentUser()?.role ?? null);

  /** The audience filter: without `audience` everyone sees the help. */
  protected readonly visible = computed(() => {
    const audience = this.topic().audience;
    if (!audience) return true;
    const role = this.role();
    return role !== null && audience.includes(role as HelpAudience);
  });

  /**
   * The pet that explains the help: only for students, only when the source has one and only
   * when that pet has a model. Anything else is "no mascot", never an error.
   */
  private readonly pet = computed<string | null>(() => {
    if (this.role() !== 'student') return null;
    const mascot = this.mascotSource.mascot();
    return mascot && petSpec(mascot.kind) ? mascot.kind : null;
  });

  /**
   * Distance between the button and the pop: wider when the mascot stands in between. The
   * library uses the same distance when it flips the pop to the other side of the button.
   */
  protected readonly gap = computed(() =>
    this.pet() !== null && this.wide() ? MASCOT_GAP : DEFAULT_GAP,
  );

  protected readonly stepKeys = computed(() => this.topic().stepKeys);
  protected readonly total = computed(() => this.stepKeys().length);
  protected readonly stepKey = computed(() => this.stepKeys()[this.index()]);
  protected readonly isFirst = computed(() => this.index() === 0);
  protected readonly isLast = computed(() => this.index() === this.total() - 1);

  constructor() {
    // The mascot stands beside the open pop while there is a pet and room for it. It goes back
    // when the help closes or the window gets too narrow, and it never enters twice in a row.
    // With no pet, nothing runs.
    effect(() => {
      const pet = this.pet();
      const wanted = this.open() && !!this.root() && pet !== null && this.wide();
      untracked(() => {
        if (!wanted || pet === null) {
          this.takeMascotDown();
          return;
        }
        if (this.mascotShown || this.closing) return;
        this.mascotShown = true;
        void this.stage
          .show({ kind: pet, area: () => this.stageArea(), origin: () => this.buttonRect() })
          .then(() => this.stage.speak(this.readingTime()));
      });
    });

    // The library closes the pop at once (Esc, click outside). To fade it out while the mascot
    // flies back, those two are taken here, before the library sees them.
    effect(onCleanup => {
      if (!this.open()) return;
      const onKey = (event: KeyboardEvent): void => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
        // The Escape of another overlay (a select, a modal) belongs to that overlay.
        if (this.fromAnotherOverlay(event.target)) return;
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
      this.document.addEventListener('keydown', onKey, true);
      this.document.addEventListener('pointerdown', onPointer, true);
      onCleanup(() => {
        this.document.removeEventListener('keydown', onKey, true);
        this.document.removeEventListener('pointerdown', onPointer, true);
      });
    });

    inject(DestroyRef).onDestroy(() => this.takeMascotDown());
  }

  /** Forward; on the last step it closes ("Entendido"). */
  protected next(): void {
    if (this.isLast()) {
      this.requestClose();
      return;
    }
    this.index.update(value => value + 1);
    this.react();
  }

  /** Back, never past the first step. */
  protected previous(): void {
    if (this.isFirst()) return;
    // "Anterior" is not drawn on the first step. Hand the focus to "Siguiente" before it goes:
    // otherwise the focus falls to <body> and the keyboard stops working in the pop.
    if (this.index() === 1) this.focusPrimary();
    this.index.update(value => value - 1);
    this.react();
  }

  /** Puts the focus on the main button of the pop (the last one of the navigation row). */
  private focusPrimary(): void {
    const buttons = this.panelElement()?.querySelectorAll<HTMLButtonElement>('.nav button');
    buttons?.[buttons.length - 1]?.focus();
  }

  /** Always starts from the first step the next time it opens, and the mascot goes back. */
  protected onClosed(): void {
    this.closeRun++;
    this.closing = false;
    this.index.set(0);
    this.takeMascotDown();
  }

  protected close(): void {
    this.requestClose();
  }

  /**
   * Closes the way the mock does: the pop fades out while the mascot flies back to the button.
   * Without motion (or without a panel to animate) it closes at once.
   */
  private requestClose(): void {
    if (!this.open() || this.closing) return;
    const panel = this.panelElement();
    if (!panel || typeof panel.animate !== 'function' || this.prefersReducedMotion()) {
      this.open.set(false);
      return;
    }
    this.closing = true;
    this.takeMascotDown();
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
          { opacity: 0, transform: 'translateX(-6px) scale(0.97)' },
        ],
        { duration: 200, easing: 'ease-in', fill: 'forwards' },
      )
      .finished.then(finish, finish);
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

  protected onResize(): void {
    this.wide.set(this.hasRoomForMascot());
  }

  /**
   * The panel lives in the overlay (outside this component's DOM), so the keys are read from the
   * document and only count when the event comes from inside this hint's own panel.
   */
  protected onDocumentKeydown(event: KeyboardEvent): void {
    if (!this.open() || event.defaultPrevented || event.isComposing) return;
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

  /** The mascot reacts to a step change: a hop, or a cheer on the last one, and talks. */
  private react(): void {
    if (!this.mascotShown) return;
    if (this.isLast()) this.stage.cheer();
    else this.stage.hop();
    this.stage.speak(this.readingTime());
  }

  private takeMascotDown(): void {
    if (!this.mascotShown) return;
    this.mascotShown = false;
    void this.stage.hide();
  }

  /** Seconds the mascot "talks": about as long as it takes to read the current step. */
  private readingTime(): number {
    const text = this.i18n.t(this.stepKey());
    return Math.min(2.4, Math.max(0.8, text.length * 0.028));
  }

  private hasRoomForMascot(): boolean {
    return typeof window === 'undefined' || window.innerWidth >= MIN_WIDTH_FOR_MASCOT;
  }

  private panelElement(): HTMLElement | null {
    return this.root()?.nativeElement.closest<HTMLElement>('[role="dialog"]') ?? null;
  }

  /**
   * The free column between the button and the pop, on whichever side the pop opened (right, or
   * left when it does not fit). `null` when the pop opened above or below, or when the column
   * would fall outside the screen: then there is no mascot, and nothing is drawn across the pop.
   */
  private stageArea(): StageArea | null {
    const pop = this.panelElement()?.getBoundingClientRect();
    const button = this.buttonRect();
    if (!pop || !button) return null;
    let left: number;
    if (pop.left >= button.right) left = pop.left - MASCOT_COLUMN;
    else if (pop.right <= button.left) left = pop.right;
    else return null;
    const screen = this.document.defaultView?.innerWidth ?? Number.POSITIVE_INFINITY;
    if (left < 0 || left + MASCOT_COLUMN > screen) return null;
    return { left, top: pop.top, width: MASCOT_COLUMN, height: pop.height };
  }

  private buttonRect(): DOMRect | null {
    const button = this.host.nativeElement.querySelector('button[aria-haspopup="dialog"]');
    return button ? button.getBoundingClientRect() : null;
  }
}
