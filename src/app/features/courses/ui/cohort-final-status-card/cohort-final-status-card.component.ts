import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericIcon,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  EnrollmentResponse,
  FINAL_ACADEMIC_STATUSES,
  FinalAcademicStatusItem,
} from '../../data-access/enrollment.models';
import {
  FINAL_ACADEMIC_STATUS_LABEL_KEYS,
  FinalStatusDraft,
  changedFinalStatusItems,
  effectiveFinalStatus,
  fillMissingFinalStatuses,
  isFinalAcademicStatus,
  missingFinalStatusCount,
} from '../../data-access/final-academic-status.models';

/** One student row of the card, with what the template needs already resolved. */
interface FinalStatusRow {
  readonly id: string;
  readonly name: string;
  readonly value: string;
  readonly label: string;
}

/**
 * Final academic status of the validated students of a cohort, which the archive requires on
 * every one of them. The professor picks a status per student (or fills the missing ones at
 * once) and saves; only the changed rows are sent. Presentational: the page reads and saves.
 */
@Component({
  selector: 'app-cohort-final-status-card',
  standalone: true,
  imports: [GenericButton, GenericCallout, GenericIcon, GenericSelect, GenericSpinner, TPipe],
  templateUrl: './cohort-final-status-card.component.html',
  styleUrl: './cohort-final-status-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortFinalStatusCardComponent {
  private readonly i18n = inject(I18nPort);

  /** Active validated enrollments of the cohort. */
  readonly enrollments = input<readonly EnrollmentResponse[]>([]);
  /** Whether the enrollments are being read. */
  readonly loading = input(false);
  /** Why the enrollments could not be read; empty when they were. */
  readonly loadError = input('');
  /** Whether the user can set statuses: an ACTIVE cohort and write access. */
  readonly canEdit = input(false);
  /** Whether a save is in flight. */
  readonly saving = input(false);
  /** Why the last save failed; empty otherwise. */
  readonly saveError = input('');

  /** Asks the page to save these statuses. */
  readonly save = output<FinalAcademicStatusItem[]>();
  /** Asks the page to read the enrollments again. */
  readonly retry = output<void>();

  /** Statuses chosen and not saved yet; a new list from the server clears them. */
  readonly draft = linkedSignal<readonly EnrollmentResponse[], FinalStatusDraft>({
    source: this.enrollments,
    computation: () => ({}),
  });

  /** Status the "fill the missing ones" control applies. */
  readonly bulkStatus = signal<string>('REGULAR');

  readonly statusOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return FINAL_ACADEMIC_STATUSES.map(status => ({
      value: status,
      label: this.i18n.t(FINAL_ACADEMIC_STATUS_LABEL_KEYS[status]),
    }));
  });

  readonly rows = computed<FinalStatusRow[]>(() => {
    this.i18n.lang();
    const draft = this.draft();
    return this.enrollments().map((enrollment, index) => {
      const name = this.studentName(enrollment, index);
      return {
        id: enrollment.id,
        name,
        value: effectiveFinalStatus(enrollment, draft) ?? enrollment.finalAcademicStatus ?? '',
        label: this.i18n.t('courses.finalStatus.rowAria', { name }),
      };
    });
  });

  readonly total = computed(() => this.enrollments().length);
  readonly missing = computed(() => missingFinalStatusCount(this.enrollments(), this.draft()));
  readonly changes = computed(() => changedFinalStatusItems(this.enrollments(), this.draft()));
  readonly saveDisabled = computed(
    () => !this.canEdit() || this.saving() || this.changes().length === 0,
  );
  readonly fillDisabled = computed(() => !this.canEdit() || this.saving() || this.missing() === 0);

  /** Keeps the status picked for one student. */
  choose(enrollmentId: string, value: string): void {
    if (!isFinalAcademicStatus(value)) return;
    this.draft.update(draft => ({ ...draft, [enrollmentId]: value }));
  }

  /** Gives the bulk status to every student still without one. */
  fillMissing(): void {
    const status = this.bulkStatus();
    if (!isFinalAcademicStatus(status)) return;
    this.draft.update(draft => fillMissingFinalStatuses(this.enrollments(), draft, status));
  }

  /** Sends the changed rows to the page. */
  submit(): void {
    const items = this.changes();
    if (items.length > 0 && !this.saveDisabled()) this.save.emit(items);
  }

  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  /** Brings the card into view and moves the focus to its title, from the archive refusal. */
  reveal(): void {
    const heading = this.heading()?.nativeElement;
    heading?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    heading?.focus();
  }

  /**
   * How the row names the student: the enrollment carries the legajo and the institutional
   * email, never the name (that lives in the users service).
   */
  private studentName(enrollment: EnrollmentResponse, index: number): string {
    const parts = [enrollment.studentNumber, enrollment.institutionalEmail].filter(
      (part): part is string => !!part?.trim(),
    );
    return parts.length > 0
      ? parts.join(' · ')
      : this.i18n.t('courses.finalStatus.unnamedStudent', { n: index + 1 });
  }
}
