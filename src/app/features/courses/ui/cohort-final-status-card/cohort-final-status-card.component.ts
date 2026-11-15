import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  EnrollmentResponse,
  FINAL_ACADEMIC_STATUSES,
  FinalAcademicStatus,
  FinalAcademicStatusItem,
} from '../../data-access/enrollment.models';
import {
  FINAL_ACADEMIC_STATUS_LABEL_KEYS,
  FINAL_ACADEMIC_STATUS_TONES,
  FinalStatusDraft,
  changedFinalStatusItems,
  effectiveFinalStatus,
  fillMissingFinalStatuses,
  isFinalAcademicStatus,
  doneCountKey,
  missingCountKey,
  missingFinalStatusCount,
} from '../../data-access/final-academic-status.models';

/** The text trimmed, or undefined when it is missing or blank. */
function filled(value: string | undefined): string | undefined {
  const text = value?.trim();
  return text?.length ? text : undefined;
}

/** One student row of the card, with what the template needs already resolved. */
interface FinalStatusRow {
  readonly id: string;
  readonly name: string;
  readonly value: string;
  readonly label: string;
  /** Label of the status shown in the header of the row. */
  readonly statusLabel: string;
  readonly tone: 'success' | 'primary' | 'gold' | 'danger' | 'neutral';
  readonly appearance: 'soft' | 'outline';
  /** Whether the status was picked and is not saved yet. */
  readonly unsaved: boolean;
}

/**
 * Final academic status of the validated students of a cohort, which the archive requires on
 * every one of them. The professor picks a status per student (or fills the missing ones at
 * once) and saves; only the changed rows are sent. Presentational: the page reads and saves,
 * and hosts it in a panel that carries the title.
 */
@Component({
  selector: 'app-cohort-final-status-card',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericSegmented,
    GenericSelect,
    GenericSpinner,
    TPipe,
  ],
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

  /** Status the "fill the missing ones" control applies; none until the professor picks one. */
  readonly bulkStatus = signal<string>('');

  readonly statusOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return FINAL_ACADEMIC_STATUSES.map(status => ({
      value: status,
      label: this.i18n.t(FINAL_ACADEMIC_STATUS_LABEL_KEYS[status]),
    }));
  });

  /** The four statuses as buttons of an open row; locked while a save runs. */
  readonly segmentOptions = computed<GenericSegmentedOption[]>(() => {
    const locked = this.saving();
    return this.statusOptions().map(option => ({ ...option, disabled: locked }));
  });

  /** The student whose row is open: one at a time, so the list stays calm. */
  readonly openId = signal<string | null>(null);

  readonly rows = computed<FinalStatusRow[]>(() => {
    this.i18n.lang();
    const draft = this.draft();
    return this.enrollments().map((enrollment, index) => {
      const name = this.studentName(enrollment, index);
      const status = effectiveFinalStatus(enrollment, draft);
      const unsaved =
        !!draft[enrollment.id] && draft[enrollment.id] !== enrollment.finalAcademicStatus;
      return {
        id: enrollment.id,
        name,
        value: status ?? enrollment.finalAcademicStatus ?? '',
        label: this.i18n.t('courses.finalStatus.rowAria', { name }),
        statusLabel: this.statusLabelOf(status, unsaved),
        tone: status ? FINAL_ACADEMIC_STATUS_TONES[status] : 'neutral',
        // The idle state is the outlined neutral badge of the status map; a status is a soft one.
        appearance: status ? 'soft' : 'outline',
        unsaved,
      } satisfies FinalStatusRow;
    });
  });

  readonly total = computed(() => this.enrollments().length);
  readonly missing = computed(() => missingFinalStatusCount(this.enrollments(), this.draft()));
  readonly missingKey = computed(() =>
    missingCountKey('courses.finalStatus.missing', this.missing(), this.total()),
  );
  readonly allSetKey = computed(() => doneCountKey('courses.finalStatus.allSet', this.total()));
  readonly changes = computed(() => changedFinalStatusItems(this.enrollments(), this.draft()));
  readonly saveDisabled = computed(() => this.saving() || this.changes().length === 0);
  readonly fillDisabled = computed(
    () => this.saving() || this.missing() === 0 || !isFinalAcademicStatus(this.bulkStatus()),
  );

  /** Keeps the status picked for one student and folds the row, ready for the next one. */
  choose(enrollmentId: string, value: string): void {
    if (!isFinalAcademicStatus(value)) return;
    this.draft.update(draft => ({ ...draft, [enrollmentId]: value }));
    this.openId.set(null);
  }

  /** Opens a row, or folds it; opening one folds the one that was open. */
  setOpen(enrollmentId: string, open: boolean): void {
    this.openId.update(current =>
      open ? enrollmentId : current === enrollmentId ? null : current,
    );
  }

  /** Gives the bulk status to every student still without one. */
  fillMissing(): void {
    const status = this.bulkStatus();
    if (!isFinalAcademicStatus(status)) return;
    this.draft.update(draft => fillMissingFinalStatuses(this.enrollments(), draft, status));
  }

  /** Drops every choice that was not saved, e.g. when the professor leaves the panel on purpose. */
  discard(): void {
    this.draft.set({});
    this.openId.set(null);
  }

  /** Sends the changed rows to the page. */
  submit(): void {
    const items = this.changes();
    if (items.length > 0 && !this.saveDisabled()) this.save.emit(items);
  }

  /** Label of the badge: the status, marked when it was picked and not saved yet; "not set" without one. */
  private statusLabelOf(status: FinalAcademicStatus | null, unsaved: boolean): string {
    if (!status) return this.i18n.t('courses.finalStatus.notSet');
    const label = this.i18n.t(FINAL_ACADEMIC_STATUS_LABEL_KEYS[status]);
    return unsaved ? this.i18n.t('courses.finalStatus.statusUnsaved', { status: label }) : label;
  }

  /**
   * How the row names the student: the institutional email, else the legajo. The enrollment never
   * carries the name (that lives in the users service).
   */
  private studentName(enrollment: EnrollmentResponse, index: number): string {
    return (
      filled(enrollment.institutionalEmail) ??
      filled(enrollment.studentNumber) ??
      this.i18n.t('courses.finalStatus.unnamedStudent', { n: index + 1 })
    );
  }
}
