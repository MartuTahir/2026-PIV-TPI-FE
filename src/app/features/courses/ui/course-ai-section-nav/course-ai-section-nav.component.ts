import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { GenericNavTabItem, GenericNavTabLink, GenericNavTabs } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import { CourseAiSettingsComponent } from '../course-ai-settings/course-ai-settings.component';

/** The seven sections of a course's AI area. */
export type CourseAiSection =
  'providers' | 'models' | 'calibration' | 'rubric' | 'golden-set' | 'credits' | 'consumption';

/** Navigates between the course AI sections with links that preserve browser history. */
@Component({
  selector: 'app-course-ai-section-nav',
  imports: [CourseAiSettingsComponent, GenericNavTabs, GenericNavTabLink, RouterLink],
  template: `
    <app-course-ai-settings />
    <generic-nav-tabs [items]="items()" [activeId]="active()" [navLabel]="navLabel()">
      <ng-template genericNavTabLink let-item let-active="active">
        <a
          class="tpi-tab"
          [routerLink]="link(item.id)"
          [queryParams]="query(item.id)"
          [attr.aria-current]="active ? 'page' : null"
        >
          {{ item.label }}
        </a>
      </ng-template>
    </generic-nav-tabs>
  `,
  styleUrl: './course-ai-section-nav.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseAiSectionNavComponent {
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  /** Course cohort whose AI area is shown. */
  readonly cohortId = input.required<string>();
  /** Section on display. */
  readonly active = input.required<CourseAiSection>();
  protected readonly navLabel = computed(() => this.i18n.t('courses.aiSections.label'));
  protected readonly items = computed<GenericNavTabItem[]>(() => {
    const sections: CourseAiSection[] = [
      'providers',
      'models',
      'calibration',
      'rubric',
      'golden-set',
      'credits',
      'consumption',
    ];
    return sections.map(id => ({
      id,
      label: this.i18n.t('courses.aiSections.' + (id === 'golden-set' ? 'goldenSet' : id)),
      href: this.router.serializeUrl(
        this.router.createUrlTree(this.link(id), { queryParams: this.query(id) }),
      ),
    }));
  });
  /** Absolute route for a section. */
  protected link(id: string): string[] {
    const base = ['/courses', this.cohortId(), 'ai-consumption'];
    if (id === 'consumption') return base;
    if (id === 'rubric' || id === 'golden-set') return [...base, 'calibration'];
    return [...base, id];
  }
  /** Query selecting a calibration section, when applicable. */
  protected query(id: string): Record<string, string> | null {
    return ['calibration', 'rubric', 'golden-set'].includes(id) ? { tab: id } : null;
  }
}
