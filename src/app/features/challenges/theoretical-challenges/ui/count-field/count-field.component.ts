import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewEncapsulation,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

import { GenericIcon, GenericIconButton, GenericInput } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

import { parseNumberField } from '../../data-access/question-generator.rules';

/** Digits a count may have: no count of a request goes past two. */
const MAX_DIGITS = 2;

let nextId = 0;

/**
 * One count of a request (HU120, HU92): its name and a hint at the left and, at the right, a
 * stepper, an optional note (its share of the request) and an optional ✕ to drop it. The count
 * never goes past `max`, typed or stepped, so a request cannot exceed its limit.
 * Presentational: a cleared field emits NaN.
 */
@Component({
  selector: 'app-count-field',
  imports: [GenericIcon, GenericIconButton, GenericInput, TPipe],
  template: `
    <div class="row" [class.compact]="compact()" [class.bare]="labelHidden()">
      <div class="text">
        <span class="name" aria-hidden="true">{{ label() }}</span>
        @if (hint()) {
          <span class="hint" [id]="hintId">{{ hint() }}</span>
        }
        <ng-content select="[countDetail]" />
      </div>
      <!-- ui-review: a number with its - and +; generic-stepper is for the steps of a flow. -->
      <div class="stepper">
        <button
          genericIconButton
          type="button"
          [attr.aria-label]="'theoretical.generator.form.decrease' | t: { label: label() }"
          [disabled]="disabled() || !(value() > min())"
          (click)="step(-1)"
        >
          <generic-icon name="minus" [size]="16" />
        </button>
        <generic-input
          class="field"
          inputmode="numeric"
          labelHidden
          [label]="label()"
          [ariaDescribedBy]="hint() ? hintId : ''"
          [disabled]="disabled()"
          [value]="text()"
          (valueChange)="change($event)"
        />
        <button
          genericIconButton
          type="button"
          [attr.aria-label]="'theoretical.generator.form.increase' | t: { label: label() }"
          [disabled]="disabled() || value() >= max()"
          (click)="step(1)"
        >
          <generic-icon name="plus" [size]="16" />
        </button>
      </div>
      <ng-content select="[countControl]" />
      @if (note()) {
        <span class="note">{{ note() }}</span>
      }
      @if (removeLabel()) {
        <button
          genericIconButton
          type="button"
          [attr.aria-label]="removeLabel()"
          [disabled]="disabled()"
          (click)="removed.emit()"
        >
          <generic-icon name="close" [size]="16" />
        </button>
      }
    </div>
  `,
  styleUrl: './count-field.component.css',
  // The stepper is one piece with the field of the kit: its sheet is global, prefixed by this tag.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CountFieldComponent {
  protected readonly hintId = `count-field-hint-${nextId++}`;

  readonly label = input.required<string>();
  /** Keeps the name beside its stepper, for several counters on one line. */
  readonly compact = input(false, { transform: booleanAttribute });
  /** The name goes in a shared column header; it comes back where the columns stack. */
  readonly labelHidden = input(false, { transform: booleanAttribute });
  /** A short line under the row, about what is counted. */
  readonly hint = input('');
  /** Text beside the field, like the share of the request ("50 %"). */
  readonly note = input('');
  /** The count; NaN while the field is cleared. */
  readonly value = input.required<number>();
  /** The most this count can be: what it has plus what the request still has room for. */
  readonly max = input.required<number>();
  /** The least the stepper goes down to. */
  readonly min = input(0);
  /** Accessible name of ✕; without it the row cannot be dropped. */
  readonly removeLabel = input('');
  readonly disabled = input(false);

  readonly valueChange = output<number>();
  readonly removed = output<void>();

  protected readonly text = computed(() =>
    Number.isNaN(this.value()) ? '' : String(this.value()),
  );

  private readonly field = viewChild.required(GenericInput);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /**
   * Keeps the count to two digits (a request has at most 30 questions) and within the room left.
   * The typed text is cut here, and the native input is written by hand: GenericInput binds `[value]`, which Angular only writes again when
   * it changes, so going back to the value already shown ("12" after typing "123") would leave
   * the extra digit on screen.
   */
  protected change(text: string): void {
    // Writing the corrected text back makes GenericInput emit it again: that one is ours.
    if (this.correcting) {
      return;
    }
    const digits = text.replace(/\D/g, '').slice(0, MAX_DIGITS);
    const count = Math.min(parseNumberField(digits) ?? Number.NaN, this.max());
    const shown = Number.isNaN(count) ? digits : String(count);
    if (shown !== text) {
      this.correcting = true;
      this.field().value.set(shown);
      this.correcting = false;
      const native = this.host.nativeElement.querySelector('input');
      if (native) {
        native.value = shown;
      }
    }
    this.valueChange.emit(count);
  }

  /** One more or one less, between the minimum and the room left; a cleared field counts as 0. */
  protected step(delta: number): void {
    const own = Number.isNaN(this.value()) ? 0 : this.value();
    this.valueChange.emit(Math.min(Math.max(own + delta, this.min()), this.max()));
  }

  /** Whether the field is being written back with the corrected text. */
  private correcting = false;
}
