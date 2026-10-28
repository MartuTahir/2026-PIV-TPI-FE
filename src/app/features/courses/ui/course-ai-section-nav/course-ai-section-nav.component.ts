import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { GenericNavTabItem, GenericNavTabLink, GenericNavTabs } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';

/** The two sibling sections of a course's AI area. */
export type CourseAiSection = 'consumption' | 'credits';

/**
 * Switches between AI Consumption and Credits of one course. Each section is its own route, so the
 * tabs are real links: deep links keep working and the browser history follows the sections.
 */
@Component({
  selector: 'app-course-ai-section-nav',
  imports: [GenericNavTabs, GenericNavTabLink, RouterLink],
  template: `
    <generic-nav-tabs [items]="items()" [activeId]="active()" [navLabel]="navLabel()">
      <!-- The kit asks the link template for its own tab class and aria-current. -->
      <ng-template genericNavTabLink let-item let-active="active">
        <a
          class="tpi-tab"
          [routerLink]="link(item.id)"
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
  protected readonly items = computed<GenericNavTabItem[]>(() =>
    (['consumption', 'credits'] as const).map(id => ({
      id,
      label: this.i18n.t('courses.aiSections.' + id),
      href: this.router.serializeUrl(this.router.createUrlTree(this.link(id))),
    })),
  );

  /** Absolute route of a section: the tabs are rendered outside each section's own route. */
  protected link(id: string): string[] {
    const base = ['/courses', this.cohortId(), 'settings', 'ai-consumption'];
    return id === 'credits' ? [...base, 'credits'] : base;
  }
}
