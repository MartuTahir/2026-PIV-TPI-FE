import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import {
  GenericCheckbox,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../core/i18n';

import { parseNumericParam } from '../../data-access/rubric-draft';
import { CatalogParam, CriterionParamValue } from '../../data-access/rubric-document.models';

const toLines = (text: string): readonly string[] =>
  text
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0);

const sameLines = (left: readonly string[], right: readonly string[]): boolean =>
  left.length === right.length && left.every((line, index) => line === right[index]);

/**
 * Field of one parameter of a criterion. The control follows the type the catalog announces:
 * a checkbox for yes/no, a number field for numbers, a select for a closed list of texts, a text
 * field for free text and a multi-line field (one item per line) for lists. The professor never
 * sees technical ids: the label and the help come from the catalog, in Spanish.
 */
@Component({
  selector: 'app-rubric-param-field',
  imports: [GenericCheckbox, GenericInput, GenericSelect, GenericTextarea],
  template: `
    @switch (param().type) {
      @case ('BOOLEAN') {
        <generic-checkbox
          [label]="param().name"
          [description]="param().help"
          [checked]="value() === true"
          [disabled]="disabled()"
          [error]="error()"
          (checkedChange)="valueChange.emit($event)"
        />
      }
      @case ('TEXT_LIST') {
        <generic-textarea
          [label]="param().name"
          [hint]="hint()"
          [rows]="3"
          [value]="listText()"
          [disabled]="disabled()"
          [error]="error()"
          (valueChange)="changeList($event)"
        />
      }
      @case ('TEXT') {
        @if (allowedOptions().length > 0) {
          <generic-select
            [label]="param().name"
            [hint]="hint()"
            [options]="allowedOptions()"
            [value]="textValue()"
            [disabled]="disabled()"
            [error]="error()"
            (valueChange)="valueChange.emit($event)"
          />
        } @else {
          <generic-input
            [label]="param().name"
            [hint]="hint()"
            [value]="textValue()"
            [disabled]="disabled()"
            [error]="error()"
            (valueChange)="valueChange.emit($event)"
          />
        }
      }
      @default {
        <generic-input
          type="number"
          [label]="param().name"
          [hint]="hint()"
          [min]="param().min"
          [max]="param().max"
          [step]="param().type === 'INTEGER' ? 1 : 'any'"
          [inputmode]="param().type === 'INTEGER' ? 'numeric' : 'decimal'"
          [value]="textValue()"
          [disabled]="disabled()"
          [error]="error()"
          (valueChange)="changeNumber($event)"
        />
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RubricParamFieldComponent {
  private readonly i18n = inject(I18nPort);

  /** The parameter as the catalog describes it. */
  readonly param = input.required<CatalogParam>();
  /** Current value of the parameter. */
  readonly value = input<CriterionParamValue | undefined>();
  /** Text of the problem found in this value, empty when there is none. */
  readonly error = input('');
  /** Locks the field while a save is in flight. */
  readonly disabled = input(false);
  /** Emits the new value, already of the type the parameter expects. */
  readonly valueChange = output<CriterionParamValue>();

  readonly textValue = computed(() => {
    const current = this.value();
    return typeof current === 'string' || typeof current === 'number' ? String(current) : '';
  });

  /** The text of the list while it is typed: a trailing line break must survive each keystroke. */
  readonly listText = linkedSignal<CriterionParamValue | undefined, string>({
    source: this.value,
    computation: (current, previous) => {
      const items = Array.isArray(current) ? (current as readonly string[]) : [];
      return previous && sameLines(toLines(previous.value), items)
        ? previous.value
        : items.join('\n');
    },
  });

  readonly allowedOptions = computed<GenericSelectOption[]>(() =>
    (this.param().allowed ?? []).map(option => ({ value: option, label: option })),
  );

  /** The help of the parameter followed by the limits it accepts. */
  readonly hint = computed(() => {
    this.i18n.lang();
    const { help, min, max, type } = this.param();
    const parts = [help];
    if (type === 'TEXT_LIST') parts.push(this.i18n.t('rubricAuthoring.params.listHint'));
    if (min !== undefined && max !== undefined) {
      parts.push(
        this.i18n.t(
          type === 'TEXT_LIST'
            ? 'rubricAuthoring.params.rangeList'
            : 'rubricAuthoring.params.range',
          { min, max },
        ),
      );
    }
    return parts
      .filter(part => part.length > 0)
      .join('. ')
      .replace(/\.\./g, '.');
  });

  changeNumber(text: string): void {
    this.valueChange.emit(parseNumericParam(this.param(), text));
  }

  changeList(text: string): void {
    this.listText.set(text);
    this.valueChange.emit(toLines(text));
  }
}
