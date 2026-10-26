import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { finalize } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericConfirmModal,
  GenericInput,
  GenericSectionCard,
  GenericPagination,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { errorBody, userErrorMessage } from '../../../../core/http/user-error-message';
import { ApiError } from '../../../../core/models/problem-details.model';
import { formatCreditDecimal } from '../../../../shared/ai-credits/data-access/ai-credit-format';
import type { CourseCreditQuery } from '../../data-access/course-ai-credit.models';
import { searchableCreditName } from '../../data-access/course-ai-credit-context';
import {
  CREDIT_COMMAND_LIMITS,
  CourseCreditCommandsService,
  type CourseCreditCommand,
  isValidCreditAllocation,
  isValidCreditReason,
} from '../../data-access/course-credit-commands.service';

/** Matches listed at once while searching a recipient; typing more narrows them. */
const MAX_MATCHES = 8;
/** Chosen students shown by name; the rest are counted. */
const MAX_CHIPS = 12;

/**
 * Course administration uses credits end to end; no client-side monetary conversion. Recipients
 * are found by name and picked one by one, or all the active students at once, so a course of
 * hundreds of students never becomes a long list.
 */
@Component({
  selector: 'app-course-credit-administration',
  imports: [
    TPipe,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericConfirmModal,
    GenericInput,
    GenericSectionCard,
    GenericPagination,
  ],
  templateUrl: './course-credit-administration.component.html',
  styleUrl: './course-credit-administration.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseCreditAdministrationComponent {
  readonly scope = input<CourseCreditQuery>();
  /** Active students of the roster: the only ones a command can reach. */
  readonly students = input<readonly { id: string; name: string }[]>([]);
  /** Chosen recipients, by student id. */
  readonly selected = signal<readonly string[]>([]);
  /** Name typed to find a recipient. */
  readonly query = signal('');
  readonly canWrite = input(false);
  readonly rosterComplete = input(false);
  readonly poolReady = input(false);
  readonly pending = computed(() => {
    const scope = this.scope();
    return scope ? this.commands.pending(scope.subjectId, scope.cohortId) : undefined;
  });
  readonly editable = computed(() => this.ready() && !this.pending());
  readonly saved = output<void>();
  readonly i18n = inject(I18nPort);
  private readonly commands = inject(CourseCreditCommandsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reviewed = signal<CourseCreditCommand | null>(null);
  readonly mode = signal<CourseCreditCommand['mode']>('topUp');
  readonly credits = signal('');
  readonly reason = signal('');
  readonly submitted = signal(false);
  readonly confirming = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly success = signal(false);
  readonly invalidFields = signal<ReadonlySet<string>>(new Set());
  /** Set when the form is cleared after a success, so that clearing does not hide the success. */
  private keepSuccess = false;
  readonly amountError = computed(() => {
    if (this.invalidFields().has('credits')) return this.t('fieldInvalid');
    // A typed amount is checked as it is typed, since review stays disabled while it is invalid;
    // an empty one is only reported on review.
    const credits = this.credits();
    return (credits || this.submitted()) && !isValidCreditAllocation(credits)
      ? this.t('invalidCredits')
      : '';
  });
  readonly reasonError = computed(() => {
    if (this.invalidFields().has('reason')) return this.t('fieldInvalid');
    // Comments over the contract limit are said as soon as they are typed, not only on review.
    if (this.reason().trim().length > CREDIT_COMMAND_LIMITS.reason)
      return this.t('reasonTooLong', { max: CREDIT_COMMAND_LIMITS.reason });
    // Optional in an allocation; the top-up contract requires them.
    return this.submitted() && this.mode() === 'topUp' && !this.reason().trim()
      ? this.t('reasonRequired')
      : '';
  });
  readonly recipientError = computed(() => {
    if (
      ['student', 'student_id', 'student_ids', 'studentId', 'studentIds'].some(field =>
        this.invalidFields().has(field),
      )
    )
      return this.t('fieldInvalid');
    // More than the bulk limit cannot be sent in one atomic operation, nor split silently.
    if (this.recipients().length > CREDIT_COMMAND_LIMITS.recipients)
      return this.t('tooManyRecipients', {
        count: this.recipients().length,
        max: CREDIT_COMMAND_LIMITS.recipients,
      });
    return this.submitted() && !this.recipients().length ? this.t('recipientRequired') : '';
  });
  /** Checked students that are still active, in roster order. */
  readonly recipients = computed(() => {
    const selected = new Set(this.selected());
    return [...new Map(this.students().map(student => [student.id, student])).values()]
      .filter(student => selected.has(student.id))
      .map(student => student.id);
  });
  private readonly names = computed(
    () => new Map(this.students().map(student => [student.id, student.name])),
  );
  /** Active students whose name contains what was typed, accents and case aside. */
  private readonly matches = computed(() => {
    const term = searchableCreditName(this.query());
    return term
      ? this.students().filter(student => searchableCreditName(student.name).includes(term))
      : this.students();
  });
  readonly matchPage = signal(0);
  readonly matchCount = computed(() => this.matches().length);
  readonly matchPageSize = MAX_MATCHES;
  readonly shownMatches = computed(() =>
    this.matches().slice(this.matchPage() * MAX_MATCHES, (this.matchPage() + 1) * MAX_MATCHES),
  );
  readonly hiddenMatches = computed(() => this.matches().length - this.shownMatches().length);
  readonly allSelected = computed(
    () => this.students().length > 0 && this.recipients().length === this.students().length,
  );
  /** Chosen students by name, unless all of them are; past the limit they are only counted. */
  readonly chips = computed(() =>
    this.allSelected()
      ? []
      : this.recipients()
          .slice(0, MAX_CHIPS)
          .map(id => ({ id, name: this.names().get(id) ?? id })),
  );
  readonly hiddenChips = computed(() =>
    this.allSelected() ? 0 : this.recipients().length - this.chips().length,
  );
  /** Incremental top-ups support every selected active recipient. */

  readonly valid = computed(
    () =>
      isValidCreditAllocation(this.credits()) &&
      isValidCreditReason(this.reason(), this.mode()) &&
      this.recipients().length > 0 &&
      this.recipients().length <= CREDIT_COMMAND_LIMITS.recipients,
  );
  readonly ready = computed(
    () =>
      this.canWrite() &&
      this.rosterComplete() &&
      (this.poolReady() || !!this.pending()) &&
      !!this.scope() &&
      !this.saving(),
  );
  readonly confirmation = computed(() => {
    const command = this.pending() ?? this.reviewed() ?? this.currentCommand();
    if (!command || !isValidCreditAllocation(command.credits)) return '';
    return this.t('confirmIncrement', {
      credits: formatCreditDecimal(command.credits, this.i18n.locale()),
      count: command.studentIds.length,
      total: formatCreditDecimal(
        (BigInt(command.credits) * BigInt(command.studentIds.length)).toString(),
        this.i18n.locale(),
      ),
      reason: command.reason,
    });
  });
  retry(): void {
    const command = this.pending();
    if (!command || !this.ready()) return;
    this.reviewed.set(command);
    this.confirming.set(true);
  }
  constructor() {
    effect(() => {
      this.query();
      this.matchPage.set(0);
    });
    effect(() => {
      const scope = this.scope();
      if (!scope) return;
      this.selected.set([]);
      this.query.set('');
      this.credits.set('');
      this.reason.set('');
      this.submitted.set(false);
      this.confirming.set(false);
      this.error.set('');
      this.invalidFields.set(new Set());
      this.success.set(false);
    });
    effect(() => {
      if (!this.ready()) this.confirming.set(false);
    });
    effect(() => {
      this.selected();
      this.mode();
      this.credits();
      this.reason();
      this.error.set('');
      this.invalidFields.set(new Set());
      if (this.keepSuccess) {
        this.keepSuccess = false;
        return;
      }
      this.success.set(false);
    });
  }
  t(key: string, params?: Record<string, string | number>): string {
    return this.i18n.t('courseAiCredits.administration.' + key, params);
  }
  isSelected(id: string): boolean {
    return this.selected().includes(id);
  }
  toggle(id: string, checked: boolean): void {
    if (!this.editable() || !this.students().some(student => student.id === id)) return;
    const others = this.selected().filter(selected => selected !== id);
    this.selected.set(checked ? [...others, id] : others);
  }
  toggleAll(checked: boolean): void {
    if (!this.editable()) return;
    this.selected.set(checked ? [...new Set(this.students().map(student => student.id))] : []);
    // With everyone chosen there is nothing left to search: the search is cleared and disabled.
    if (checked) this.query.set('');
  }
  clearSelection(): void {
    if (!this.editable()) return;
    this.selected.set([]);
  }
  review(): void {
    this.submitted.set(true);
    if (this.editable() && this.valid()) {
      this.reviewed.set(this.currentCommand());
      this.confirming.set(true);
    }
  }
  private currentCommand(): CourseCreditCommand | null {
    const scope = this.scope();
    return scope
      ? {
          subjectId: scope.subjectId,
          cohortId: scope.cohortId,
          studentIds: this.recipients(),
          mode: this.mode(),
          credits: this.credits(),
          reason: this.reason().trim(),
        }
      : null;
  }
  save(): void {
    this.confirming.set(false);
    const scope = this.scope();
    const command = this.reviewed();
    if (
      !scope ||
      !command ||
      !this.ready() ||
      (!this.pending() &&
        (!this.valid() || JSON.stringify(command) !== JSON.stringify(this.currentCommand())))
    )
      return;
    this.reviewed.set(null);
    const identity = `${scope.subjectId}/${scope.cohortId}`;
    this.saving.set(true);
    this.error.set('');
    this.commands
      .execute(command)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => {
          if (
            this.destroyRef.destroyed ||
            `${this.scope()?.subjectId}/${this.scope()?.cohortId}` !== identity
          )
            return;
          // The sent values are cleared: the idempotency key is gone after a success, so sending
          // them again would be a new operation, and a repeated top-up would add twice.
          this.keepSuccess = true;
          this.selected.set([]);
          this.query.set('');
          this.credits.set('');
          this.reason.set('');
          this.submitted.set(false);
          this.success.set(true);
          this.saved.emit();
        },
        error: (error: unknown) => {
          if (
            this.destroyRef.destroyed ||
            `${this.scope()?.subjectId}/${this.scope()?.cohortId}` !== identity
          )
            return;
          const fields: unknown =
            error instanceof ApiError ? error.errors : errorBody(error)?.['errors'];
          this.invalidFields.set(
            new Set(
              Array.isArray(fields)
                ? fields.flatMap((field: unknown) =>
                    typeof field === 'object' &&
                    field !== null &&
                    'field' in field &&
                    typeof field.field === 'string'
                      ? [field.field]
                      : [],
                  )
                : [],
            ),
          );
          const available = availableCredits(error);
          this.error.set(
            available === null
              ? userErrorMessage(error, this.i18n)
              : this.t('budgetExceeded', {
                  available: formatCreditDecimal(available, this.i18n.locale()),
                }),
          );
        },
      });
  }
}

/**
 * Credits the course pool still admits, when the service rejected a write for exceeding it
 * (409 `budget_exceeded`, `available_credits`, also in `params.availableCredits`). The value is
 * shown as sent: the front never computes what is missing.
 */
function availableCredits(error: unknown): string | null {
  const body = errorBody(error);
  if (body?.['error'] !== 'budget_exceeded' && body?.['code'] !== 'LLM_ALLOCATION_EXCEEDS_BUDGET')
    return null;
  const params = body['params'];
  const candidates = [
    body['availableCredits'],
    body['available_credits'],
    typeof params === 'object' && params !== null
      ? (params as Record<string, unknown>)['availableCredits']
      : undefined,
  ];
  const value = candidates.find(
    (candidate): candidate is string => typeof candidate === 'string' && /^\d+$/.test(candidate),
  );
  return value ?? null;
}
