import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericIcon,
  GenericSpinner,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { CourseBalance } from '../../../accounting/data-access/accounting.models';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { CohortFacade } from '../../../courses/data-access/cohort.facade';
import {
  StudentCourse,
  toStudentCourse,
} from '../../../courses/data-access/student-courses.models';

/** Right dock of the harbor: student enrolled courses cards with gamification HUD. */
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
    GenericIcon,
    GenericSpinner,
    GenericText,
    GenericTitle,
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
              @if (courses().length === 1) {
                {{ 'courses.harbor.sidebar.coursesCountOne' | t }}
              } @else {
                {{ 'courses.harbor.sidebar.coursesCount' | t: { count: courses().length } }}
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
            {{ 'courses.harbor.sidebar.subtitle' | t }}
          </generic-text>
        </div>
      </header>

      <div class="sidebar-body">
        @if (isLoading()) {
          <div class="sidebar-state">
            <generic-spinner [label]="'courses.harbor.sidebar.loading' | t" />
          </div>
        } @else if (error()) {
          <div class="sidebar-state">
            <generic-callout tone="danger" [title]="'courses.harbor.sidebar.loadErrorTitle' | t">
              <p>{{ 'courses.harbor.sidebar.loadErrorBody' | t }}</p>
              <generic-button action variant="ghost" size="sm" (click)="reloadCourses()">
                {{ 'courses.harbor.sidebar.retry' | t }}
              </generic-button>
            </generic-callout>
          </div>
        } @else if (courses().length === 0) {
          <div class="sidebar-state">
            <generic-empty-state
              [title]="'courses.harbor.sidebar.emptyTitle' | t"
              [description]="'courses.harbor.sidebar.emptyDescription' | t"
            />
          </div>
        } @else {
          <ul class="course-list">
            @for (course of courses(); track course.id) {
              <li>
                <generic-card
                  padding="sm"
                  class="course-card-wrapper"
                  [class.is-active-cohort]="course.id === cohortId()"
                >
                  <article class="sidebar-course-card">
                    <header class="card-header">
                      <div class="card-title-wrap">
                        @if (course.color) {
                          <span
                            class="color-mark"
                            [style.background]="course.color"
                            aria-hidden="true"
                          ></span>
                        }
                        <h3 class="course-name" [title]="course.name">{{ course.name }}</h3>
                      </div>
                      <div class="card-badges">
                        <generic-badge [tone]="course.active ? 'success' : 'neutral'" size="sm">
                          {{
                            (course.active
                              ? 'courses.studentCard.active'
                              : 'courses.studentCard.archived'
                            ) | t
                          }}
                        </generic-badge>
                        @if (course.modality) {
                          <generic-badge tone="primary" size="sm">
                            {{ modalityLabel(course.modality) }}
                          </generic-badge>
                        }
                      </div>
                    </header>

                    @if (course.description) {
                      <p class="course-desc">{{ course.description }}</p>
                    }

                    @if (course.period) {
                      <div class="card-period">
                        <generic-icon name="clock" [size]="14" />
                        <span>{{ course.period }}</span>
                      </div>
                    }

                    @if (course.stats; as stats) {
                      <div class="gamification-mini-hud">
                        <div class="hud-stat" [title]="'courses.studentCard.livesTitle' | t">
                          <span class="hud-stat-label">
                            <generic-icon name="heart" [size]="12" />
                            {{ 'courses.studentCard.lives' | t }}
                          </span>
                          <span class="hud-stat-val">{{ stats.lives }}/{{ stats.maxLives }}</span>
                        </div>
                        <div class="hud-stat" [title]="'courses.studentCard.coinsTitle' | t">
                          <span class="hud-stat-label">
                            <generic-icon name="coin" [size]="12" />
                            {{ 'courses.studentCard.coins' | t }}
                          </span>
                          <span class="hud-stat-val gold-text">{{ formatCoins(stats.coins) }}</span>
                        </div>
                        @if (stats.level !== undefined) {
                          <div class="hud-stat" [title]="'courses.studentCard.xpTitle' | t">
                            <span class="hud-stat-label">
                              <generic-icon name="star" [size]="12" />
                              {{ 'courses.studentCard.level' | t: { level: stats.level } }}
                            </span>
                            <span class="hud-stat-val">
                              {{ stats.currentXp ?? 0 }}/{{ stats.levelXp ?? 0 }} XP
                            </span>
                          </div>
                        }
                      </div>
                    }

                    <div class="card-actions">
                      <generic-button variant="primary" size="sm" (click)="openCourse(course.id)">
                        {{ 'courses.harbor.sidebar.enterCourse' | t }}
                      </generic-button>
                      <generic-button variant="secondary" size="sm" (click)="openChat(course.id)">
                        {{ 'courses.harbor.sidebar.chat' | t }}
                      </generic-button>
                    </div>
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
    .course-list {
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .sidebar-course-card {
      display: grid;
      gap: 0.65rem;
    }
    .course-card-wrapper.is-active-cohort {
      border: 1.5px solid var(--tpi-primary);
    }
    .card-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.5rem;
    }
    .card-title-wrap {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      min-width: 0;
      flex: 1;
    }
    .course-name {
      margin: 0;
      font-size: var(--fs-body, 1rem);
      font-weight: 600;
      color: var(--tpi-text);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .color-mark {
      display: inline-block;
      width: 0.65rem;
      height: 0.65rem;
      border-radius: 50%;
      flex-shrink: 0;
    }
    .card-badges {
      display: flex;
      align-items: center;
      gap: 0.35rem;
      flex-shrink: 0;
    }
    .course-desc {
      margin: 0;
      font-size: var(--fs-small, 0.82rem);
      color: var(--tpi-text-secondary);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      line-height: 1.4;
    }
    .card-period {
      display: flex;
      align-items: center;
      gap: 0.35rem;
      font-size: var(--fs-micro, 0.75rem);
      color: var(--tpi-text-secondary);
    }
    .gamification-mini-hud {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      padding: 0.35rem 0.6rem;
      background: var(--tpi-bg-subtle, rgba(255, 255, 255, 0.04));
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-control, 6px);
    }
    .hud-stat {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
      min-width: 0;
    }
    .hud-stat-label {
      display: inline-flex;
      align-items: center;
      gap: 0.2rem;
      font-size: var(--fs-micro, 0.7rem);
      color: var(--tpi-text-secondary);
    }
    .hud-stat-val {
      font-size: var(--fs-small, 0.8rem);
      font-weight: 600;
      color: var(--tpi-text);
      white-space: nowrap;
    }
    .gold-text {
      color: var(--tpi-gold, #f59e0b);
    }
    .card-actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      border-top: var(--border-width) solid var(--tpi-border);
      padding-top: 0.5rem;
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
  /** Optional cohort id to focus/highlight. */
  readonly cohortId = input<string | undefined>(undefined);

  /** True while the avatar editor owns the dock: the panel slides away. */
  readonly editorHidden = input(false);

  private readonly router = inject(Router);
  private readonly facade = inject(CohortFacade);
  private readonly accounting = inject(AccountingService);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nPort);

  /** Mobile bottom-drawer expanded state. Collapsed by default on mobile screens. */
  readonly mobileExpanded = signal(false);

  /** Toggles the mobile bottom-drawer collapsed/expanded state. */
  toggleMobileDrawer(): void {
    this.mobileExpanded.update(expanded => !expanded);
  }

  constructor() {
    this.facade.pageSize.set(100);
    this.facade.setTab('ALL');
  }

  readonly isLoading = this.facade.isLoading;
  readonly error = this.facade.error;

  /** Enrolled student courses mapped from active/archived cohorts and accounting ledger. */
  readonly courses = computed<StudentCourse[]>(() => {
    const cohorts = this.facade.cohorts();
    const accountingData = this.accounting.userAccounting.value();
    const courseAccountingMap = new Map<string, CourseBalance>();
    accountingData?.courses.forEach(c => {
      courseAccountingMap.set(c.courseId, c);
    });

    const currentUser = this.auth.currentUser();

    const mapped = cohorts
      .filter(cohort => cohort.status === 'ACTIVE' || cohort.status === 'ARCHIVED')
      .map(cohort => {
        const acc = courseAccountingMap.get(cohort.id);
        return toStudentCourse(cohort, acc, undefined, undefined, currentUser);
      });

    const activeId = this.cohortId();
    if (!activeId) return mapped;
    return [...mapped].sort((a, b) => (a.id === activeId ? -1 : b.id === activeId ? 1 : 0));
  });

  reloadCourses(): void {
    this.facade.reload();
  }

  modalityLabel(modality?: string): string {
    if (!modality) return '';
    const key = `courses.modality.${modality.toLowerCase()}`;
    return this.i18n.has(key) ? this.i18n.t(key) : modality;
  }

  formatCoins(coins?: number): string {
    return new Intl.NumberFormat(this.i18n.locale()).format(coins ?? 0);
  }

  /** Opens the course overview page. */
  openCourse(cohortId: string): void {
    void this.router.navigate(['/courses', cohortId]);
  }

  /** Opens the course chat. */
  openChat(cohortId: string): void {
    void this.router.navigate(['/courses', cohortId, 'chat']);
  }
}
