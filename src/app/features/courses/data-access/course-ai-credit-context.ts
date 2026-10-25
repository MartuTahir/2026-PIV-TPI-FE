import { DOCUMENT } from '@angular/common';
import {
  DestroyRef,
  computed,
  inject,
  signal,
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
  formatCreditDecimal,
  hasCreditValue,
} from '../../../shared/ai-credits/data-access/ai-credit-format';
import { CohortContextFacade } from './cohort-context.facade';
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

/**
 * Orders two non-negative decimal strings as the backend sent them, digit by digit, without
 * turning money into a number. Returns a negative, zero or positive value like a comparator.
 */
export function compareCreditDecimal(a: string, b: string): number {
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
/** Formatting preserves the server's decimal string; it never computes a price or balance. */
export function courseCreditUsd(value: string | null, i18n: I18nPort): string {
  return value === null
    ? i18n.t('aiCredits.unknown')
    : `${formatCreditDecimal(value, i18n.locale())} USD`;
}
const DOMAINS: ReadonlySet<string> = new Set([
  'tutor',
  'agent',
  'personalized_challenge',
  'evaluator',
  'rag',
  'moderation',
  'generator',
  'authoring',
  'open_answer_grader',
  'practical_grader',
  'platform',
  'unattributed',
]);
export function courseCreditDomain(domain: string | null, i18n: I18nPort): string {
  return i18n.t(
    `courseAiCredits.domains.${domain !== null && DOMAINS.has(domain) ? domain : 'unknown'}`,
  );
}

/** A known subtotal must never be presented as the complete model cost. */
export function courseCreditCost(costs: CourseCreditCosts, i18n: I18nPort): string {
  return costs.costUsd === null
    ? i18n.t('courseAiCredits.physical.incomplete', {
        value: courseCreditUsd(costs.knownCostUsd, i18n),
      })
    : courseCreditUsd(costs.costUsd, i18n);
}
export function courseCreditStudentState(student: ProfessorCreditStudent, i18n: I18nPort): string {
  if (hasCreditValue(student.balance.debt.exactCredits)) return i18n.t('aiCredits.balance.debt');
  return i18n.t('aiCredits.availability.status.' + student.availability.status);
}

const LIMITING_STATUSES: ReadonlySet<string> = new Set([
  'INITIALIZATION_REQUIRED',
  'PENDING_COURSE_POOL',
  'INSUFFICIENT_BUDGET',
]);

/** Only a state the professor should act on: debt or an availability that limits the student. */
export function courseCreditStudentAlert(student: ProfessorCreditStudent, i18n: I18nPort): string {
  if (hasCreditValue(student.balance.debt.exactCredits)) return i18n.t('aiCredits.balance.debt');
  return LIMITING_STATUSES.has(student.availability.status)
    ? i18n.t('aiCredits.availability.status.' + student.availability.status)
    : '';
}
