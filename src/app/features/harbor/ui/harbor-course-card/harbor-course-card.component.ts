import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericCard, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { StudentCourse } from '../../../courses/data-access/student-courses.models';

/** One enrolled course card of the harbor dock: presentational, the sidebar owns the list. */
@Component({
  selector: 'app-harbor-course-card',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericCard, GenericIcon, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-card padding="sm" class="course-card-wrapper" [class.is-active-cohort]="active()">
      <article class="sidebar-course-card">
        <header class="card-header">
          <div class="card-title-wrap">
            @if (course().color) {
              <span
                class="color-mark"
                [style.background]="course().color"
                aria-hidden="true"
              ></span>
            }
            <h3 class="course-name" [title]="course().name">{{ course().name }}</h3>
          </div>
          <div class="card-badges">
            <generic-badge [tone]="course().active ? 'success' : 'neutral'" size="sm">
              {{
                (course().active ? 'courses.studentCard.active' : 'courses.studentCard.archived')
                  | t
              }}
            </generic-badge>
            @if (course().modality) {
              <generic-badge tone="primary" size="sm">
                @if (modalityKey(course().modality); as key) {
                  {{ key | t }}
                } @else {
                  {{ course().modality }}
                }
              </generic-badge>
            }
          </div>
        </header>

        @if (course().description) {
          <p class="course-desc">{{ course().description }}</p>
        }

        @if (course().period) {
          <div class="card-period">
            <generic-icon name="clock" [size]="14" />
            <span>{{ course().period }}</span>
          </div>
        }

        @if (course().stats; as stats) {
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
          <generic-button
            variant="primary"
            size="sm"
            [block]="true"
            (click)="opened.emit(course().id)"
          >
            {{ 'courses.harbor.sidebar.enterRoadmap' | t }}
          </generic-button>
        </div>
      </article>
    </generic-card>
  `,
  styles: `
    .course-card-wrapper {
      display: block;
      max-width: 100%;
      overflow: hidden;
    }
    .sidebar-course-card {
      display: grid;
      gap: 0.65rem;
      min-width: 0;
    }
    .course-card-wrapper.is-active-cohort {
      border: 1.5px solid var(--tpi-primary);
    }
    .card-header {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.45rem;
      min-width: 0;
    }
    .card-title-wrap {
      display: flex;
      align-items: flex-start;
      gap: 0.45rem;
      min-width: 0;
      flex: 1 1 100%;
    }
    .course-name {
      margin: 0;
      font-size: var(--fs-body);
      font-weight: 600;
      line-height: 1.3;
      color: var(--tpi-text);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      word-break: break-word;
    }
    .color-mark {
      display: inline-block;
      width: 0.65rem;
      height: 0.65rem;
      margin-top: 0.3rem;
      border-radius: 50%;
      flex-shrink: 0;
    }
    .card-badges {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.35rem;
      min-width: 0;
    }
    .course-desc {
      margin: 0;
      font-size: var(--fs-small);
      color: var(--tpi-text-secondary);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      line-height: 1.4;
      word-break: break-word;
    }
    .card-period {
      display: flex;
      align-items: center;
      gap: 0.35rem;
      font-size: var(--fs-micro);
      color: var(--tpi-text-secondary);
      min-width: 0;
    }
    .gamification-mini-hud {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(5rem, 1fr));
      gap: 0.5rem;
      padding: 0.45rem 0.65rem;
      background: var(--tpi-bg-subtle);
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-control);
      min-width: 0;
    }
    .hud-stat {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
      min-width: 0;
      overflow: hidden;
    }
    .hud-stat-label {
      display: inline-flex;
      align-items: center;
      gap: 0.2rem;
      font-size: var(--fs-micro);
      color: var(--tpi-text-secondary);
      white-space: nowrap;
    }
    .hud-stat-val {
      font-size: var(--fs-small);
      font-weight: 600;
      color: var(--tpi-text);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .gold-text {
      color: var(--tpi-gold);
    }
    .card-actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      border-top: var(--border-width) solid var(--tpi-border);
      padding-top: 0.5rem;
    }
  `,
})
export class HarborCourseCardComponent {
  /** Enrolled course to render. */
  readonly course = input.required<StudentCourse>();

  /** Highlights the card when it is the focused cohort. */
  readonly active = input(false);

  /** Emits the course id when the user enters its roadmap. */
  readonly opened = output<string>();

  modalityKey(modality?: string): string | null {
    if (!modality) return null;
    const mod = modality.toUpperCase();
    if (mod === 'VIRTUAL') return 'courses.modality.VIRTUAL';
    if (mod === 'PRESENTIAL' || mod === 'PRESENCIAL') return 'courses.modality.PRESENTIAL';
    if (mod === 'HYBRID' || mod === 'HIBRIDA' || mod === 'HÍBRIDA') {
      return 'courses.modality.HYBRID';
    }
    return null;
  }

  formatCoins(coins?: number): string {
    return new Intl.NumberFormat().format(coins ?? 0);
  }
}
