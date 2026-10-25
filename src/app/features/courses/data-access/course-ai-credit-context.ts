import { computed, inject, signal, type Signal, type WritableSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { combineLatest, map } from 'rxjs';

import { I18nPort } from '../../../core/i18n';
import { httpStatusOf } from '../../../core/interceptors/auth.interceptor';
import { TokenStoreService } from '../../../core/services/token-store.service';
import {
  creditRangeIsValid,
  formatCreditDecimal,
  hasCreditValue,
} from '../../../shared/ai-credits/data-access/ai-credit-format';
import { CohortContextFacade } from './cohort-context.facade';
import type {
  CourseCreditQuery,
  CreditGranularity,
  CourseCreditCosts,
  ProfessorCreditStudent,
} from './course-ai-credit.models';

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
