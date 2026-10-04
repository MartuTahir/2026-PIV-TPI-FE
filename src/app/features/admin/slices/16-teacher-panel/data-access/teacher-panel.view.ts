import { formatDate } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';

import { GenericRadioOption, GenericTableColumn, GenericTableRow } from '@2026-p4-fe/ui';

import { RiskLevel, StudentActivitySummary } from '../../../data-access/reports.models';
import { RISK_LEVEL_LABELS } from '../../15-report-builder/data-access/report-builder.models';

import {
  RISK_LEVELS_BY_SEVERITY,
  RISK_TREND_LABELS,
  RiskFilter,
  TeacherPanel,
  countAtLevel,
  describeRiskFactors,
  riskTrendOf,
} from './teacher-panel.models';

/**
 * Presentation of the teacher panel (HU12): what the screen prints, kept out of the components
 * so it can be tested as plain functions.
 */

/** Semaphore of every risk level. It only accompanies the text, never replaces it. */
export const RISK_SEMAPHORE: Readonly<Record<RiskLevel, string>> = {
  RED: '🔴',
  YELLOW: '🟡',
  GREEN: '🟢',
};

/** Shown for a student whose risk has not been computed yet. */
export const RISK_NOT_COMPUTED_LABEL = '⚪ Sin calcular';

/** Shown in the activity column of a student who never acted. */
export const NO_ACTIVITY_LABEL = 'Sin actividad';

/** Shown in the factors column of a student without risk factors. */
export const NO_FACTORS_LABEL = '—';

/** Rows of the student table per page. */
export const STUDENT_PAGE_SIZE = 25;

/** Format of every instant on the panel; the numeric pattern does not depend on the locale. */
const INSTANT_FORMAT = 'dd/MM/yyyy HH:mm';

/** Columns of the student table, in the order the teacher reads them. */
export const STUDENT_COLUMNS: GenericTableColumn[] = [
  { key: 'student', header: 'Alumno' },
  { key: 'risk', header: 'Riesgo' },
  { key: 'trend', header: 'Evolución' },
  { key: 'lastActivity', header: 'Última actividad' },
  { key: 'attempts', header: 'Intentos', align: 'right' },
  { key: 'passed', header: 'Aprobados', align: 'right' },
  { key: 'failed', header: 'Fallidos', align: 'right' },
  { key: 'livesExhausted', header: 'Vidas agotadas', align: 'right' },
  { key: 'factors', header: 'Motivos' },
];

/**
 * Text of a risk level with its semaphore, e.g. "🔴 Riesgo alto". A missing level, or one this
 * screen does not know, reads as "not computed" instead of printing "undefined".
 */
export function riskText(level: RiskLevel | null): string {
  const words = level ? RISK_LEVEL_LABELS[level] : undefined;
  return level && words ? `${RISK_SEMAPHORE[level]} ${words}` : RISK_NOT_COMPUTED_LABEL;
}

/**
 * An instant as dd/MM/yyyy HH:mm in the browser time zone. Without an instant it says there is no
 * activity; one that cannot be read is shown as it arrived, because formatDate would throw and
 * take the whole table down with it.
 */
export function activityText(instant: string | null): string {
  if (!instant) {
    return NO_ACTIVITY_LABEL;
  }
  try {
    return formatDate(instant, INSTANT_FORMAT, 'en-US');
  } catch {
    return instant;
  }
}

/**
 * Rows of the student table, in the order given. The panel carries ids and no names, so the
 * student column shows the whole id: a shortened one could not tell students apart when ids
 * share a prefix, and the teacher can copy it to look the student up elsewhere.
 */
export function toStudentRows(students: readonly StudentActivitySummary[]): GenericTableRow[] {
  return students.map(student => ({
    student: student.studentId,
    risk: riskText(student.riskLevel),
    trend: RISK_TREND_LABELS[riskTrendOf(student)],
    lastActivity: activityText(student.lastActivityAt),
    attempts: student.attempts,
    passed: student.passed,
    failed: student.failed,
    livesExhausted: student.livesExhausted,
    factors: describeRiskFactors(student.riskFactors).join('; ') || NO_FACTORS_LABEL,
  }));
}

/**
 * Options of the risk filter: everyone first, then each level from the most severe, every one
 * with how many students it holds.
 */
export function riskFilterOptions(
  panel: Pick<TeacherPanel, 'riskDistribution' | 'students'>,
): GenericRadioOption[] {
  const all: GenericRadioOption = { value: 'ALL', label: `Todos (${panel.students.length})` };
  const levels = RISK_LEVELS_BY_SEVERITY.map(level => ({
    value: level,
    label: `${riskText(level)} (${countAtLevel(panel, level)})`,
  }));
  return [all, ...levels];
}

/** Reads the value of the radio group back as a filter; anything unknown means everyone. */
export function toRiskFilter(value: string | undefined): RiskFilter {
  return RISK_LEVELS_BY_SEVERITY.find(level => level === value) ?? 'ALL';
}

/** What the screen says when the panel cannot be shown. */
export interface PanelFailure {
  title: string;
  message: string;
  /** True when trying again can help: a 403 or a 404 will answer the same next time. */
  retryable: boolean;
}

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;

/**
 * Turns a failed panel request into the message of the screen. A 403 never carries data and says
 * so plainly; the backend text is not shown because it can name the rule that denied access.
 */
export function describePanelFailure(error: unknown): PanelFailure {
  const status = error instanceof HttpErrorResponse ? error.status : null;
  switch (status) {
    case HTTP_FORBIDDEN:
      return {
        title: 'Sin acceso a este curso',
        message: 'No tenés permiso para ver el panel de este curso.',
        retryable: false,
      };
    case HTTP_NOT_FOUND:
      return {
        title: 'Curso no encontrado',
        message: 'No existe un curso con ese identificador. Revisalo e intentá de nuevo.',
        retryable: false,
      };
    case HTTP_BAD_REQUEST:
      return {
        title: 'Identificador de curso inválido',
        message: 'El identificador del curso no es válido. Revisalo e intentá de nuevo.',
        retryable: false,
      };
    default:
      return {
        title: 'No se pudo cargar el panel',
        message: 'Hubo un problema al leer el panel del curso. Podés intentar de nuevo.',
        retryable: true,
      };
  }
}
