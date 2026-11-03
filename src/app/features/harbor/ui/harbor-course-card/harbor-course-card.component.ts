import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericIcon,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { VisionColorPipe } from '../../../../core/a11y/vision-color.pipe';
import { StudentCourse } from '../../../courses/data-access/student-courses.models';
import { requestRankingScene } from '../../../ranking/data-access/ranking-view-preference';

/** One enrolled course card of the harbor dock: presentational, the sidebar owns the list. */
@Component({
  selector: 'app-harbor-course-card',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericIcon,
    TPipe,
    VisionColorPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-card
      padding="sm"
      class="course-card-wrapper"
      [class.is-active-cohort]="active()"
      (click)="onCardClick($event)"
    >
      <article
        class="sidebar-course-card"
        [attr.aria-current]="active() ? 'true' : null"
        tabindex="0"
        (keydown.enter)="onCardEnter($event)"
        (keydown.space)="onCardEnter($event)"
      >
        <header class="card-header">
          <div class="card-title-wrap">
            @if (course().color) {
              <span
                class="color-mark"
                [style.background]="course().color | visionColor"
                aria-hidden="true"
              ></span>
            }
            <h3 class="course-name" [title]="course().name">{{ course().name }}</h3>
          </div>
          <div class="card-badges">
            @if (active()) {
              <generic-badge tone="primary" size="sm">
                <generic-icon name="map" [size]="12" />
                {{ 'courses.studentCard.currentCohort' | t }}
              </generic-badge>
            }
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

        @if (course().balanceUnavailable) {
          <p class="hud-unavailable">{{ 'courses.studentCard.balanceUnavailable' | t }}</p>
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
          <a
            genericButton
            variant="secondary"
            size="sm"
            [routerLink]="['/courses', course().id, 'ranking']"
            [attr.aria-label]="'courses.card.rankingAria' | t: { name: course().name }"
            (click)="requestRankingScene()"
          >
            <generic-icon name="trophy" [size]="16" />
            {{ 'courses.card.ranking' | t }}
          </a>
        </div>
      </article>
    </generic-card>
  `,
  styleUrl: './harbor-course-card.component.css',
})
export class HarborCourseCardComponent {
  /** Enrolled course to render. */
  readonly course = input.required<StudentCourse>();

  /** Highlights the card when it is the focused cohort. */
  readonly active = input(false);

  /** Emits the course id when the user enters its roadmap. */
  readonly opened = output<string>();

  /** The card's ranking opens the 3D podium, once, without changing the default view. */
  protected readonly requestRankingScene = requestRankingScene;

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

  /** The whole card opens the roadmap, except clicks on its own controls. */
  protected onCardClick(event: MouseEvent): void {
    const target = event.target as Element | null;
    if (target?.closest('a, button, generic-button, input, select, textarea, [role="dialog"]')) {
      return;
    }
    this.opened.emit(this.course().id);
  }

  protected onCardEnter(event: Event): void {
    const target = event.target as Element | null;
    if (target?.closest('a, button, generic-button, input, select, textarea, [role="dialog"]')) {
      return;
    }
    event.preventDefault();
    this.opened.emit(this.course().id);
  }
}
