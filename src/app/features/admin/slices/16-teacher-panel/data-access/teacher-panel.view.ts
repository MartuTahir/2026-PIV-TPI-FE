import { formatDate } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';

import { I18nPort } from '../../../../../core/i18n';

import {
  ArcadeTone,
  GenericMenuItem,
  GenericTableAction,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import {
  CohortStatus,
  MyCohortSummary,
} from '../../../../courses/data-access/course-cohort.models';
import { RiskLevel, StudentActivitySummary } from '../../../data-access/reports.models';
import { RISK_LEVEL_LABELS } from '../../../data-access/risk-labels';

import {
  RISK_LEVELS_BY_SEVERITY,
  RISK_TRENDS,
  RISK_TREND_LABELS,
  RiskFilter,
  RiskTrend,
  StudentActionItem,
  StudentIdentity,
  TrendFilter,
  countTrends,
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

/** Words of a student whose risk has not been computed yet. */
export const RISK_NOT_COMPUTED_WORDS = 'Sin calcular';

/** Shown in the activity column of a student who never acted. */
export const NO_ACTIVITY_LABEL = 'Sin actividad';

/** Shown where a student has no legajo, or the account is unknown. */
export const NO_LEGAJO_LABEL = '—';

/** Name shown for a student whose account the users directory does not know. */
export const UNKNOWN_STUDENT_NAME = 'Alumno sin datos de cuenta';

/** Students listed per page. */
export const STUDENT_PAGE_SIZE = 10;

/** Format of every instant on the panel; the numeric pattern does not depend on the locale. */
const INSTANT_FORMAT = 'dd/MM/yyyy HH:mm';

/** Tone of the status badge of every risk level; no risk is neutral. */
const RISK_TONES: Readonly<Record<RiskLevel, ArcadeTone>> = {
  RED: 'danger',
  YELLOW: 'gold',
  GREEN: 'success',
};

/** Tones the kit progress bar accepts: it has no neutral one. */
export type ProgressTone = 'primary' | 'gold' | 'success' | 'danger';

/** Tone of the progress bar of every risk level; no risk uses the neutral cyan. */
const PROGRESS_TONES: Readonly<Record<RiskLevel, ProgressTone>> = {
  RED: 'danger',
  YELLOW: 'gold',
  GREEN: 'success',
};

/**
 * Words of a risk level. Everything that reaches a table cell or a menu item is plain text that a
 * screen reader reads as it is, so it carries the words and never the semaphore emoji; the
 * semaphore only lives where the component has its own markup to hide it.
 */
export function riskWords(level: RiskLevel | null): string {
  return (level ? RISK_LEVEL_LABELS[level] : undefined) ?? RISK_NOT_COMPUTED_WORDS;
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

/** Symbol that goes before the words of every trend. It never travels alone: the words say it. */
const TREND_SYMBOLS: Readonly<Record<RiskTrend, string>> = {
  WORSENED: '▼',
  IMPROVED: '▲',
  SAME: '=',
  UNKNOWN: '•',
};

/** Words that name every group of the evolution filter, in the plural. */
const TREND_GROUP_LABELS: Readonly<Record<RiskTrend, string>> = {
  WORSENED: 'Empeoraron',
  IMPROVED: 'Mejoraron',
  SAME: 'Sin cambios',
  UNKNOWN: 'Primera medición',
};

/** How the risk of a student moved, ready to print: the words, a symbol and from where to where. */
export interface EvolutionView {
  trend: RiskTrend;
  words: string;
  symbol: string;
  /** Risk before the last computation with its semaphore, or null when there is no reference. */
  from: string | null;
  /** Risk now with its semaphore. */
  to: string;
}

function evolutionOf(student: StudentActivitySummary): EvolutionView {
  const trend = riskTrendOf(student);
  return {
    trend,
    words: RISK_TREND_LABELS[trend],
    symbol: TREND_SYMBOLS[trend],
    from: trend === 'UNKNOWN' ? null : riskWords(student.previousRiskLevel),
    to: riskWords(student.riskLevel),
  };
}

/** "4 aprobados", "1 aprobado": the count with its noun in the right number. */
export function countedText(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** One student of the table, with everything the screen prints already worked out. */
/** Visual state of one heart icon representing a student's lives pool. */
export interface HeartLifeView {
  filled: boolean;
}

/** Builds an array of filled and empty hearts matching lives and maxLives. */
export function buildHeartLives(lives: number, maxLives: number): HeartLifeView[] {
  const total = Math.max(1, maxLives);
  const active = Math.min(Math.max(0, lives), total);
  return Array.from({ length: total }, (_, i) => ({ filled: i < active }));
}

export interface StudentRowView {
  studentId: string;
  /** Name of the account, or a notice that the account is unknown. */
  name: string;
  /** Email of the account; empty when it is unknown or private. The student id is never shown. */
  email: string;
  /** False when the users directory does not know the account. */
  hasAccount: boolean;
  legajo: string;
  /** Risk in words only, e.g. "Riesgo alto"; the semaphore emoji is never part of it. */
  riskWords: string;
  riskTone: ArcadeTone;
  progressTone: ProgressTone;
  /** Risk factors one by one, for the detail. */
  factorList: string[];
  evolution: EvolutionView;
  /** When the risk was last computed. */
  computedAt: string;
  lastActivity: string;
  attempts: number;
  passed: number;
  /** "4 aprobados" */
  passedText: string;
  /** Maximum of the progress bar: never zero, so a student without attempts shows an empty bar. */
  progressMax: number;
  failed: number;
  /** "6 fallidos" */
  failedText: string;
  livesExhausted: number;
  /** Times the lives of the student ran out, in words: "1 vez", "3 veces". */
  livesExhaustedText: string;
  level: number | null;
  currentXp: number | null;
  levelXp: number | null;
  lives: number | null;
  maxLives: number | null;
  livesHearts: HeartLifeView[];
  coins: number | null;
  actions: StudentActionItem[];
}

/**
 * Rows of the student table, in the order given. The panel carries ids and no names, so each row
 * takes its name, email and legajo from the users directory; a student the directory does not know
 * reads as a student without account data, with no email and no legajo. Its id is an internal code
 * that tells a teacher nothing, so it is never shown.
 *
 * @param students students as the panel lists them
 * @param identities users directory indexed by account id; empty when it could not be read
 */

/** Generates activity summary items for the student from aggregated metrics (Taiga #11597). */
export function buildStudentActions(
  student: StudentActivitySummary,
  studentName: string,
  i18n?: I18nPort,
): StudentActionItem[] {
  const actions: StudentActionItem[] = [];

  const challengesPassed = student.challenges_passed ?? student.challengesPassed ?? 0;

  if (challengesPassed > 0) {
    const actionText = i18n
      ? challengesPassed === 1
        ? i18n.t('admin.teacherPanel.actions.passedSingle')
        : i18n.t('admin.teacherPanel.actions.passedPlural', { count: challengesPassed })
      : `Aprobó ${challengesPassed === 1 ? '1 desafío' : `${challengesPassed} desafíos`}`;

    const detailText = i18n
      ? i18n.t('admin.teacherPanel.actions.passedDetail')
      : 'Suma XP y recompensas en el curso.';

    actions.push({
      id: `act-pass-${student.studentId}`,
      action: actionText,
      category: 'challenge',
      badgeTone: 'success',
      timestamp: null,
      detail: detailText,
    });
  }

  if (student.failed > 0) {
    const actionText = i18n
      ? student.failed === 1
        ? i18n.t('admin.teacherPanel.actions.failedSingle')
        : i18n.t('admin.teacherPanel.actions.failedPlural', { count: student.failed })
      : `Registró ${student.failed === 1 ? '1 intento fallido' : `${student.failed} intentos fallidos`}`;

    const detailText = i18n
      ? i18n.t('admin.teacherPanel.actions.failedDetail')
      : 'Intentos pendientes de superación.';

    actions.push({
      id: `act-fail-${student.studentId}`,
      action: actionText,
      category: 'challenge',
      badgeTone: 'danger',
      timestamp: null,
      detail: detailText,
    });
  }

  if (student.livesExhausted > 0) {
    const actionText = i18n
      ? i18n.t('admin.teacherPanel.actions.livesExhausted')
      : 'Agotó vidas en la plataforma';

    const detailText = i18n
      ? student.livesExhausted === 1
        ? i18n.t('admin.teacherPanel.actions.livesExhaustedDetailSingle')
        : i18n.t('admin.teacherPanel.actions.livesExhaustedDetailPlural', {
            count: student.livesExhausted,
          })
      : `Se quedó sin vidas ${student.livesExhausted === 1 ? '1 vez' : `${student.livesExhausted} veces`}.`;

    actions.push({
      id: `act-lives-${student.studentId}`,
      action: actionText,
      category: 'gamification',
      badgeTone: 'gold',
      timestamp: null,
      detail: detailText,
    });
  }

  if (student.lastActivityAt) {
    const actionText = i18n
      ? i18n.t('admin.teacherPanel.actions.lastActivity')
      : 'Última actividad en el curso';

    const detailText = i18n
      ? i18n.t('admin.teacherPanel.actions.lastActivityDetail', { name: studentName })
      : `Registro del alumno ${studentName}.`;

    actions.push({
      id: `act-session-${student.studentId}`,
      action: actionText,
      category: 'session',
      badgeTone: 'neutral',
      timestamp: activityText(student.lastActivityAt),
      detail: detailText,
    });
  }

  return actions;
}

export function toStudentRows(
  students: readonly StudentActivitySummary[],
  identities: ReadonlyMap<string, StudentIdentity>,
  i18n?: I18nPort,
): StudentRowView[] {
  return students.map(student => {
    const identity = identities.get(student.studentId);
    const name = identity?.name ?? '';
    const factorList = describeRiskFactors(student.riskFactors);
    // Gamification fields: only use verified contract values provided by the backend.
    // Never fabricate arbitrary balances or fallback curves when omitted by the backend.
    const lives = student.lives ?? null;
    const maxLives = student.maxLives ?? null;
    const livesHearts = lives !== null && maxLives !== null ? buildHeartLives(lives, maxLives) : [];

    const level: number | null = student.level ?? null;
    const currentXp: number | null = student.currentXp ?? null;
    const levelXp: number | null = student.levelXp ?? null;

    const coins = student.coins ?? null;
    const actions = buildStudentActions(student, name === '' ? UNKNOWN_STUDENT_NAME : name, i18n);
    const passedText = i18n?.has('admin.teacherPanel.passedPlural')
      ? student.passed === 1
        ? i18n.t('admin.teacherPanel.passedSingle')
        : i18n.t('admin.teacherPanel.passedPlural', { count: student.passed })
      : countedText(student.passed, 'aprobado', 'aprobados');
    const failedText = i18n?.has('admin.teacherPanel.failedPlural')
      ? student.failed === 1
        ? i18n.t('admin.teacherPanel.failedSingle')
        : i18n.t('admin.teacherPanel.failedPlural', { count: student.failed })
      : countedText(student.failed, 'fallido', 'fallidos');
    const livesExhaustedText = i18n?.has('admin.teacherPanel.livesExhaustedPlural')
      ? student.livesExhausted === 1
        ? i18n.t('admin.teacherPanel.livesExhaustedSingle')
        : i18n.t('admin.teacherPanel.livesExhaustedPlural', { count: student.livesExhausted })
      : countedText(student.livesExhausted, 'vez', 'veces');
    return {
      studentId: student.studentId,
      name: name === '' ? UNKNOWN_STUDENT_NAME : name,
      email: identity?.email ?? '',
      hasAccount: identity !== undefined,
      legajo: identity?.legajo ?? NO_LEGAJO_LABEL,
      riskWords: riskWords(student.riskLevel),
      riskTone: student.riskLevel ? (RISK_TONES[student.riskLevel] ?? 'neutral') : 'neutral',
      progressTone: student.riskLevel
        ? (PROGRESS_TONES[student.riskLevel] ?? 'primary')
        : 'primary',
      factorList,
      evolution: evolutionOf(student),
      computedAt: activityText(student.riskComputedAt),
      lastActivity: activityText(student.lastActivityAt),
      attempts: student.attempts,
      passed: student.passed,
      passedText,
      progressMax: Math.max(student.attempts, 1),
      failed: student.failed,
      failedText,
      livesExhausted: student.livesExhausted,
      livesExhaustedText,
      level,
      currentXp,
      levelXp,
      lives,
      maxLives,
      livesHearts,
      coins,
      actions,
    };
  });
}

/**
 * Items of the risk filter menu: everyone first, then each level from the most severe, every one
 * with how many of the given students it holds. Pass the students the other filter lets through,
 * so the numbers match what the table would show if the item were picked.
 */
export function riskFilterItems(students: readonly StudentActivitySummary[]): GenericMenuItem[] {
  const all: GenericMenuItem = { id: 'ALL', label: `Todos (${students.length})` };
  const levels = RISK_LEVELS_BY_SEVERITY.map(level => ({
    id: level,
    label: `${riskWords(level)} (${students.filter(student => student.riskLevel === level).length})`,
  }));
  return [all, ...levels];
}

/**
 * Items of the evolution filter menu: everyone first, then each way a risk can move, every one with
 * how many of the given students moved that way (the ones the risk filter lets through).
 */
export function trendFilterItems(students: readonly StudentActivitySummary[]): GenericMenuItem[] {
  const counts = countTrends(students);
  const all: GenericMenuItem = { id: 'ALL', label: `Todos (${students.length})` };
  const groups = RISK_TRENDS.map(trend => ({
    id: trend,
    label: `${TREND_GROUP_LABELS[trend]} (${counts[trend]})`,
  }));
  return [all, ...groups];
}

/** Reads the id of a menu item back as an evolution filter; anything unknown means everyone. */
export function toTrendFilter(value: string | undefined): TrendFilter {
  return RISK_TRENDS.find(trend => trend === value) ?? 'ALL';
}

/** Reads the id of a menu item back as a filter; anything unknown means everyone. */
export function toRiskFilter(value: string | undefined): RiskFilter {
  return RISK_LEVELS_BY_SEVERITY.find(level => level === value) ?? 'ALL';
}

/** Page in force, first and last position (1-based) it shows, and the number of pages. */
export interface PageWindow {
  page: number;
  from: number;
  to: number;
  pageCount: number;
}

/**
 * Which rows a page shows. An empty list has one empty page, and a page outside the list is
 * brought back to the nearest one, so a page that no longer exists never leaves the table empty.
 *
 * @param page 1-based page asked for
 * @param pageSize rows per page
 * @param total rows in the whole list
 */
export function pageWindow(page: number, pageSize: number, total: number): PageWindow {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(page, 1), pageCount);
  const from = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const to = Math.min(current * pageSize, total);
  return { page: current, from, to, pageCount };
}

/** Columns of the student table. Every cell is plain text, which is all the kit table prints. */
export const STUDENT_TABLE_COLUMNS: GenericTableColumn[] = [
  { key: 'legajo', header: 'Legajo' },
  { key: 'student', header: 'Alumno' },
  { key: 'challenges', header: 'Intentos' },
  { key: 'status', header: 'Estado académico' },
  { key: 'gamification', header: 'Gamificación' },
];

/** Returns localized student table columns when an i18n dictionary is active. */
export function buildStudentTableColumns(i18n?: I18nPort): GenericTableColumn[] {
  if (!i18n?.has('admin.teacherPanel.columns.challenges')) {
    return STUDENT_TABLE_COLUMNS;
  }
  return [
    { key: 'legajo', header: i18n.t('admin.teacherPanel.columns.legajo') },
    { key: 'student', header: i18n.t('admin.teacherPanel.columns.student') },
    { key: 'challenges', header: i18n.t('admin.teacherPanel.columns.challenges') },
    { key: 'status', header: i18n.t('admin.teacherPanel.columns.status') },
    { key: 'gamification', header: i18n.t('admin.teacherPanel.columns.gamification') },
  ];
}

/** Id of the row action that opens the detail of a student. */
export const DETAIL_ACTION = 'detail';

/** Row actions of the student table. */
export const STUDENT_TABLE_ACTIONS: GenericTableAction[] = [
  { id: DETAIL_ACTION, label: 'Detalle' },
];

/**
 * Rows of the kit table, in the order given. The id travels in the row so the Detail action can say
 * which student it was asked for; the rest is text: who, attempts passed and failed, and the
 * risk. The reasons, how the risk moved and the last activity live in the detail.
 */
export function toTableRows(rows: readonly StudentRowView[]): GenericTableRow[] {
  return rows.map(row => {
    const gamificationSegments: string[] = [];
    if (row.level !== null) {
      gamificationSegments.push(`Nivel ${row.level}`);
    }
    if (row.currentXp !== null && row.levelXp !== null) {
      gamificationSegments.push(`${row.currentXp}/${row.levelXp} XP`);
    }
    if (row.lives !== null && row.maxLives !== null) {
      gamificationSegments.push(`${row.lives}/${row.maxLives} vidas`);
    }
    if (row.coins !== null) {
      gamificationSegments.push(`${row.coins} monedas`);
    }
    return {
      id: row.studentId,
      legajo: row.legajo,
      student: row.email ? `${row.name} · ${row.email}` : row.name,
      challenges: `${row.passed}/${row.attempts} · ${row.passedText} · ${row.failedText}`,
      status: row.riskWords,
      gamification: gamificationSegments.length > 0 ? gamificationSegments.join(' · ') : '—',
    };
  });
}

/** Student ids of the given table rows; a row without a text id is left out. */
export function rowStudentIds(rows: readonly GenericTableRow[]): string[] {
  return rows.map(row => row['id']).filter((id): id is string => typeof id === 'string');
}

/** True when both lists hold the same ids in the same order. */
export function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/** Words of each cohort status in the course picker. */
export const COHORT_STATUS_LABELS: Readonly<Record<CohortStatus, string>> = {
  ACTIVE: 'En curso',
  DRAFT: 'Sin empezar',
  ARCHIVED: 'Finalizado',
};

const COURSE_DATE_FORMAT = 'dd/MM/yyyy';

/** A date of a cohort as dd/MM/yyyy; one that cannot be read is shown as it arrived. */
function courseDateText(date: string, locale: string): string {
  try {
    return formatDate(date, COURSE_DATE_FORMAT, locale);
  } catch {
    return date;
  }
}

/** What the course name and its status and dates are read from: a cohort of either T02 endpoint. */
export type CohortNameSource = Pick<MyCohortSummary, 'status' | 'startDate' | 'endDate'> & {
  courseBaseName?: string | null;
  settings?: Record<string, unknown>;
};

/**
 * Name of the course of a cohort: its course base name or, when T02 leaves it empty, the display
 * name kept in its settings (as `CoursesService.getCohortById` reads it). Empty when it has neither.
 */
export function cohortName(cohort: CohortNameSource): string {
  // An empty course base name counts as missing, not only a null one.
  const baseName = cohort.courseBaseName?.trim() ?? '';
  if (baseName !== '') {
    return baseName;
  }
  const displayName = cohort.settings?.['displayName'];
  return typeof displayName === 'string' ? displayName.trim() : '';
}

/** Status and dates of a cohort, e.g. "En curso · 03/08/2026 – 27/11/2026". */
export function cohortStatusAndDates(cohort: CohortNameSource, locale: string): string {
  return (
    `${COHORT_STATUS_LABELS[cohort.status] ?? cohort.status} · ` +
    `${courseDateText(cohort.startDate, locale)} – ${courseDateText(cohort.endDate, locale)}`
  );
}

/** Shown under the heading of a course whose name could not be read. */
export const COURSE_NAME_UNAVAILABLE = 'No se pudo leer el nombre del curso.';

/** Said as the name of a course nobody could read, instead of showing a piece of its identifier. */
export const UNNAMED_COURSE = 'Curso sin nombre';

/** The course on screen, as the panel names it above the students. */
export interface CourseHeadingView {
  /** Name of the course, or "unnamed course" when the name could not be read. */
  name: string;
  /** Status and dates of the cohort, or why the name is missing. */
  detail: string;
}

/**
 * How the panel names its course: by the course name, with the status and dates of the cohort so
 * two cohorts of the same course can be told apart. When the cohort could not be read (T02 down, a
 * 403 for an ADMIN, a 404, a cohort without a name) it says the course has no name and why, and
 * never shows the identifier, which tells a person nothing.
 *
 * @param cohort that cohort as T02 answered it, from the course catalog or read by its id;
 *   undefined when it could not be read
 * @param locale the app `LOCALE_ID` the dates are formatted with
 */
export function toCourseHeading(
  cohort: CohortNameSource | undefined,
  locale: string,
): CourseHeadingView {
  const name = cohort ? cohortName(cohort) : '';
  return cohort && name !== ''
    ? { name, detail: cohortStatusAndDates(cohort, locale) }
    : { name: UNNAMED_COURSE, detail: COURSE_NAME_UNAVAILABLE };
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

/**
 * True when the backend answered 403: the user has no access to the course, or no longer has it.
 * A panel that was on screen does not outlive that answer, because data the user may not see is
 * not kept.
 */
export function isAccessDenied(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === HTTP_FORBIDDEN;
}
