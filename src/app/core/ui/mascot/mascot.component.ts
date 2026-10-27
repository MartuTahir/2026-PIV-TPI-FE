import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  booleanAttribute,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';

/**
 * Mood of the mascot: idle, covering its eyes, happy or startled by an error. `thinking` (waiting
 * for an LLM answer) and `offline` (AI turned off) are the two LLM moods.
 */
export type MascotMood = 'idle' | 'shy' | 'happy' | 'oops' | 'thinking' | 'offline';

/** Distance (px) at which the mascot looks fully towards the pointer. */
const FULL_LOOK_DISTANCE = 260;
/** Easing factor applied each animation frame while the gaze catches up. */
const EASING = 0.18;
/** Characters after which the gaze reaches the right edge of a text field. */
const FIELD_CHARS = 22;

/**
 * Decorative robot that peeks over a card (the auth stage, the shop purchase dialog). Its eyes
 * and head follow the pointer (or the caret of the field being typed in) unless the user
 * prefers reduced motion. Shared by several features, so it lives in `core/ui`.
 */
@Component({
  selector: 'app-mascot',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mascot.component.html',
  styleUrl: './mascot.component.css',
  host: { '(window:pointermove)': 'onPointerMove($event)' },
})
export class MascotComponent {
  readonly mood = input<MascotMood>('idle');
  /** Shows the arms gripping the card edge while the card spins. */
  readonly hanging = input(false);
  /**
   * Shown on its own in a layout, not peeking over a card that hides its lower edge: the resting
   * hands, which sit below the robot, stay hidden so they do not cover the content underneath.
   */
  readonly inline = input(false, { transform: booleanAttribute });

  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly head = viewChild.required<ElementRef<SVGGElement>>('head');
  private readonly look = viewChild.required<ElementRef<SVGGElement>>('look');
  private readonly pupils = viewChild.required<ElementRef<SVGGElement>>('pupils');
  private readonly body = viewChild.required<ElementRef<SVGRectElement>>('body');

  private readonly reducedMotion =
    typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

  private targetX = 0;
  private targetY = 0;
  private currentX = 0;
  private currentY = 0;
  private frame = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
    effect(() => {
      const mood = this.mood();
      if (mood === 'offline' || mood === 'thinking') {
        this.resetGaze();
      }
    });
  }

  onPointerMove(event: PointerEvent): void {
    this.aimAt(event.clientX, event.clientY);
  }

  /** Looks at the point of `field` where the typed text currently ends. */
  lookAtField(field: HTMLInputElement): void {
    const rect = field.getBoundingClientRect();
    const ratio = Math.min(1, field.value.length / FIELD_CHARS);
    this.aimAt(rect.left + 24 + (rect.width - 48) * ratio, rect.top + rect.height / 2);
  }

  private referenceRect(): DOMRect {
    const bodyRect = this.body().nativeElement.getBoundingClientRect();
    if (bodyRect.width > 0 && bodyRect.height > 0) {
      return bodyRect;
    }
    return this.hostRef.nativeElement.getBoundingClientRect();
  }

  private resetGaze(): void {
    if (this.frame) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
    this.targetX = 0;
    this.targetY = 0;
    this.currentX = 0;
    this.currentY = 0;
    this.pupils().nativeElement.style.transform = '';
    this.look().nativeElement.style.transform = '';
    this.head().nativeElement.style.transform = '';
  }

  private aimAt(x: number, y: number): void {
    // Switched off (`offline`) or looking up in `thinking`: it stops following the pointer.
    if (
      this.reducedMotion?.matches ||
      this.mood() === 'offline' ||
      this.mood() === 'thinking' ||
      !Number.isFinite(x) ||
      !Number.isFinite(y)
    ) {
      return;
    }
    const rect = this.referenceRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dx = x - (rect.left + rect.width / 2);
    const dy = y - (rect.top + rect.height / 2);
    const distance = Math.hypot(dx, dy);
    if (distance === 0) {
      this.targetX = 0;
      this.targetY = 0;
    } else {
      const strength = Math.min(1, distance / FULL_LOOK_DISTANCE);
      this.targetX = (dx / distance) * strength;
      this.targetY = (dy / distance) * strength;
    }
    if (!this.frame) this.frame = requestAnimationFrame(() => this.tick());
  }

  private tick(): void {
    this.currentX += (this.targetX - this.currentX) * EASING;
    this.currentY += (this.targetY - this.currentY) * EASING;
    const settled =
      Math.abs(this.targetX - this.currentX) + Math.abs(this.targetY - this.currentY) <= 0.002;
    if (settled) {
      this.currentX = this.targetX;
      this.currentY = this.targetY;
    }
    const x = this.currentX;
    const y = this.currentY;
    if (x === 0 && y === 0) {
      this.pupils().nativeElement.style.transform = '';
      this.look().nativeElement.style.transform = '';
      this.head().nativeElement.style.transform = '';
    } else {
      this.pupils().nativeElement.style.transform = `translate(${(x * 7).toFixed(2)}px, ${(y * 5.5).toFixed(2)}px)`;
      this.look().nativeElement.style.transform = `translate(${(x * 5).toFixed(2)}px, ${(y * 3).toFixed(2)}px)`;
      this.head().nativeElement.style.transform = `rotate(${(x * 5).toFixed(2)}deg)`;
    }
    this.frame = settled ? 0 : requestAnimationFrame(() => this.tick());
  }
}
