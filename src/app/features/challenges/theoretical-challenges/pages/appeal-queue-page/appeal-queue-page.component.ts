import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericInput,
  GenericRadioGroup,
  GenericSpinner,
  GenericSubtitle,
  GenericTextarea,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { focusFirstInvalid } from '../../../../../core/forms';
import { errorCode, errorStatus } from '../../../../../core/http';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { AppealQueueService } from '../../data-access/appeal-queue.service';
import {
  AppealDecision,
  MAX_APPEAL_RESPONSE_LENGTH,
  MIN_APPEAL_RESPONSE_LENGTH,
  PendingAppeal,
  ResolveAppealRequest,
} from '../../data-access/appeal.models';
import { gradeError, typedCents } from '../../data-access/grade-input';
import { formatInScale, toStoredCents } from '../../data-access/grade-scale';
import {
  StatementTextPipe,
  StatementViewComponent,
} from '../../ui/statement-view/statement-view.component';
import { TheoryNavComponent } from '../../ui/theory-nav/theory-nav.component';

/** The errors of the form of one appeal, by field. */
interface AppealFormErrors {
  decision?: string;
  points?: string;
  response?: string;
}

/**
 * Validates the answer a professor gives when resolving an appeal (HU122): from 5 to 2000
 * characters once the edge spaces are out, counted in Unicode code points like the back.
 * @param i18n translation port, read in the active language
 * @param response what the professor typed
 * @returns the error message, or null when it can be sent
 */
export const appealResponseError = (
  i18n: I18nPort,
  response: string | null | undefined,
): string | null => {
  const length = [...(response ?? '').trim()].length;
  if (length === 0) {
    return i18n.t('teacherAppeals.validation.responseRequired');
  }
  if (length < MIN_APPEAL_RESPONSE_LENGTH) {
    return i18n.t('teacherAppeals.validation.responseTooShort', {
      min: MIN_APPEAL_RESPONSE_LENGTH,
    });
  }
  return length > MAX_APPEAL_RESPONSE_LENGTH
    ? i18n.t('teacherAppeals.validation.responseTooLong', { max: MAX_APPEAL_RESPONSE_LENGTH })
    : null;
};

/**
 * The professor's appeals (HU122): the grades that students asked to review, oldest first. Each
 * one shows the question, the answer, the appealed grade and the student's reason, and is
 * resolved by keeping the grade or changing it, always with an answer for the student. The list
 * is anonymous (HU56): it never shows who appealed.
 */
@Component({
  selector: 'app-appeal-queue-page',
  imports: [
    StatementTextPipe,
    StatementViewComponent,
    TheoryNavComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericInput,
    GenericRadioGroup,
    GenericSpinner,
    GenericSubtitle,
    GenericTextarea,
    GenericTitle,
    TPipe,
  ],
  templateUrl: './appeal-queue-page.component.html',
  styleUrl: './appeal-queue-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppealQueuePageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly service = inject(AppealQueueService);

  /**
   * The theoretical challenges menu. The course gradebook mounts this page inside the course
   * and turns it off through route data, like the correction queue. A route without that data
   * binds `undefined`, which still shows it.
   */
  readonly showTheoryNav = input(true, {
    transform: (value: boolean | undefined): boolean => value !== false,
  });

  protected readonly pending = this.service.pending;
  protected readonly items = computed(() => this.pending.value() ?? []);

  protected readonly countLabel = computed(() => {
    this.i18n.lang();
    const count = this.items().length;
    return count === 1
      ? this.i18n.t('teacherAppeals.countOne')
      : this.i18n.t('teacherAppeals.countMany', { count });
  });

  /** What the professor chose for each appeal. */
  protected readonly decisions = signal<Record<string, string>>({});
  /** The new grade typed for each appeal, in the content's scale. */
  protected readonly typed = signal<Record<string, string>>({});
  /** The answer for the student, for each appeal. */
  protected readonly responses = signal<Record<string, string>>({});
  protected readonly errors = signal<Record<string, AppealFormErrors>>({});

  /** The appeal being resolved, if any. */
  protected readonly resolving = signal<string | null>(null);
  /** The confirmation of the last resolved appeal, as the i18n key. */
  protected readonly notice = signal<string | null>(null);
  /** The last resolution failed in a way that is not the professor's to fix. */
  protected readonly failed = signal(false);
  /** Another professor resolved it meanwhile. */
  protected readonly stale = signal(false);

  protected readonly decisionOptions = computed(() => {
    this.i18n.lang();
    return [
      { value: 'UPHELD', label: this.i18n.t('teacherAppeals.upheld') },
      { value: 'MODIFIED', label: this.i18n.t('teacherAppeals.modified') },
    ];
  });

  protected readonly minResponse = MIN_APPEAL_RESPONSE_LENGTH;
  protected readonly maxResponse = MAX_APPEAL_RESPONSE_LENGTH;

  protected maxOf(appeal: PendingAppeal): string {
    return formatInScale(appeal.points, appeal.gradeScale, this.i18n.locale());
  }

  protected appealedOf(appeal: PendingAppeal): string {
    return formatInScale(appeal.previousPoints, appeal.gradeScale, this.i18n.locale());
  }

  protected errorsOf(appealId: string): AppealFormErrors {
    return this.errors()[appealId] ?? {};
  }

  protected decide(appealId: string, value: string | undefined): void {
    this.decisions.update(all => ({ ...all, [appealId]: value ?? '' }));
    this.setErrors(appealId, { ...this.errorsOf(appealId), decision: undefined });
  }

  protected typePoints(appealId: string, value: string): void {
    this.typed.update(all => ({ ...all, [appealId]: value }));
    this.setErrors(appealId, { ...this.errorsOf(appealId), points: undefined });
  }

  protected typeResponse(appealId: string, value: string): void {
    this.responses.update(all => ({ ...all, [appealId]: value }));
    this.setErrors(appealId, { ...this.errorsOf(appealId), response: undefined });
  }

  /**
   * Validates and sends the resolution of one appeal.
   * @param appeal the appeal to resolve
   */
  protected resolve(appeal: PendingAppeal): void {
    const id = appeal.appealId;
    const decision = this.decisions()[id];
    const errors: AppealFormErrors = {};
    if (decision !== 'UPHELD' && decision !== 'MODIFIED') {
      errors.decision = this.i18n.t('teacherAppeals.validation.decisionRequired');
    }
    const typed = this.typed()[id] ?? '';
    if (decision === 'MODIFIED') {
      errors.points = gradeError(this.i18n, typed, appeal) ?? undefined;
    }
    errors.response = appealResponseError(this.i18n, this.responses()[id]) ?? undefined;

    if (errors.decision || errors.points || errors.response) {
      this.setErrors(id, errors);
      focusFirstInvalid(this.host.nativeElement, this.injector);
      return;
    }

    const request: ResolveAppealRequest = {
      decision: decision as AppealDecision,
      teacherResponse: (this.responses()[id] ?? '').trim(),
      ...(decision === 'MODIFIED'
        ? { points: toStoredCents(typedCents(typed), appeal.gradeScale) / 100 }
        : {}),
    };
    this.resolving.set(id);
    this.notice.set(null);
    this.failed.set(false);
    this.stale.set(false);
    this.service.resolve(id, request).subscribe({
      next: resolved => {
        this.resolving.set(null);
        this.notice.set(
          resolved.status === 'MODIFIED'
            ? 'teacherAppeals.resolvedModified'
            : 'teacherAppeals.resolvedUpheld',
        );
        this.forget(id);
        this.service.reload();
      },
      error: (error: unknown) => {
        this.resolving.set(null);
        // Only these two mean "it left the queue". Another 409 (e.g. the correction deadline of
        // the re-grade passed) leaves the appeal pending, so it reads as a failure to retry.
        if (errorCode(error) === 'THEORY_APPEAL_ALREADY_RESOLVED' || errorStatus(error) === 404) {
          this.stale.set(true);
          this.forget(id);
          this.service.reload();
          return;
        }
        this.failed.set(true);
      },
    });
  }

  private forget(appealId: string): void {
    const without = <T>(all: Record<string, T>): Record<string, T> => {
      const { [appealId]: _gone, ...rest } = all;
      return rest;
    };
    this.decisions.update(without);
    this.typed.update(without);
    this.responses.update(without);
    this.errors.update(without);
  }

  private setErrors(appealId: string, errors: AppealFormErrors): void {
    this.errors.update(all => ({ ...all, [appealId]: errors }));
  }
}
