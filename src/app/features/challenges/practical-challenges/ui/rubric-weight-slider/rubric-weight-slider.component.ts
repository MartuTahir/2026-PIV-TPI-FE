import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

/** Increment of the weight, in points. */
export const RUBRIC_WEIGHT_STEP = 5;

/** Guide marks drawn on the bar. They do not snap: the value is free in steps of 5. */
const GUIDE_MARKS: readonly number[] = [0, 25, 50, 75, 100];

let nextSliderId = 0;

/**
 * Relative weight selector of one rubric dimension: a single rounded bar. The
 * weight (0 to 100, in steps of 5) is chosen by clicking or dragging on the
 * bar; arrow keys move one step, Home and End jump to the ends. The name of
 * the dimension, an optional projected extra (an action or a summary), its
 * one-line description and the live value sit above the bar.
 */
@Component({
  selector: 'app-rubric-weight-slider',
  template: `
    <div class="weight" [class.weight-disabled]="disabled()">
      <div class="weight-head">
        <span class="weight-label" [id]="labelId">{{ label() }}</span>
        <span class="weight-extra"><ng-content /></span>
        <span class="weight-value">{{ share() ?? value() }}%</span>
      </div>
      <p class="weight-description" [id]="descriptionId">{{ description() }}</p>
      <div
        class="track"
        role="slider"
        [attr.tabindex]="disabled() ? null : 0"
        [attr.aria-labelledby]="labelId"
        [attr.aria-describedby]="descriptionId"
        aria-valuemin="0"
        aria-valuemax="100"
        [attr.aria-valuenow]="value()"
        [attr.aria-valuetext]="valueText() || value() + '%'"
        [attr.aria-disabled]="disabled()"
        [attr.aria-readonly]="disabled() ? 'true' : null"
        [class.track-dragging]="dragging()"
        (pointerdown)="onPointerDown($event)"
        (pointermove)="onPointerMove($event)"
        (pointerup)="onPointerEnd($event)"
        (pointercancel)="onPointerEnd($event)"
        (keydown)="onKeydown($event)"
      >
        <div class="rail-area" #railArea>
          <span class="rail"></span>
          @for (mark of marks; track mark) {
            <span class="tick" aria-hidden="true" [style.left.%]="mark"></span>
          }
          <span class="fill" [style.width.%]="value()"></span>
          <span class="handle" aria-hidden="true" [style.left.%]="value()"></span>
        </div>
      </div>
    </div>
  `,
  styleUrl: './rubric-weight-slider.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RubricWeightSliderComponent {
  /** Name of the dimension, also the accessible name of the slider. */
  readonly label = input.required<string>();
  /** One-line explanation of what the dimension measures. */
  readonly description = input('');
  /** Current position, from 0 to 100. */
  readonly value = input.required<number>();
  /** Share of the final grade this weight ends up as, shown instead of the position when given. */
  readonly share = input<number | null>(null);
  /** Spoken value of the position, for when it differs from the number on screen. */
  readonly valueText = input('');
  /** Shows the selector as read-only. */
  readonly disabled = input(false);
  /** Emits the chosen position. */
  readonly valueChange = output<number>();

  readonly marks = GUIDE_MARKS;
  readonly labelId = `rubric-weight-label-${nextSliderId}`;
  readonly descriptionId = `rubric-weight-description-${nextSliderId++}`;
  readonly dragging = signal(false);

  private readonly railArea = viewChild.required<ElementRef<HTMLElement>>('railArea');

  onPointerDown(event: PointerEvent): void {
    if (this.disabled() || event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.dragging.set(true);
    this.chooseFromPointer(event.clientX);
  }

  onPointerMove(event: PointerEvent): void {
    if (this.dragging()) this.chooseFromPointer(event.clientX);
  }

  onPointerEnd(event: PointerEvent): void {
    const target = event.currentTarget as HTMLElement;
    if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId);
    this.dragging.set(false);
  }

  onKeydown(event: KeyboardEvent): void {
    if (this.disabled()) return;
    const current = this.value();
    let next: number | undefined;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      next = Math.min(100, (Math.floor(current / RUBRIC_WEIGHT_STEP) + 1) * RUBRIC_WEIGHT_STEP);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      next = Math.max(0, (Math.ceil(current / RUBRIC_WEIGHT_STEP) - 1) * RUBRIC_WEIGHT_STEP);
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = 100;
    }
    if (next === undefined) return;
    event.preventDefault();
    this.choose(next);
  }

  private chooseFromPointer(clientX: number): void {
    const rect = this.railArea().nativeElement.getBoundingClientRect();
    if (rect.width <= 0) return;
    const fraction = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
    this.choose(Math.round((fraction * 100) / RUBRIC_WEIGHT_STEP) * RUBRIC_WEIGHT_STEP);
  }

  private choose(position: number): void {
    if (position !== this.value()) this.valueChange.emit(position);
  }
}
