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

  /** Distance between the button and the pop: wider when the mascot stands in between. */
  protected readonly gap = computed(() =>
    this.pet() !== null && this.wide() ? MASCOT_GAP : DEFAULT_GAP,
  );

  protected readonly stepKeys = computed(() => this.topic().stepKeys);
  protected readonly total = computed(() => this.stepKeys().length);
  protected readonly stepKey = computed(() => this.stepKeys()[this.index()]);
  protected readonly isFirst = computed(() => this.index() === 0);
  protected readonly isLast = computed(() => this.index() === this.total() - 1);

  constructor() {
    // Opening the pop puts the mascot on stage. With no pet, nothing runs.
    effect(() => {
      const pet = this.pet();
      if (!this.open() || !this.root() || pet === null || !this.wide()) return;
      untracked(() => {
        this.mascotShown = true;
        void this.stage
          .show({ kind: pet, area: () => this.stageArea(), origin: () => this.buttonRect() })
          .then(() => this.stage.speak(this.readingTime()));
      });
    });

    inject(DestroyRef).onDestroy(() => this.takeMascotDown());
  }

  /** Forward; on the last step it closes ("Entendido"). */
  protected next(): void {
    if (this.isLast()) {
      this.open.set(false);
      return;
    }
    this.index.update(value => value + 1);
    this.react();
  }

  /** Back, never past the first step. */
  protected previous(): void {
    if (this.isFirst()) return;
    this.index.update(value => value - 1);
    this.react();
  }

  /** Always starts from the first step the next time it opens, and the mascot goes back. */
  protected onClosed(): void {
    this.index.set(0);
    this.takeMascotDown();
  }

  protected close(): void {
    this.open.set(false);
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

  /** The free column left of the pop, or `null` when it would fall outside the screen. */
  private stageArea(): StageArea | null {
    const rect = this.panelElement()?.getBoundingClientRect();
    if (!rect) return null;
    const left = rect.left - MASCOT_COLUMN;
    if (left < 0) return null;
    return { left, top: rect.top, width: MASCOT_COLUMN, height: rect.height };
  }

  private buttonRect(): DOMRect | null {
    const button = this.host.nativeElement.querySelector('button[aria-haspopup="dialog"]');
    return button ? button.getBoundingClientRect() : null;
  }
}
