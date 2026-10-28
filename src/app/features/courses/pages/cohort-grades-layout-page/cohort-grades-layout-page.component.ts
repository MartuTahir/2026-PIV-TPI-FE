import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { GenericNavTabItem } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import { RouteTabsComponent } from '../../../../core/layout/route-tabs/route-tabs.component';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';

/** Sections of the course grades, relative to `/courses/:cohortId/grades`. */
const SECTIONS = [
  { id: 'grades', path: '', label: 'courses.routes.grades.title' },
  { id: 'corrections', path: 'corrections', label: 'courses.nav.corrections' },
  { id: 'appeals', path: 'appeals', label: 'courses.routes.gradesAppeals.title' },
] as const;

/**
 * The grades of a course (NAV-22): the gradebook, the correction queue and the appeals, as sections
 * of one place instead of screens reached only from links inside the gradebook.
 */
@Component({
  selector: 'app-cohort-grades-layout-page',
  imports: [RouteTabsComponent, RouterOutlet],
  template: `
    <app-route-tabs [items]="tabs()" [navLabel]="label('courses.nav.grades')" />
    <router-outlet />
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--page-gap);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGradesLayoutPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly facade = inject(CohortContextFacade);
  private readonly permissions = inject(PermissionsService);

  protected readonly tabs = computed((): GenericNavTabItem[] => {
    const base = `/courses/${encodeURIComponent(this.facade.cohort()?.id ?? '')}/grades`;
    // The correction and the appeals are guarded by the same capability as their routes.
    const canCorrect = this.permissions.can('correctAttempts');
    return SECTIONS.filter(s => s.id === 'grades' || canCorrect).map(section => ({
      id: section.id,
      label: this.label(section.label),
      href: section.path ? `${base}/${section.path}` : base,
    }));
  });

  protected label(key: string): string {
    this.i18n.lang();
    return this.i18n.t(key);
  }
}
