import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { TimeoutError, finalize } from 'rxjs';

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
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, persistedPageSize } from '../../../../core/pagination';
import { ToastService } from '../../../../core/services/toast.service';
import { errorBody, invalidFieldsOf, userErrorMessage } from '../../data-access/http-error.utils';
import { formatCreditDecimal } from '../../../../shared/ai-credits/data-access/ai-credit-format';
import type {
  CourseCreditQuery,
  CreditBulkTopUpResult,
  CreditTopUpResult,
} from '../../data-access/course-ai-credit.models';
import { searchableCreditName } from '../../data-access/course-ai-credit-context';
import {
  CREDIT_COMMAND_LIMITS,
  CourseCreditCommandsService,
  type CourseCreditCommand,
  isValidCreditAllocation,
  isValidCreditReason,
} from '../../data-access/course-credit-commands.service';

/** Matches listed at once while searching a recipient; typing more narrows them. */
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
  /** The service answered that the course has no credit budget: there is nothing to distribute. */
  readonly poolUnconfigured = input(false);
  readonly pending = computed(() => {
    const scope = this.scope();
    return scope ? this.commands.pending(scope.subjectId, scope.cohortId) : undefined;
  });
  readonly editable = computed(() => this.ready() && !this.pending());
  /**
   * An amount or a comment typed and not sent: leaving would drop it, so the page asks first. A
   * pending operation is not a draft: it is kept, with its key, across navigation.
   */
  readonly dirty = computed(
    () => !this.saving() && !this.pending() && (!!this.credits() || !!this.reason().trim()),
  );
  readonly saved = output<void>();
  readonly i18n = inject(I18nPort);
  private readonly commands = inject(CourseCreditCommandsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly toast = inject(ToastService);
  private readonly reviewed = signal<CourseCreditCommand | null>(null);
  readonly credits = signal('');
  readonly reason = signal('');
  readonly submitted = signal(false);
  readonly confirming = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly invalidFields = signal<ReadonlySet<string>>(new Set());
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
    // The top-up contract requires them.
    return this.submitted() && !this.reason().trim() ? this.t('reasonRequired') : '';
  });
  readonly recipientError = computed(() => {
    if (['student', 'studentId', 'studentIds'].some(field => this.invalidFields().has(field)))
      return this.t('fieldInvalid');
    // More than the bulk limit cannot be sent in one atomic operation, nor split silently.
    if (this.recipients().length > CREDIT_COMMAND_LIMITS.recipients)
      return this.t('tooManyRecipients', {
        count: this.recipients().length,
        max: CREDIT_COMMAND_LIMITS.recipients,
      });
    return this.submitted() && !this.recipients().length ? this.t('recipientRequired') : '';
  });
  /** Ids of the active students, once each and in roster order. */
  private readonly studentIds = computed(() => [
    ...new Set(this.students().map(student => student.id)),
  ]);
  /** Checked students that are still active, in roster order. */
  readonly recipients = computed(() => {
    const selected = new Set(this.selected());
    return this.studentIds().filter(id => selected.has(id));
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
  readonly matchPageSize = persistedPageSize(PAGE_SIZE.list);
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS.list;
  /** Students one atomic operation can reach (contract limit). */
  readonly maxRecipients = CREDIT_COMMAND_LIMITS.recipients;
  readonly shownMatches = computed(() =>
    this.matches().slice(
      this.matchPage() * this.matchPageSize(),
      (this.matchPage() + 1) * this.matchPageSize(),
    ),
  );
  readonly allSelected = computed(
    () => this.studentIds().length > 0 && this.recipients().length === this.studentIds().length,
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
  /** Student chosen alone from outside when others were already chosen. */
  private readonly replacedFor = signal<string | null>(null);
  /** Said only while that student is still the only one chosen. */
  readonly replacedNote = computed(() => {
    const id = this.replacedFor();
    const recipients = this.recipients();
    return id && recipients.length === 1 && recipients[0] === id
      ? this.t('replacedSelection', { name: this.names().get(id) ?? id })
      : '';
  });
  readonly valid = computed(
    () =>
      isValidCreditAllocation(this.credits()) &&
      isValidCreditReason(this.reason()) &&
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
    });
    effect(() => {
      if (!this.ready()) this.confirming.set(false);
    });
    effect(() => {
      this.selected();
      this.credits();
      this.reason();
      this.error.set('');
      this.invalidFields.set(new Set());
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
    this.selected.set(checked ? this.studentIds() : []);
    // With everyone chosen there is nothing left to search: the search is cleared and disabled.
    if (checked) this.query.set('');
  }
  clearSelection(): void {
    if (!this.editable()) return;
    this.selected.set([]);
  }
  /**
   * Chooses one student alone, from their row or their detail, and brings the form into view with
   * the amount ready, so the professor does not search again for the student they were looking at.
   *
   * @param id student to choose; only an active student of the roster can receive credits.
   * @returns whether the student was chosen.
   */
  choose(id: string): boolean {
    if (!this.editable() || !this.students().some(student => student.id === id)) return false;
    // Other chosen students are let go, and the status says so instead of dropping them silently.
    this.replacedFor.set(this.selected().some(selected => selected !== id) ? id : null);
    this.selected.set([id]);
    this.query.set('');
    afterNextRender(
      () => {
        const host = this.host.nativeElement;
        host.scrollIntoView?.({ block: 'start' });
        host.querySelector<HTMLInputElement>('[data-credit-amount] input')?.focus({
          preventScroll: true,
        });
      },
      { injector: this.injector },
    );
    return true;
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
        next: result => {
          if (
            this.destroyRef.destroyed ||
            `${this.scope()?.subjectId}/${this.scope()?.cohortId}` !== identity
          )
            return;
          // The sent values are cleared: the idempotency key is gone after a success, so sending
          // them again would be a new operation, and a repeated top-up would add twice.
          this.selected.set([]);
          this.query.set('');
          this.credits.set('');
          this.reason.set('');
          this.submitted.set(false);
          this.toast.success(this.t('successTitle'), this.successDetail(result));
          this.saved.emit();
        },
        error: (error: unknown) => {
          if (
            this.destroyRef.destroyed ||
            `${this.scope()?.subjectId}/${this.scope()?.cohortId}` !== identity
          )
            return;
          this.invalidFields.set(invalidFieldsOf(error));
          this.error.set(this.commandError(error));
        },
      });
  }
  /**
   * What the service confirmed, with the amounts it answered: one student and their new total, or
   * how many students received the same credits and the total of the operation.
   */
  private successDetail(result: CreditTopUpResult | CreditBulkTopUpResult): string {
    const locale = this.i18n.locale();
    if ('items' in result)
      return this.t('successMany', {
        credits: formatCreditDecimal(result.items[0]?.delta.credits ?? '', locale),
        count: result.items.length,
        total: formatCreditDecimal(result.totalDelta.credits, locale),
      });
    return this.t('successOne', {
      name: this.names().get(result.studentId) ?? '',
      credits: formatCreditDecimal(result.delta.credits, locale),
      total: formatCreditDecimal(result.allocated.credits, locale),
    });
  }
  /**
   * What a rejected or unanswered command says. The extensions of the contract (available credits,
   * seconds to wait) are optional: each sentence is used only when its value came.
   */
  private commandError(error: unknown): string {
    if (error instanceof TimeoutError) return this.t('timeout');
    const body = errorBody(error);
    const available = problemNumber(body, 'availableCredits');
    if (available !== null && isProblem(body, 'budget_exceeded', 'LLM_ALLOCATION_EXCEEDS_BUDGET'))
      return this.t('budgetExceeded', {
        available: formatCreditDecimal(available, this.i18n.locale()),
      });
    // Same key with another payload, or the same operation still running: it stays pending with
    // its key, and a new key is never made up to send it again.
    const message = isProblem(body, 'idempotency_conflict', 'LLM_IDEMPOTENCY_KEY_REUSED')
      ? this.t('idempotencyConflict')
      : userErrorMessage(error, this.i18n);
    const wait = problemNumber(body, 'retryAfter');
    return wait === null ? message : `${message} ${this.t('retryAfter', { seconds: wait })}`;
  }
}

/** Whether a problem body is the given contract error, by its `error` or its `code`. */
function isProblem(body: Record<string, unknown> | null, error: string, code: string): boolean {
  return body?.['error'] === error || body?.['code'] === code;
}

/**
 * A whole number the service added to a problem, as sent: in camelCase once the interceptor
 * converted the body, in snake_case if it did not, or inside `params`. Never computed here.
 */
function problemNumber(body: Record<string, unknown> | null, name: string): string | null {
  if (!body) return null;
  const params = body['params'];
  const candidates = [
    body[name],
    body[name.replace(/[A-Z]/g, letter => '_' + letter.toLowerCase())],
    typeof params === 'object' && params !== null
      ? (params as Record<string, unknown>)[name]
      : undefined,
  ];
  const value = candidates.find(
    (candidate): candidate is string | number =>
      (typeof candidate === 'string' || typeof candidate === 'number') &&
      /^\d+$/.test(String(candidate)),
  );
  return value === undefined ? null : String(value);
}
