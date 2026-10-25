import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericSectionCard,
  GenericEmptyState,
  GenericSkeleton,
  GenericViewToggle,
  type ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import {
  creditErrorKey,
  creditLabelKey,
} from '../../../../shared/ai-credits/data-access/ai-credit-format';
import type { CreditHistoryView } from '../../../../shared/ai-credits/data-access/ai-credit.models';
import { CreditAmountComponent } from '../../../../shared/ai-credits/ui/credit-amount/credit-amount.component';
import {
  canRetryCourseCredits,
  courseCreditDomain,
  courseCreditUsd,
} from '../../data-access/course-ai-credit-context';
import type { ProfessorCreditMovement } from '../../data-access/course-ai-credit.models';

@Component({
  selector: 'app-course-credit-history',
  imports: [
    DatePipe,
    NgTemplateOutlet,
    TPipe,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericSectionCard,
    GenericEmptyState,
    GenericSkeleton,
    GenericViewToggle,
    ErrorStateComponent,
    CreditAmountComponent,
  ],
  templateUrl: './course-credit-history.component.html',
  styleUrl: './course-credit-history.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseCreditHistoryComponent {
  readonly items = input.required<ProfessorCreditMovement[]>();
  readonly loading = input(false);
  readonly error = input<unknown>();
  readonly asOf = input<string | null>(null);
  readonly nextCursor = input<string | null>(null);
  readonly view = input<CreditHistoryView>('MOVEMENTS');
  readonly names = input<Record<string, string>>({});
  readonly showStudent = input(false);
  readonly more = output<void>();
  readonly retry = output<void>();
  readonly mode = signal<ViewMode>('list');
  readonly i18n = inject(I18nPort);
  readonly labelKey = creditLabelKey;
  readonly errorKey = creditErrorKey;
  readonly canRetry = canRetryCourseCredits;
  readonly reservationKeys = ['original', 'currentHeld', 'releasedAmount'] as const;
  studentName(id: string): string {
    return this.names()[id] ?? this.i18n.t('courseAiCredits.students.unknownName');
  }
  domain(value: string | null): string {
    return courseCreditDomain(value, this.i18n);
  }
  usd(value: string | null | undefined): string {
    return courseCreditUsd(value ?? null, this.i18n);
  }
}
