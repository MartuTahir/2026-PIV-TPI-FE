import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { GenericNavTabItem } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import { RouteTabsComponent } from '../../../../core/layout/route-tabs/route-tabs.component';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';

/** Sections of the course configuration, relative to `/courses/:cohortId`. */
const SECTIONS = [
  { id: 'course', path: 'settings', label: 'courses.nav.settingsCourse' },
  { id: 'parameters', path: 'settings/parameters', label: 'courses.nav.parameters' },
  { id: 'ai', path: 'ai-consumption/providers', label: 'courses.nav.aiConsumption' },
] as const;

/**
 * The single configuration destination of a course (NAV-20): the course settings and its
 * parameters as sections of one place; the AI tab opens the course AI area.
 */
@Component({
  selector: 'app-cohort-settings-layout-page',
  imports: [RouteTabsComponent, RouterOutlet],
  template: `
    <app-route-tabs [items]="tabs()" [navLabel]="label('courses.nav.settings')" />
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
export class CohortSettingsLayoutPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly facade = inject(CohortContextFacade);
  private readonly permissions = inject(PermissionsService);

  protected readonly tabs = computed((): GenericNavTabItem[] => {
    const cohort = this.facade.cohort();
    const base = `/courses/${encodeURIComponent(cohort?.id ?? '')}`;
    // Each section shows only when its guard would let the member in.
    const shown = (id: string): boolean =>
      id !== 'parameters' || this.permissions.can('configureCohortParameters');
    return SECTIONS.filter(s => shown(s.id)).map(section => ({
      id: section.id,
      label: this.label(section.label),
      href: `${base}/${section.path}`,
    }));
  });

  protected label(key: string): string {
    this.i18n.lang();
    return this.i18n.t(key);
  }
}
