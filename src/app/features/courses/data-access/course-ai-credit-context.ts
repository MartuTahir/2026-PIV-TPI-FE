import { DOCUMENT } from '@angular/common';
import {
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { combineLatest, map } from 'rxjs';

import { I18nPort } from '../../../core/i18n';
import { httpStatusOf } from '../../../core/interceptors/auth.interceptor';
import { TokenStoreService } from '../../../core/services/token-store.service';
import { pollEvery } from '../../../core/utils/poll-every';
import {
  creditRangeIsValid,
  hasCreditValue,
} from '../../../shared/ai-credits/data-access/ai-credit-format';
import { domainLabel } from '../../admin/slices/17-ai-consumption/data-access/ai-domain-labels';
import { formatUsd } from '../../admin/slices/17-ai-consumption/data-access/decimal-usd';
import { CohortContextFacade } from './cohort-context.facade';
import type { CourseAiCreditCursorStore } from './course-ai-credit-cursor.store';
import type {
  CourseCreditGroup,
  CourseCreditQuery,
  CreditGranularity,
  CourseCreditCosts,
  ProfessorCreditStudent,
} from './course-ai-credit.models';

/** How often the credit pages read their summaries again while visible. */
const REFRESH_MS = 30_000;
/** Some hosts fire visibilitychange in bursts; a return refresh waits at least this long. */
const RETURN_REFRESH_MS = 15_000;

/**
 * Reads the page again every 30 s while visible and when the tab comes back, at most once per
 * 15 s, so a burst of visibility events never restarts slow reads before they finish.
 * Call it in an injection context.
 */
export function refreshCourseCreditsAutomatically(refresh: () => void): void {
  let last = Date.now();
  const run = (): void => {
    last = Date.now();
    refresh();
  };
  pollEvery(run, { intervalMs: REFRESH_MS });
  const document = inject(DOCUMENT);
  const onVisible = (): void => {
    if (document.visibilityState === 'visible' && Date.now() - last >= RETURN_REFRESH_MS) run();
  };
  document.addEventListener('visibilitychange', onVisible);
  inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', onVisible));
}

type CourseAiCreditCursor = InstanceType<typeof CourseAiCreditCursorStore>;

/** Rows per page of the per-student tables, like the course budget table. */
export const COURSE_CREDIT_TABLE_PAGE_SIZE = 10;

/**
 * Keeps reading credit pages until the backend reports no next cursor, so the per-student tables
 * can search, sort and paginate every student. Call it in an injection context.
 */
export function loadAllCourseCreditStudents(
  cursor: CourseAiCreditCursor,
  current: () => boolean,
): void {
  effect(() => {
    if (
      current() &&
      cursor.studentsAsOf() !== null &&
      cursor.studentsNextCursor() !== null &&
      !cursor.studentsPage.isLoading() &&
      !cursor.studentsRefresh.isLoading() &&
      !cursor.studentsPage.error()
    )
      untracked(() => cursor.moreStudents());
  });
}

/**
 * Orders two decimal strings as the backend sent them, digit by digit, without turning money into
 * a number. A balance can be negative (debt). Returns a negative, zero or positive value like a
 * comparator.
 */
export function compareCreditDecimal(a: string, b: string): number {
  const aNegative = a.startsWith('-') && /[1-9]/.test(a);
  const bNegative = b.startsWith('-') && /[1-9]/.test(b);
  if (aNegative !== bNegative) return aNegative ? -1 : 1;
  const magnitude = compareDecimalMagnitude(a.replace(/^[-+]/, ''), b.replace(/^[-+]/, ''));
  return aNegative ? -magnitude : magnitude;
}

/** Orders two unsigned decimal strings digit by digit. */
function compareDecimalMagnitude(a: string, b: string): number {
  const [aInt = '', aFrac = ''] = a.split('.');
  const [bInt = '', bFrac = ''] = b.split('.');
  const left = aInt.replace(/^0+(?=\d)/, '');
  const right = bInt.replace(/^0+(?=\d)/, '');
  if (left.length !== right.length) return left.length - right.length;
  if (left !== right) return left < right ? -1 : 1;
  const size = Math.max(aFrac.length, bFrac.length);
  const leftFrac = aFrac.padEnd(size, '0');
  const rightFrac = bFrac.padEnd(size, '0');
  return leftFrac === rightFrac ? 0 : leftFrac < rightFrac ? -1 : 1;
}

/** Known cost of a group: the reported total, or its known subtotal when the total is unknown. */
export function knownCourseCreditCost(costs: CourseCreditCosts): string {
  return costs.costUsd ?? costs.knownCostUsd;
}

/** Features with recorded use, most expensive first by the backend's own cost figures. */
export function courseCreditDomainsByCost(domains: CourseCreditGroup[]): CourseCreditGroup[] {
  return domains
    .filter(domain => domain.totals.usage.recordedAttempts > 0)
    .sort((a, b) =>
      compareCreditDecimal(
        knownCourseCreditCost(b.totals.costs),
        knownCourseCreditCost(a.totals.costs),
      ),
    );
}

export interface CourseCreditContext {
  readonly cohortId: Signal<string | null>;
  readonly studentId: Signal<string | null>;
  readonly aiEnabled: Signal<boolean>;
  readonly query: Signal<CourseCreditQuery | undefined>;
  readonly from: WritableSignal<string>;
  readonly to: WritableSignal<string>;
  readonly range: WritableSignal<{ from?: string; to?: string }>;
  readonly rangeError: WritableSignal<boolean>;
  readonly granularity: WritableSignal<CreditGranularity>;
  readonly canWrite: Signal<boolean>;
  applyRange(): boolean;
  clearRange(): void;
  setGranularity(value: string): void;
}

/** Route/session-scoped read query shared by the two professor containers. */
export function createCourseCreditContext(): CourseCreditContext {
  const route = inject(ActivatedRoute);
  const facade = inject(CohortContextFacade);
  const session = inject(TokenStoreService);
  const params = toSignal(
    combineLatest(route.pathFromRoot.map(part => part.paramMap)).pipe(
      map(maps => ({
        cohortId: maps.map(p => p.get('cohortId')).find(Boolean) ?? null,
        studentId: maps.map(p => p.get('studentId')).find(Boolean) ?? null,
      })),
    ),
    {
      initialValue: {
        cohortId:
          route.pathFromRoot.map(p => p.snapshot.paramMap.get('cohortId')).find(Boolean) ?? null,
        studentId: route.snapshot.paramMap.get('studentId'),
      },
    },
  );
  const from = signal('');
  const to = signal('');
  const range = signal<{ from?: string; to?: string }>({});
  const rangeError = signal(false);
  const granularity = signal<CreditGranularity>('day');
  const cohortId = computed(() => params().cohortId);
  const studentId = computed(() => params().studentId);
  const aiEnabled = computed(
    () => facade.cohort()?.id === cohortId() && facade.cohort()?.aiEnabled === true,
  );
  const query = computed<CourseCreditQuery | undefined>(() => {
    const subjectId = session.userId();
    const id = cohortId();
    return id && subjectId && aiEnabled() && !facade.isStudent()
      ? { subjectId, cohortId: id, ...range(), granularity: granularity() }
      : undefined;
  });
  return {
    cohortId,
    studentId,
    aiEnabled,
    query,
    from,
    to,
    range,
    rangeError,
    granularity,
    canWrite: facade.canWrite,
    applyRange(): boolean {
      const valid = creditRangeIsValid(from(), to());
      rangeError.set(!valid);
      if (valid) range.set(from() && to() ? { from: from(), to: to() } : {});
      return valid;
    },
    clearRange(): void {
      from.set('');
      to.set('');
      rangeError.set(false);
      range.set({});
    },
    setGranularity(value: string): void {
      if (value === 'day' || value === 'week' || value === 'month') granularity.set(value);
    },
  };
}
export function canRetryCourseCredits(error: unknown): boolean {
  return ![401, 403].includes(httpStatusOf(error) ?? 0);
}

/**
 * Field-by-field equality of two flat credit queries. Unlike comparing serialized text, it does not
 * depend on key order, and a missing key equals one set to `undefined`.
 */
export function sameCreditQuery<T extends object>(a: T | undefined, b: T | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof T>;
  return [...keys].every(key => a[key] === b[key]);
}
/**
 * USD written exactly like the AI consumption screens (`formatUsd`): every significant decimal of
 * the server's string, never rounded, so a small nonzero cost never reads as zero.
 */
export function courseCreditUsd(value: string | null, i18n: I18nPort): string {
  return value === null ? i18n.t('aiCredits.unknown') : formatUsd(value, i18n.locale());
}
/** One name per feature across the AI screens: the AI consumption labels (unknown keys as code). */
export function courseCreditDomain(domain: string | null, i18n: I18nPort): string {
  return domainLabel(domain ?? '', i18n);
}

/** A known subtotal must never be presented as the complete model cost. */
export function courseCreditCost(costs: CourseCreditCosts, i18n: I18nPort): string {
  return costs.costUsd === null
    ? i18n.t('courseAiCredits.physical.incomplete', {
        value: courseCreditUsd(costs.knownCostUsd, i18n),
      })
    : courseCreditUsd(costs.costUsd, i18n);
}

/**
 * Professor wording of the availability statuses that need attention, by llm-service status.
 * They only exist in a course that limits by credits (ENFORCE): an account there opens itself on
 * the student's first AI use, from their credits or an initial allocation of the course pool, so
 * "not initialized" does not block; a pool that cannot open it, or no credits left, does.
 */
const STATUS_KEYS: Readonly<Record<string, string>> = {
  INITIALIZATION_REQUIRED: 'courseAiCredits.students.status.activatesOnFirstUse',
  PENDING_COURSE_POOL: 'courseAiCredits.students.status.blockedNoPool',
  INSUFFICIENT_BUDGET: 'courseAiCredits.students.status.blockedNoCredits',
};

/**
 * Only a state the professor should know about: spending over the allocation, or an availability
 * of a course that limits by credits. A course without limits never initializes accounts, so an
 * account there reads "not initialized" even with credits: that says nothing and is not shown.
 */
export function courseCreditStudentAlert(student: ProfessorCreditStudent, i18n: I18nPort): string {
  if (hasCreditValue(student.balance.debt.exactCredits))
    return i18n.t('courseAiCredits.students.status.overspent');
  const key = STATUS_KEYS[student.availability.status];
  return key ? i18n.t(key) : '';
}

/** Accent-insensitive name matching shared by professor student lists. */
export function searchableCreditName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}
/** Keep a list on a valid page after search changes or refresh removes rows. */
export function maintainCourseCreditPage(
  search: Signal<string>,
  page: WritableSignal<number>,
  total: Signal<number>,
  pageSize: number,
): void {
  effect(() => {
    search();
    page.set(0);
  });
  effect(() => {
    const last = Math.max(0, Math.ceil(total() / pageSize) - 1);
    page.update(current => Math.min(current, last));
  });
}
