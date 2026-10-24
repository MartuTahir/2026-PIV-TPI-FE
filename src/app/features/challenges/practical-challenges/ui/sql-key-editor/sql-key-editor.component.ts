import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericButton,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericSwitch,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import {
  SQL_MAX_DATASETS,
  SqlAnswerKeyDraft,
  SqlDatasetDraft,
  needsVerifyQuery,
  nextDatasetId,
} from '../../data-access/sql-answer-key';

/**
 * Authoring form of an SQL challenge: the kind of exercise, the schema, the datasets (the first
 * one is the one the student sees, the others stay hidden), the reference solution and how the
 * results are compared, plus the optional text the student's editor starts with. It only emits
 * changes; the page keeps the working copy and saves it.
 */
@Component({
  selector: 'app-sql-key-editor',
  imports: [GenericButton, GenericInput, GenericSelect, GenericSwitch, GenericTextarea, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './sql-key-editor.component.css',
  template: `
    <section class="editor" aria-labelledby="sql-key-title">
      <h2 id="sql-key-title">{{ 'sqlAuthoring.title' | t }}</h2>
      <p class="hint">{{ 'sqlAuthoring.intro' | t }}</p>

      <div class="row">
        <generic-select
          [label]="'sqlAuthoring.kind' | t"
          [hint]="'sqlAuthoring.kindHint' | t"
          [options]="kindOptions()"
          [value]="keyDraft().kind"
          (valueChange)="setKind($event)"
        />
        <generic-select
          [label]="'sqlAuthoring.scoring' | t"
          [hint]="'sqlAuthoring.scoringHint' | t"
          [options]="scoringOptions()"
          [value]="keyDraft().scoringMode"
          (valueChange)="setScoring($event)"
        />
      </div>

      <generic-textarea
        [label]="'sqlAuthoring.schema' | t"
        [hint]="'sqlAuthoring.schemaHint' | t"
        [required]="true"
        [rows]="8"
        [value]="keyDraft().schema"
        (valueChange)="patch({ schema: $event })"
      />

      <h3>{{ 'sqlAuthoring.datasetsTitle' | t }}</h3>
      <p class="hint">{{ 'sqlAuthoring.datasetsHint' | t }}</p>
      <ol class="datasets">
        @for (dataset of keyDraft().datasets; track $index; let index = $index) {
          <li class="dataset">
            <div class="row">
              <generic-input
                [label]="
                  (index === 0 ? 'sqlAuthoring.visibleDataset' : 'sqlAuthoring.hiddenDataset') | t
                "
                [required]="true"
                [value]="dataset.id"
                (valueChange)="patchDataset(index, { id: $event })"
              />
              @if (index > 0) {
                <generic-button variant="ghost" size="sm" (click)="removeDataset(index)">
                  {{ 'sqlAuthoring.removeDataset' | t }}
                </generic-button>
              }
            </div>
            <generic-textarea
              [label]="'sqlAuthoring.seed' | t: { id: dataset.id }"
              [rows]="5"
              [value]="dataset.seed"
              (valueChange)="patchDataset(index, { seed: $event })"
            />
          </li>
        }
      </ol>
      <div>
        <generic-button
          variant="secondary"
          size="sm"
          [disabled]="!canAddDataset()"
          (click)="addDataset()"
        >
          {{ 'sqlAuthoring.addDataset' | t }}
        </generic-button>
      </div>

      <generic-textarea
        [label]="'sqlAuthoring.reference' | t"
        [hint]="'sqlAuthoring.referenceHint' | t"
        [required]="true"
        [rows]="6"
        [value]="keyDraft().reference"
        (valueChange)="patch({ reference: $event })"
      />
      @if (verifyNeeded()) {
        <generic-textarea
          [label]="'sqlAuthoring.verifyQuery' | t"
          [hint]="'sqlAuthoring.verifyQueryHint' | t"
          [required]="true"
          [rows]="4"
          [value]="keyDraft().verifyQuery"
          (valueChange)="patch({ verifyQuery: $event })"
        />
      }

      <h3>{{ 'sqlAuthoring.compareTitle' | t }}</h3>
      <div class="row">
        <generic-switch
          [label]="'sqlAuthoring.ordered' | t"
          [hint]="'sqlAuthoring.orderedHint' | t"
          [checked]="keyDraft().ordered"
          (checkedChange)="patch({ ordered: $event })"
        />
        <generic-select
          [label]="'sqlAuthoring.columnNames' | t"
          [options]="columnNameOptions()"
          [value]="keyDraft().columnNames"
          (valueChange)="setColumnNames($event)"
        />
        <generic-input
          type="number"
          step="any"
          min="0"
          [label]="'sqlAuthoring.tolerance' | t"
          [hint]="'sqlAuthoring.toleranceHint' | t"
          [value]="keyDraft().numericTolerance"
          (valueChange)="patch({ numericTolerance: $event })"
        />
      </div>

      <generic-textarea
        [label]="'sqlAuthoring.starter' | t"
        [hint]="'sqlAuthoring.starterHint' | t"
        [rows]="4"
        [value]="starter()"
        (valueChange)="starterChange.emit($event)"
      />
    </section>
  `,
})
export class SqlKeyEditorComponent {
  private readonly i18n = inject(I18nPort);

  /** The answer key being edited. */
  readonly keyDraft = input.required<SqlAnswerKeyDraft>();

  /** Text the student's editor starts with; empty when the challenge has none. */
  readonly starter = input('');

  /** Emits the key after every change. */
  readonly keyChange = output<SqlAnswerKeyDraft>();

  /** Emits the starter text after every change. */
  readonly starterChange = output<string>();

  readonly verifyNeeded = computed(() => needsVerifyQuery(this.keyDraft().kind));

  readonly canAddDataset = computed(() => this.keyDraft().datasets.length < SQL_MAX_DATASETS);

  readonly kindOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (['QUERY', 'DML', 'DDL'] as const).map(kind => ({
      value: kind,
      label: this.i18n.t('sqlAuthoring.kinds.' + kind),
    }));
  });

  readonly scoringOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (['ALL_OR_NOTHING', 'PROPORTIONAL'] as const).map(mode => ({
      value: mode,
      label: this.i18n.t('sqlAuthoring.scoringModes.' + mode),
    }));
  });

  readonly columnNameOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (['MATCH', 'IGNORE'] as const).map(mode => ({
      value: mode,
      label: this.i18n.t('sqlAuthoring.columnNameModes.' + mode),
    }));
  });

  /**
   * Applies a partial change to the key.
   * @param change fields that change
   */
  patch(change: Partial<SqlAnswerKeyDraft>): void {
    this.keyChange.emit({ ...this.keyDraft(), ...change });
  }

  /**
   * Changes the kind of exercise, ignoring a value the select cannot offer.
   * @param value kind picked in the select
   */
  setKind(value: string): void {
    if (value === 'QUERY' || value === 'DML' || value === 'DDL') this.patch({ kind: value });
  }

  /**
   * Changes how the datasets add up.
   * @param value scoring mode picked in the select
   */
  setScoring(value: string): void {
    if (value === 'ALL_OR_NOTHING' || value === 'PROPORTIONAL') this.patch({ scoringMode: value });
  }

  /**
   * Changes how the column labels are compared.
   * @param value mode picked in the select
   */
  setColumnNames(value: string): void {
    if (value === 'MATCH' || value === 'IGNORE') this.patch({ columnNames: value });
  }

  /**
   * Applies a partial change to one dataset.
   * @param index position of the dataset
   * @param change fields that change
   */
  patchDataset(index: number, change: Partial<SqlDatasetDraft>): void {
    this.patch({
      datasets: this.keyDraft().datasets.map((dataset, position) =>
        position === index ? { ...dataset, ...change } : dataset,
      ),
    });
  }

  /** Adds an empty hidden dataset. */
  addDataset(): void {
    if (!this.canAddDataset()) return;
    this.patch({
      datasets: [...this.keyDraft().datasets, { id: nextDatasetId(this.keyDraft()), seed: '' }],
    });
  }

  /**
   * Removes a hidden dataset. The visible one cannot be removed.
   * @param index position of the dataset
   */
  removeDataset(index: number): void {
    if (index === 0) return;
    this.patch({ datasets: this.keyDraft().datasets.filter((_, position) => position !== index) });
  }
}
