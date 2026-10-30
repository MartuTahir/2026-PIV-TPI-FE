import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { GenericButtonStyle, GenericListItem, GenericSectionCard } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
} from '../../../../core/organization/organization-route.util';
import { AttendanceProgress, GradeProgress } from '../../data-access/student-progress.view';

/** Blocks beside the course content: the student's summary and the links to the rest. */
@Component({
  selector: 'app-course-side-blocks',
  standalone: true,
  imports: [GenericButtonStyle, GenericListItem, GenericSectionCard, RouterLink, TPipe],
  templateUrl: './course-side-blocks.component.html',
  styleUrl: './course-side-blocks.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseSideBlocksComponent {
  readonly courseId = input.required<string>();
  readonly attendance = input<AttendanceProgress | null>(null);
  readonly grade = input<GradeProgress | null>(null);

  private readonly i18n = inject(I18nPort);
  private readonly prefix = organizationPathPrefix(inject(Router).url);

  /** Only what its source answered: a source that failed leaves its rows out. */
  protected readonly summary = computed(() => {
    const items: { label: string; value: string | number }[] = [];
    const percent = this.attendance()?.percent;
    if (percent !== null && percent !== undefined) {
      items.push({
        label: this.i18n.t('courses.studentOverview.attendance'),
        value: `${percent}%`,
      });
    }
    const grade = this.grade();
    if (grade) {
      items.push(
        {
          label: this.i18n.t('courses.studentOverview.approved'),
          value: this.i18n.t('courses.studentOverview.approvedValue', {
            passed: grade.passed,
            total: grade.challenges.length,
          }),
        },
        {
          label: this.i18n.t('courses.studentOverview.pending'),
          value: grade.pendingCorrection,
        },
      );
    }
    return items;
  });

  protected readonly progressPath = computed(() =>
    this.path(`/courses/${this.courseId()}/progress`),
  );
  /** The course map is Adventure Mode. */
  protected readonly mapPath = computed(() => this.path(`/roadmap/play/${this.courseId()}`));
  protected readonly backpackPath = computed(() =>
    this.path(`/courses/${this.courseId()}/market/inventory/equipment`),
  );
  protected readonly badgesPath = computed(() => this.path(`/roadmap/badges/${this.courseId()}`));

  private path(path: string): string {
    return scopeOrganizationPath(this.prefix, path);
  }
}
