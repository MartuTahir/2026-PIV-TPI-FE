import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericCard, GenericTable, GenericTableColumn, GenericTableRow } from '@2026-p4-fe/ui';

import { ContentSummary, PresentationMode } from '../../data-access/content-catalog.models';
import { formatInScale, gradeScaleLabel, gradeScaleOf } from '../../data-access/grade-scale';

/** User-facing label of each correction mode (CI-73). */
const CORRECTION_LABELS: Record<ContentSummary['correction'], string> = {
  IMMEDIATE: 'Inmediata',
  DEFERRED: 'Diferida',
};

/** User-facing label of each presentation mode (HU74); a content without one is classic. */
const MODE_LABELS: Record<PresentationMode, string> = {
  CLASSIC: 'Clásico',
  ARCADE: 'Arcade',
};

/** A row of the quiz table; keeps `contentId` for navigation, hidden from the columns. */
interface QuizRow extends GenericTableRow {
  contentId: string;
  mode: string;
  correction: string;
  totalPoints: string;
  gradeScale: string;
  itemCount: number;
  createdAt: string;
}

/**
 * Formats an ISO instant as a local `dd/mm/yyyy hh:mm` date.
 * @param iso the instant sent by the backend, always UTC
 * @returns the formatted date, or the raw value when it cannot be parsed
 */
export const formatQuizDate = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/**
 * Maps composed contents to table rows, with the total in the scale the
 * professor chose: 10,00 on a scale of 10, although it is stored on 100 (HU71).
 * @param items the contents to show
 * @returns one row per content
 */
export const toQuizRows = (items: readonly ContentSummary[]): QuizRow[] =>
  items.map(item => {
    const scale = gradeScaleOf(item.gradeScale);
    return {
      contentId: item.contentId,
      mode: MODE_LABELS[item.presentationMode ?? 'CLASSIC'] ?? item.presentationMode ?? '',
      correction: CORRECTION_LABELS[item.correction] ?? item.correction,
      totalPoints: formatInScale(item.totalPoints, scale),
      gradeScale: gradeScaleLabel(scale),
      itemCount: item.itemCount,
      createdAt: formatQuizDate(item.createdAt),
    };
  });

/**
 * Table of "Mis cuestionarios". Presentational: it receives the contents
 * already loaded and emits which one was opened.
 */
@Component({
  selector: 'app-quiz-list-table',
  imports: [GenericCard, GenericTable],
  template: `
    <generic-card padding="none">
      <generic-table
        [columns]="columns"
        [rows]="rows()"
        [searchable]="false"
        emptyMessage="Todavía no armaste ningún cuestionario."
        (rowClick)="onRowClick($event)"
      />
    </generic-card>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizListTableComponent {
  /** Contents to show. */
  readonly items = input.required<readonly ContentSummary[]>();

  /** Emits the `contentId` of the row the professor opened. */
  readonly openContent = output<string>();

  /** Columns of the quiz table. */
  readonly columns: GenericTableColumn[] = [
    { key: 'mode', header: 'Modo', sortable: true, width: '110px' },
    { key: 'correction', header: 'Corrección', sortable: true, width: '140px' },
    { key: 'totalPoints', header: 'Puntaje', sortable: true, align: 'right', width: '100px' },
    { key: 'gradeScale', header: 'Escala', sortable: true, width: '100px' },
    { key: 'itemCount', header: 'Preguntas', sortable: true, align: 'right', width: '110px' },
    { key: 'createdAt', header: 'Creado', sortable: true, width: '180px' },
  ];

  /** Contents flattened into table rows. */
  readonly rows = computed(() => toQuizRows(this.items()));

  /**
   * Forwards the clicked row's content id.
   * @param row the row the professor clicked
   */
  onRowClick(row: GenericTableRow): void {
    this.openContent.emit((row as QuizRow).contentId);
  }
}
