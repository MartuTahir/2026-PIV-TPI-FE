import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericDataItem,
  GenericDataList,
  GenericDrawer,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
} from '../../../../../../core/organization/organization-route.util';
import { AcademicCourseRow } from '../../data-access/academic-summary.models';

@Component({
  selector: 'app-academic-course-detail-drawer',
  standalone: true,
  imports: [
    GenericDrawer,
    GenericDataList,
    GenericCallout,
    GenericButton,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './academic-course-detail-drawer.component.html',
  styleUrl: './academic-course-detail-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AcademicCourseDetailDrawerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);

  readonly course = input<AcademicCourseRow | null>(null);
  readonly open = model(false);

  protected readonly drawerTitle = computed(() => {
    return this.course()?.courseName ?? this.i18n.t('admin.academicSummary.drawer.title');
  });

  protected readonly detailItems = computed<GenericDataItem[]>(() => {
    const c = this.course();
    if (!c) return [];

    return [
      {
        label: this.i18n.t('admin.academicSummary.table.course'),
        value: c.courseName,
      },
      {
        label: this.i18n.t('admin.academicSummary.drawer.activeStudents'),
        value: c.activeStudents ?? null,
      },
      {
        label: this.i18n.t('admin.academicSummary.drawer.approvalRate'),
        value: c.approvalRate !== null ? `${c.approvalRate}%` : null,
      },
      {
        label: this.i18n.t('admin.academicSummary.drawer.failureRate'),
        value: c.failureRate !== null ? `${c.failureRate}%` : null,
      },
      {
        label: this.i18n.t('admin.academicSummary.drawer.promotionRate'),
        value: c.promotionRate !== null ? `${c.promotionRate}%` : null,
      },
      {
        label: this.i18n.t('admin.academicSummary.drawer.dropoutRate'),
        value: c.dropoutRate !== null ? `${c.dropoutRate}%` : null,
      },
      {
        label: this.i18n.t('admin.academicSummary.drawer.lateSubmissions'),
        value: c.lateSubmissions ?? null,
      },
    ];
  });

  protected goToCohort(): void {
    const c = this.course();
    if (!c) return;
    const prefix = organizationPathPrefix(this.router.url);
    const targetPath = scopeOrganizationPath(prefix, `/courses/${c.courseId}`);
    this.open.set(false);
    void this.router.navigateByUrl(targetPath);
  }
}
