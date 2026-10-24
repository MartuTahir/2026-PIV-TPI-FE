import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

import { GenericIcon, GenericIconButton, GenericInput } from '@2026-p4-fe/ui';

import { parseNumberField } from '../../data-access/question-generator.rules';

/** Digits a count may have: no count of a request goes past two. */
const MAX_DIGITS = 2;

/**
 * One count of a request (HU120): a number field, an optional note beside it (its share of
 * the request) and an optional ✕ to drop it. The count never goes past `max`, typed or
 * spun, so a request cannot exceed its limit. Presentational: a cleared field emits NaN.
 */
@Component({
  selector: 'app-count-field',
  imports: [GenericIcon, GenericIconButton, GenericInput],
  template: `
    <div class="row">
      <generic-input
        class="field"
        type="number"
        inputmode="numeric"
        [min]="0"
        [max]="max()"
        [label]="label()"
        [disabled]="disabled()"
        [value]="text()"
        (valueChange)="change($event)"
      />
      @if (note()) {
        <span class="note">{{ note() }}</span>
      }
      @if (removeLabel()) {
        <button
          genericIconButton
          type="button"
          size="sm"
          [attr.aria-label]="removeLabel()"
          [disabled]="disabled()"
          (click)="removed.emit()"
        >
          <generic-icon name="close" />
        </button>
      }
      @if (hint()) {
        <p class="hint">{{ hint() }}</p>
      }
    </div>
  `,
  styleUrl: './count-field.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CountFieldComponent {
  readonly label = input.required<string>();
  /** A short line under the row, about what is counted. */
  readonly hint = input('');
  /** Text beside the field, like the share of the request ("50 %"). */
  readonly note = input('');
  /** The count; NaN while the field is cleared. */
  readonly value = input.required<number>();
  /** The most this count can be: what it has plus what the request still has room for. */
  readonly max = input.required<number>();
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
   * A `type="number"` field ignores `maxlength`, so the typed text is cut here, and the native
   * input is written by hand: GenericInput binds `[value]`, which Angular only writes again when
   * it changes, so going back to the value already shown ("12" after typing "123") would leave
   * the extra digit on screen.
   */
  protected change(text: string): void {
    // Writing the corrected text back makes GenericInput emit it again: that one is ours.
    if (this.correcting) {
      return;
    }
    const digits = text.trim().slice(0, MAX_DIGITS);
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

  /** Whether the field is being written back with the corrected text. */
  private correcting = false;
}
