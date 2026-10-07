import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericDisclosure,
  GenericEmptyState,
  GenericSpinner,
  GenericTable,
  GenericTableAction,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { StudentEnrollment } from '../../data-access/profile.service';

/** `yyyy-MM-dd` → `dd/MM/yyyy`, without going through the local time zone. */
function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return year && month && day ? `${day}/${month}/${year}` : isoDate;
}

/**
 * "My active courses" of the student profile, as in the redesign mock: a collapsible
 * panel with one row per enrollment and an "Enter" action that opens the course.
 */
@Component({
  selector: 'app-profile-courses-panel',
  standalone: true,
  imports: [GenericDisclosure, GenericEmptyState, GenericSpinner, GenericTable, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-disclosure
      [title]="'profile.student.title' | t"
      [count]="enrollments()?.length"
      [open]="true"
    >
      <p class="lead">{{ 'profile.student.lead' | t }}</p>
      @if (loading()) {
        <generic-spinner size="sm" [label]="'profile.student.loading' | t" />
      } @else if (enrollments()) {
        <generic-table
          [columns]="columns()"
          [rows]="rows()"
          [actions]="actions()"
          [actionsHeader]="''"
          [searchable]="false"
          [emptyMessage]="'profile.student.empty' | t"
          (actionClick)="onAction($event.row)"
        />
      } @else {
        <generic-empty-state
          [title]="'profile.student.errorTitle' | t"
          [description]="'profile.student.errorDescription' | t"
        />
      }
    </generic-disclosure>
  `,
  styles: `
    :host {
      display: block;
    }

    .lead {
      margin-bottom: 12px;
      font-size: var(--fs-ui);
      color: var(--text-muted);
    }
  `,
})
export class ProfileCoursesPanelComponent {
  private readonly i18n = inject(I18nPort);

  /** `undefined` while loading is unknown, `null` when the request failed. */
  readonly enrollments = input<StudentEnrollment[] | null | undefined>(undefined);
  readonly loading = input(false);

  /** Emits the cohort id of the course to open. */
  readonly enter = output<string>();

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'course', header: this.i18n.t('profile.student.columns.course') },
      { key: 'period', header: this.i18n.t('profile.student.columns.period') },
    ];
  });

  protected readonly actions = computed<GenericTableAction[]>(() => {
    this.i18n.lang();
    return [{ id: 'enter', label: this.i18n.t('profile.student.enter') }];
  });

  protected readonly rows = computed<GenericTableRow[]>(() =>
    (this.enrollments() ?? []).map(enrollment => ({
      cohortId: enrollment.cohortId,
      course: enrollment.courseBaseName,
      period: `${formatDate(enrollment.startDate)} – ${formatDate(enrollment.endDate)}`,
    })),
  );

  protected onAction(row: GenericTableRow): void {
    this.enter.emit(String(row['cohortId']));
  }
}
