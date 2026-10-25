import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCodeBlock,
  GenericDisclosure,
  GenericModal,
  GenericSegmented,
  GenericTableCell,
  GenericTable,
  GenericTabs,
  GenericTitle,
  type GenericSegmentedOption,
  type GenericTableColumn,
  type GenericTableRow,
  type GenericTabItem,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../core/i18n';

import { SqlTable } from '../../data-access/sql-attempt.models';
import { scalesOfTable } from '../../data-access/sql-number-format';
import { SqlResultTableComponent } from '../sql-result-table/sql-result-table.component';

/** Separator of the constraints of a column inside one table cell value. */
const CONSTRAINT_SEPARATOR = '|';

/** Rows of a table the reference shows before the student asks for the rest. */
const PREVIEW_ROWS = 6;

/** Ids of the two tabs. */
type ReferenceTab = 'data' | 'structure';

/**
 * Reference data of the exercise, in one card with two tabs: the rows of each
 * table of the visible dataset (one pill per table) and the structure of the
 * tables (column, full type and constraints). A footer says that "Probar" runs
 * on this data and that the submission is also graded with hidden cases, and
 * "Ver SQL" opens the schema and the seed as text. Everything is drawn from the
 * tables the service sends; when it sends none (an older back) only the text
 * is offered.
 */
@Component({
  selector: 'app-sql-reference',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCodeBlock,
    GenericDisclosure,
    GenericModal,
    GenericSegmented,
    GenericTable,
    GenericTableCell,
    GenericTabs,
    GenericTitle,
    OverlayFocusDirective,
    SqlResultTableComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sql-reference.component.html',
  styleUrl: './sql-reference.component.css',
})
export class SqlReferenceComponent {
  /** Tables of the visible dataset; null when the service does not send them. */
  readonly tables = input<readonly SqlTable[] | null>(null);

  /** Schema of the exercise, as SQL text. */
  readonly schema = input.required<string>();

  /** Data of the visible dataset, as SQL text. */
  readonly seed = input.required<string>();

  /** The card starts open; the student can fold it. */
  protected readonly open = signal(true);
  protected readonly previewRows = PREVIEW_ROWS;
  protected readonly activeTab = signal<ReferenceTab>('data');
  protected readonly sqlOpen = signal(false);

  private readonly i18n = inject(I18nPort);

  /** Name of the table whose rows are on the grid; the first one until another is picked. */
  protected readonly selectedName = linkedSignal<readonly SqlTable[] | null, string>({
    source: this.tables,
    computation: (tables, previous) =>
      tables?.some(table => table.name === previous?.value)
        ? (previous?.value ?? '')
        : (tables?.[0]?.name ?? ''),
  });

  protected readonly selected = computed(
    () => this.tables()?.find(table => table.name === this.selectedName()) ?? null,
  );

  protected readonly tabItems = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'data', label: this.i18n.t('sqlAttempt.reference.tabs.data') },
      { id: 'structure', label: this.i18n.t('sqlAttempt.reference.tabs.structure') },
    ];
  });

  protected readonly tableOptions = computed<GenericSegmentedOption[]>(() =>
    (this.tables() ?? []).map(table => ({ value: table.name, label: table.name })),
  );

  protected readonly structureColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'name', header: this.i18n.t('sqlAttempt.reference.structure.column') },
      { key: 'type', header: this.i18n.t('sqlAttempt.reference.structure.type') },
      { key: 'constraints', header: this.i18n.t('sqlAttempt.reference.structure.constraints') },
    ];
  });

  protected scalesOf(table: SqlTable): (number | null)[] {
    return scalesOfTable(table);
  }

  protected columnNames(table: SqlTable): string[] {
    return table.columns.map(column => column.name);
  }

  protected onTab(id: string): void {
    this.activeTab.set(id === 'structure' ? 'structure' : 'data');
  }

  /**
   * Rows of the structure grid of a table: one per column, with its constraints as text.
   * @param table the table
   * @returns the rows
   */
  protected structureRows(table: SqlTable): GenericTableRow[] {
    return table.columns.map(column => {
      const constraints = [
        column.primaryKey ? 'PK' : '',
        column.references
          ? this.i18n.t('sqlAttempt.reference.structure.fk', {
              table: column.references.table,
              column: column.references.column,
            })
          : '',
        !column.nullable && !column.primaryKey ? 'NOT NULL' : '',
      ].filter(Boolean);
      return {
        name: column.name,
        type: column.type,
        constraints: constraints.join(CONSTRAINT_SEPARATOR),
      };
    });
  }

  /**
   * Splits the constraints of a structure row back into its badges.
   * @param value the constraints cell of a row
   * @returns one text per constraint
   */
  protected constraintsOf(value: string | number | boolean | null | undefined): string[] {
    return typeof value === 'string' && value ? value.split(CONSTRAINT_SEPARATOR) : [];
  }
}
