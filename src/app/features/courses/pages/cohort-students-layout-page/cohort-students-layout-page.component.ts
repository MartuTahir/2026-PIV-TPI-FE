import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { GenericNavTabItem } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import { RouteTabsComponent } from '../../../../core/layout/route-tabs/route-tabs.component';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';

/** Sections of the course students, relative to `/courses/:cohortId/participants`. */
const SECTIONS = [
  { path: '', label: 'courses.nav.participants' },
  { path: 'invitations', label: 'courses.participants.invitationsTab' },
  { path: 'groups', label: 'courses.nav.groups' },
] as const;

/**
 * The students of a course (NAV-21): the participants, their invitations and the groups they form,
 * as sections of one place, so the page has a single row of tabs.
 */
@Component({
  selector: 'app-cohort-students-layout-page',
  imports: [RouteTabsComponent, RouterOutlet],
  template: `
    <app-route-tabs [items]="tabs()" [navLabel]="label('courses.nav.participants')" />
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
export class CohortStudentsLayoutPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly facade = inject(CohortContextFacade);

  protected readonly tabs = computed((): GenericNavTabItem[] => {
    const base = `/courses/${encodeURIComponent(this.facade.cohort()?.id ?? '')}/participants`;
    return SECTIONS.map(section => ({
      id: section.path || 'participants',
      label: this.label(section.label),
      href: section.path ? `${base}/${section.path}` : base,
    }));
  });

  protected label(key: string): string {
    this.i18n.lang();
    return this.i18n.t(key);
  }
}
