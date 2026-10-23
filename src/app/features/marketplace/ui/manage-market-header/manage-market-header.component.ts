import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericNavTabItem, GenericNavTabLink, GenericNavTabs } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  CourseSwitcherComponent,
  SwitchableCourse,
} from '../../../../shared/ui/course-switcher/course-switcher.component';

/** A section of the professor's course market, under `/marketplace/manage/:courseId`. */
export type ManageMarketSection = 'store' | 'goals' | 'auctions' | 'analysis';

/** Path segment of each section; the store is the course root. */
export const MANAGE_MARKET_SECTION_PATHS: Readonly<Record<ManageMarketSection, string>> = {
  store: '',
  goals: 'goals',
  auctions: 'auctions',
  analysis: 'sales',
};

const SECTIONS: readonly ManageMarketSection[] = ['store', 'goals', 'auctions', 'analysis'];

/**
 * Header of the professor's course market: the course switcher, the page heading (read only by
 * assistive technology, as in the student market) and one tab per section. The tabs are links:
 * each section is its own route.
 */
@Component({
  selector: 'app-manage-market-header',
  imports: [CourseSwitcherComponent, GenericNavTabLink, GenericNavTabs, RouterLink, TPipe],
  template: `
    <header class="head">
      <p class="eyebrow">{{ 'marketplace.professor.nav.eyebrow' | t }}</p>
      <div class="tools">
        @if (!coursesLoading()) {
          <app-course-switcher
            [courses]="courses()"
            [courseId]="courseId()"
            [currentName]="displayName()"
            (courseChange)="pickCourse($event)"
          />
        }
      </div>
    </header>
    <h1 class="tpi-sr-only">{{ heading() }}</h1>
    <generic-nav-tabs
      [items]="items()"
      [activeId]="section()"
      [navLabel]="'marketplace.professor.nav.aria' | t"
    >
      <ng-template genericNavTabLink let-item let-active="active">
        <a class="tpi-tab" [routerLink]="item.href" [attr.aria-current]="active ? 'page' : null">
          {{ item.label }}
        </a>
      </ng-template>
    </generic-nav-tabs>
  `,
  styleUrl: './manage-market-header.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManageMarketHeaderComponent {
  private readonly i18n = inject(I18nPort);

  readonly courseId = input.required<string>();
  /** Name of the course in view; `null` while it loads. */
  readonly courseName = input<string | null>(null);
  readonly section = input.required<ManageMarketSection>();
  /** Every course the professor teaches, the current one included. */
  readonly courses = input<readonly SwitchableCourse[]>([]);
  /** True while the courses load; the switcher waits for them so it does not jump. */
  readonly coursesLoading = input(false);

  /** Id of the course the professor picked; never the current one. */
  readonly courseChange = output<string>();

  protected readonly displayName = computed(() => {
    this.i18n.lang();
    return (
      this.courseName() ??
      this.courses().find(course => course.id === this.courseId())?.name ??
      this.i18n.t('marketplace.misc.header.course')
    );
  });

  protected readonly heading = computed(() => {
    this.i18n.lang();
    return `${this.i18n.t(`marketplace.professor.nav.${this.section()}`)} · ${this.displayName()}`;
  });

  protected readonly items = computed<GenericNavTabItem[]>(() => {
    this.i18n.lang();
    // RouterLink encodes the URL itself; encoding the id here too would double it.
    const base = `/marketplace/manage/${this.courseId()}`;
    return SECTIONS.map(section => {
      const path = MANAGE_MARKET_SECTION_PATHS[section];
      return {
        id: section,
        label: this.i18n.t(`marketplace.professor.nav.${section}`),
        href: path ? `${base}/${path}` : base,
      };
    });
  });

  protected pickCourse(id: string): void {
    this.courseChange.emit(id);
  }
}
