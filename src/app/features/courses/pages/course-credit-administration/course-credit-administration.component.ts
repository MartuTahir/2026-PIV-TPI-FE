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
  GenericCombobox,
  GenericCallout,
  GenericConfirmModal,
  GenericInput,
  GenericSectionCard,
  GenericSelect,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { errorBody, userErrorMessage } from '../../../../core/http/user-error-message';
import { ApiError } from '../../../../core/models/problem-details.model';
import type { CourseCreditQuery } from '../../data-access/course-ai-credit.models';
import {
  CourseCreditCommandsService,
  type CourseCreditCommand,
  isValidCreditAllocation,
} from '../../data-access/course-credit-commands.service';

/** Course administration uses credits end to end; no client-side monetary conversion. */
@Component({
  selector: 'app-course-credit-administration',
  imports: [
    TPipe,
    GenericButton,
    GenericCombobox,
    GenericCallout,
    GenericConfirmModal,
    GenericInput,
    GenericSectionCard,
    GenericSelect,
  ],
  templateUrl: './course-credit-administration.component.html',
  styleUrl: './course-credit-administration.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseCreditAdministrationComponent {
  readonly scope = input<CourseCreditQuery>();
  readonly students = input<readonly { id: string; name: string }[]>([]);
  readonly canWrite = input(false);
  readonly rosterComplete = input(false);
  readonly saved = output<void>();
  readonly i18n = inject(I18nPort);
  private readonly commands = inject(CourseCreditCommandsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reviewed = signal<CourseCreditCommand | null>(null);
  readonly enabled = this.commands.enabled;
  readonly target = signal('');
  readonly mode = signal('allocation');
  readonly credits = signal('');
  readonly reason = signal('');
  readonly submitted = signal(false);
  readonly confirming = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly success = signal(false);
  readonly invalidFields = signal<ReadonlySet<string>>(new Set());
  readonly amountError = computed(() =>
    this.invalidFields().has('credits')
      ? this.t('fieldInvalid')
      : this.submitted() && !isValidCreditAllocation(this.credits())
        ? this.t('invalidCredits')
        : '',
  );
  readonly reasonError = computed(() =>
    this.invalidFields().has('reason')
      ? this.t('fieldInvalid')
      : this.submitted() && !this.reason().trim()
        ? this.t('reasonRequired')
        : '',
  );
  readonly recipientError = computed(() =>
    ['student', 'student_id', 'student_ids', 'studentId', 'studentIds'].some(field =>
      this.invalidFields().has(field),
    )
      ? this.t('fieldInvalid')
      : this.submitted() && !this.recipients().length
        ? this.t('recipientRequired')
        : '',
  );
  readonly recipientOptions = computed(() => [
    { value: '*', label: this.t('all') },
    ...this.students().map(student => ({ value: student.id, label: student.name })),
  ]);
  readonly modeOptions = computed(() => [
    { value: 'allocation', label: this.t('allocation') },
    { value: 'topUp', label: this.t('topUp') },
  ]);
  readonly recipients = computed(() =>
    this.target() === '*'
      ? this.students().map(student => student.id)
      : this.students()
          .filter(student => student.id === this.target())
          .map(student => student.id),
  );
  readonly valid = computed(
    () =>
      isValidCreditAllocation(this.credits()) &&
      !!this.reason().trim() &&
      this.recipients().length > 0 &&
      (this.mode() === 'allocation' ||
        (this.mode() === 'topUp' && this.target() !== '*' && this.recipients().length === 1)),
  );
  readonly ready = computed(
    () => this.canWrite() && this.rosterComplete() && !!this.scope() && !this.saving(),
  );
  readonly confirmation = computed(() =>
    this.t(this.mode() === 'topUp' ? 'confirmTopUp' : 'confirmAllocation', {
      credits: this.credits(),
      count: this.recipients().length,
    }),
  );
  constructor() {
    effect(() => {
      const scope = this.scope();
      if (!scope) return;
      this.target.set('');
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
      this.target();
      this.mode();
      this.credits();
      this.reason();
      this.error.set('');
      this.invalidFields.set(new Set());
      this.success.set(false);
    });
  }
  t(key: string, params?: Record<string, string | number>): string {
    return this.i18n.t('courseAiCredits.administration.' + key, params);
  }
  review(): void {
    this.submitted.set(true);
    if (this.ready() && this.valid() && this.enabled) {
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
          mode: this.mode() === 'topUp' ? 'topUp' : 'allocation',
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
      !this.enabled ||
      !this.ready() ||
      !this.valid() ||
      JSON.stringify(command) !== JSON.stringify(this.currentCommand())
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
          this.error.set(userErrorMessage(error, this.i18n));
        },
      });
  }
}
