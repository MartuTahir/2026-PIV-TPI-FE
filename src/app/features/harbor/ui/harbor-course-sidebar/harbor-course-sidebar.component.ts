import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericSpinner,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { SECTIONS_PAGE_SIZE, SectionResponse } from '../../../courses/data-access/section.models';
import { SectionsService } from '../../../courses/data-access/sections.service';
import { SectionResourcesContainerComponent } from '../../../courses/pages/cohort-general-page/section-resources-container.component';

/** Right dock of the harbor: the real sections of one cohort with their contents. */
@Component({
  selector: 'app-harbor-course-sidebar',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericSpinner,
    GenericText,
    GenericTitle,
    SectionResourcesContainerComponent,
    TPipe,
  ],
  template: `
    <aside
      class="harbor-sidebar"
      [class.is-hidden]="editorHidden()"
      [class.is-mobile-collapsed]="!mobileExpanded()"
      role="region"
      [attr.aria-label]="'courses.harbor.sidebar.aria' | t"
      [attr.aria-hidden]="editorHidden()"
      [attr.inert]="editorHidden() ? '' : null"
    >
      <header class="sidebar-head">
        <button
          genericButton
          variant="quiet"
          type="button"
          class="sidebar-mobile-handle"
          (click)="toggleMobileDrawer()"
          [attr.aria-expanded]="mobileExpanded()"
          [attr.aria-label]="
            (mobileExpanded()
              ? 'courses.harbor.sidebar.collapseDrawer'
              : 'courses.harbor.sidebar.expandDrawer'
            ) | t
          "
        >
          <span class="sidebar-handle-bar" aria-hidden="true"></span>
        </button>
        <div class="sidebar-toprow">
          <div class="sidebar-badges">
            <generic-badge tone="gold" size="sm">
              {{ 'courses.harbor.sidebar.badge' | t }}
            </generic-badge>
            <generic-badge tone="neutral" size="sm">
              @if (sections().length === 1) {
                {{ 'courses.harbor.sidebar.islandsOne' | t }}
              } @else {
                {{ 'courses.harbor.sidebar.islandsMany' | t: { count: sections().length } }}
              }
            </generic-badge>
          </div>
          <button
            genericButton
            variant="quiet"
            type="button"
            class="sidebar-mobile-toggle"
            (click)="toggleMobileDrawer()"
            [attr.aria-expanded]="mobileExpanded()"
            [attr.aria-label]="
              (mobileExpanded()
                ? 'courses.harbor.sidebar.collapseDrawer'
                : 'courses.harbor.sidebar.expandDrawer'
              ) | t
            "
          >
            <span
              class="sidebar-toggle-chevron"
              [class.is-open]="mobileExpanded()"
              aria-hidden="true"
            >
              ▲
            </span>
          </button>
        </div>
        <div class="sidebar-titles">
          <generic-title [level]="2">{{ 'courses.harbor.sidebar.title' | t }}</generic-title>
          <generic-text [muted]="true">
            @if (cohortName()) {
              {{ cohortName() }}
            } @else {
              {{ 'courses.harbor.sidebar.subtitle' | t }}
            }
          </generic-text>
        </div>
      </header>

      <div class="sidebar-body">
        @if (sectionsResource.isLoading()) {
          <div class="sidebar-state">
            <generic-spinner [label]="'courses.harbor.sidebar.loading' | t" />
          </div>
        } @else if (sectionsResource.error()) {
          <div class="sidebar-state">
            <generic-callout tone="danger" [title]="'courses.harbor.sidebar.loadErrorTitle' | t">
              <p>{{ 'courses.harbor.sidebar.loadErrorBody' | t }}</p>
              <generic-button action variant="ghost" size="sm" (click)="sectionsResource.reload()">
                {{ 'courses.harbor.sidebar.retry' | t }}
              </generic-button>
            </generic-callout>
          </div>
        } @else if (sections().length === 0) {
          <div class="sidebar-state">
            <generic-empty-state
              [title]="'courses.harbor.sidebar.emptyTitle' | t"
              [description]="'courses.harbor.sidebar.emptyDescription' | t"
            />
          </div>
        } @else {
          <ul class="section-list">
            @for (section of sections(); track section.id) {
              <li>
                <generic-card padding="sm">
                  <article class="section-card">
                    <h3 class="section-heading">
                      <button
                        genericButton
                        variant="quiet"
                        type="button"
                        class="section-toggle"
                        (click)="toggleSection(section.id)"
                        [attr.aria-expanded]="openSectionId() === section.id"
                        [attr.aria-controls]="'section-content-' + section.id"
                      >
                        <span class="section-title-wrap">
                          <span
                            class="section-toggle-chevron"
                            [class.is-open]="openSectionId() === section.id"
                            aria-hidden="true"
                          >
                            ▶
                          </span>
                          <span class="section-title">{{ section.title }}</span>
                        </span>
                        <generic-badge [tone]="section.isVisible ? 'success' : 'neutral'" size="sm">
                          {{
                            (section.isVisible
                              ? 'courses.visibility.visible'
                              : 'courses.visibility.hidden'
                            ) | t
                          }}
                        </generic-badge>
                      </button>
                    </h3>

                    @if (openSectionId() === section.id) {
                      <div [id]="'section-content-' + section.id" class="section-content">
                        <p class="section-description">
                          @if (section.description) {
                            {{ section.description }}
                          } @else {
                            {{ 'courses.harbor.sidebar.noDescription' | t }}
                          }
                        </p>
                        <app-section-resources-container
                          [courseCohortId]="cohortId()"
                          [courseSectionId]="section.id"
                          [sectionTitle]="section.title"
                        />
                        <div class="section-actions">
                          <generic-button variant="ghost" size="sm" (click)="openCourse(section)">
                            {{ 'courses.harbor.sidebar.openCourse' | t }}
                          </generic-button>
                          <generic-button
                            variant="primary"
                            size="sm"
                            (click)="openRoadmap(section)"
                          >
                            {{ 'courses.harbor.sidebar.openRoadmap' | t }}
                          </generic-button>
                        </div>
                      </div>
                    }
                  </article>
                </generic-card>
              </li>
            }
          </ul>
        }
      </div>

      <footer class="sidebar-foot">
        <generic-text [muted]="true">{{ 'courses.harbor.sidebar.footer' | t }}</generic-text>
      </footer>
    </aside>
  `,
  styles: `
    :host {
      /* ui-kit#11: responsive bottom-drawer elevation shadow for mobile docked harbor sidebar */
      --harbor-drawer-shadow: 0 -4px 20px rgb(0 0 0 / 25%);
    }
    .harbor-sidebar {
      display: flex;
      flex-direction: column;
      height: 100%;
      background: var(--tpi-surface);
      border-left: var(--border-width) solid var(--tpi-border);
      transition: transform 0.3s ease-out;
    }
    .harbor-sidebar.is-hidden {
      transform: translateX(100%);
      pointer-events: none;
    }
    .sidebar-head {
      display: grid;
      gap: 0.5rem;
      padding: 1.25rem;
      border-bottom: var(--border-width) solid var(--tpi-border);
    }
    .sidebar-toprow {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }
    .sidebar-badges {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      gap: 0.5rem;
    }
    .sidebar-mobile-handle,
    .sidebar-mobile-toggle {
      display: none;
    }
    .sidebar-body {
      flex: 1;
      overflow-y: auto;
      padding: 1.25rem;
    }
    .sidebar-state {
      display: grid;
      place-items: center;
      padding: 2rem 0;
    }
    .sidebar-state p {
      margin: 0;
    }
    .section-list {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .section-card {
      display: grid;
      gap: 0.75rem;
    }
    .section-heading {
      margin: 0;
      font-size: inherit;
      font-weight: inherit;
    }
    .section-toggle {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      width: 100%;
      padding: 0;
      border: none;
      background: transparent;
      cursor: pointer;
      text-align: left;
      font-family: inherit;
    }
    .section-toggle:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
      border-radius: var(--radius-control);
    }
    .section-title-wrap {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .section-toggle-chevron {
      font-size: var(--fs-micro, 0.75rem);
      color: var(--tpi-text-secondary);
      transition: transform 0.2s ease;
      display: inline-block;
    }
    .section-toggle-chevron.is-open {
      transform: rotate(90deg);
      color: var(--tpi-warning);
    }
    .section-title {
      color: var(--tpi-text);
      font-size: var(--fs-body, 1rem);
      font-weight: 600;
    }
    .section-content {
      display: grid;
      gap: 0.75rem;
      padding-top: 0.25rem;
    }
    .section-description {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small, 0.82rem);
    }
    .section-actions {
      display: flex;
      gap: 0.5rem;
      border-top: var(--border-width) solid var(--tpi-border);
      padding-top: 0.75rem;
    }
    .sidebar-foot {
      padding: 1rem;
      border-top: var(--border-width) solid var(--tpi-border);
      text-align: center;
    }
    .harbor-sidebar :focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }
    @media (max-width: 639px) {
      .harbor-sidebar {
        border-left: none;
        border-top: var(--border-width) solid var(--tpi-border);
        border-radius: var(--tpi-radius-lg, 16px) var(--tpi-radius-lg, 16px) 0 0;
        box-shadow: var(--harbor-drawer-shadow, var(--tpi-shadow-modal));
        max-height: 70dvh;
        transition:
          max-height 0.25s ease-out,
          transform 0.3s ease-out;
      }
      .harbor-sidebar.is-hidden {
        transform: translateY(100%);
      }
      .harbor-sidebar.is-mobile-collapsed {
        max-height: 74px;
        overflow: hidden;
      }
      .harbor-sidebar.is-mobile-collapsed .sidebar-body,
      .harbor-sidebar.is-mobile-collapsed .sidebar-foot {
        display: none;
      }
      .harbor-sidebar.is-mobile-collapsed .sidebar-titles generic-text {
        display: none;
      }
      .sidebar-head {
        padding: 0.5rem 1rem 0.75rem;
        gap: 0.35rem;
      }
      .sidebar-mobile-handle {
        display: flex;
        justify-content: center;
        align-items: center;
        width: 100%;
        padding: 0.25rem 0 0.5rem;
        background: transparent;
        border: none;
        cursor: pointer;
      }
      .sidebar-mobile-handle:focus-visible {
        outline: 2px solid var(--tpi-primary);
        outline-offset: 2px;
        border-radius: var(--radius-control, 6px);
      }
      .sidebar-handle-bar {
        display: block;
        width: 36px;
        height: 4px;
        border-radius: 9999px;
        background: var(--tpi-border);
      }
      .sidebar-badges {
        width: auto;
      }
      .sidebar-mobile-toggle {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 1.75rem;
        height: 1.75rem;
        padding: 0;
        border: none;
        background: transparent;
        color: var(--tpi-text-secondary);
        cursor: pointer;
        border-radius: var(--radius-control, 6px);
      }
      .sidebar-mobile-toggle:focus-visible {
        outline: 2px solid var(--tpi-primary);
        outline-offset: 2px;
      }
      .sidebar-toggle-chevron {
        font-size: var(--fs-micro, 0.75rem);
        transition: transform 0.2s ease;
        display: inline-block;
      }
      .sidebar-toggle-chevron.is-open {
        transform: rotate(180deg);
      }
      .sidebar-titles generic-title {
        font-size: var(--fs-body, 1rem);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HarborCourseSidebarComponent {
  /** Cohort whose sections fill the dock. */
  readonly cohortId = input.required<string>();

  /** True while the avatar editor owns the dock: the panel slides away. */
  readonly editorHidden = input(false);

  private readonly router = inject(Router);
  private readonly facade = inject(CohortContextFacade);
  private readonly sectionsService = inject(SectionsService);

  /** Mobile bottom-drawer expanded state. Collapsed by default on mobile screens. */
  readonly mobileExpanded = signal(false);

  /** Toggles the mobile bottom-drawer collapsed/expanded state. */
  toggleMobileDrawer(): void {
    this.mobileExpanded.update(expanded => !expanded);
  }

  /** Currently expanded section ID (accordion: only one section open at a time). */
  readonly openSectionId = signal<string | null>(null);
  private initializedCohortId: string | null = null;

  constructor() {
    effect(() => {
      const cid = this.cohortId();
      const secs = this.sections();
      if (secs.length > 0 && this.initializedCohortId !== cid) {
        this.initializedCohortId = cid;
        this.openSectionId.set(secs[0].id);
      }
    });
  }

  /** Cohort display name shown under the dock title. */
  readonly cohortName = computed(() => this.facade.cohort()?.courseBaseName ?? '');

  private readonly sectionPageSize = SECTIONS_PAGE_SIZE;
  readonly sectionsResource = this.sectionsService.listCohortSections(
    () => this.cohortId() || undefined,
    () => 0,
    () => this.sectionPageSize,
  );

  readonly sections = computed<SectionResponse[]>(() => {
    if (this.sectionsResource.error()) return [];
    return (this.sectionsResource.value()?.content ?? [])
      .filter(section => !section.parentSectionId)
      .sort((left, right) => left.orderIndex - right.orderIndex);
  });

  /** Toggles a section's expanded state; closes the previous one if opening a new one. */
  toggleSection(sectionId: string): void {
    this.openSectionId.update(current => (current === sectionId ? null : sectionId));
  }

  /** Opens the section detail inside the course. */
  openCourse(section: SectionResponse): void {
    void this.router.navigate(['/courses', this.cohortId(), 'sections', section.id]);
  }

  /** Sails into the section inside the 3D roadmap. */
  openRoadmap(section: SectionResponse): void {
    void this.router.navigate(['/roadmap/play', this.cohortId(), section.id]);
  }
}
