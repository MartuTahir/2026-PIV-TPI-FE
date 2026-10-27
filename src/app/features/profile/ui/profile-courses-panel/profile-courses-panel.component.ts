import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericButton,
  GenericDisclosure,
  GenericEmptyState,
  GenericSpinner,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { StudentEnrollment } from '../../data-access/profile.service';

/**
 * "My active courses" of the student profile, as in the redesign mock: a collapsible
 * panel with one row per enrollment and an "Enter" button that opens the course.
 */
@Component({
  selector: 'app-profile-courses-panel',
  standalone: true,
  imports: [
    GenericButton,
    GenericDisclosure,
    GenericEmptyState,
    GenericSpinner,
    GenericTable,
    GenericTableCell,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-disclosure
      [title]="'profile.student.title' | t"
      [count]="enrollments()?.length"
      [open]="false"
    >
      <p class="lead">{{ 'profile.student.lead' | t }}</p>
      @if (loading()) {
        <generic-spinner size="sm" [label]="'profile.student.loading' | t" />
      } @else if (enrollments()) {
        <generic-table
          [columns]="columns()"
          [rows]="rows()"
          [searchable]="false"
          [emptyMessage]="'profile.student.empty' | t"
        >
          <!-- A real button: the table's own row actions render as plain text links. -->
          <ng-template genericTableCell="enter" let-row>
            <div class="enter-cell">
              <generic-button
                variant="primary"
                size="sm"
                [ariaLabel]="'profile.student.enterCourse' | t: { course: row.course }"
                (click)="onEnter(row)"
              >
                {{ 'profile.student.enter' | t }}
              </generic-button>
            </div>
          </ng-template>
        </generic-table>
      } @else {
        <generic-empty-state
          role="status"
          [title]="'profile.student.errorTitle' | t"
          [description]="'profile.student.errorDescription' | t"
        >
          <generic-button action variant="ghost" size="sm" (click)="retry.emit()">
            {{ 'profile.student.retry' | t }}
          </generic-button>
        </generic-empty-state>
      }
    </generic-disclosure>
  `,
  styleUrl: './profile-courses-panel.component.css',
})
export class ProfileCoursesPanelComponent {
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);

  /** `undefined` while loading is unknown, `null` when the request failed. */
  readonly enrollments = input<StudentEnrollment[] | null | undefined>(undefined);
  readonly loading = input(false);

  /** Emits the cohort id of the course to open. */
  readonly enter = output<string>();

  /** Asks to read the courses again after a failure. */
  readonly retry = output<void>();

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'course', header: this.i18n.t('profile.student.columns.course') },
      { key: 'period', header: this.i18n.t('profile.student.columns.period') },
      { key: 'enter', header: '' },
    ];
  });

  protected readonly rows = computed<GenericTableRow[]>(() =>
    (this.enrollments() ?? []).map(enrollment => ({
      cohortId: enrollment.cohortId,
      course: enrollment.courseBaseName,
      period: `${this.formatCalendarDay(enrollment.startDate)} – ${this.formatCalendarDay(enrollment.endDate)}`,
    })),
  );

  private formatCalendarDay(isoDate: string): string {
    return this.format.date(isoDate, 'UTC');
  }

  protected onEnter(row: GenericTableRow): void {
    this.enter.emit(String(row['cohortId']));
  }
}
