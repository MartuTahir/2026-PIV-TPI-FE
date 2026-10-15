import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericIcon,
  GenericProgress,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ExternalGroupsPanelComponent } from '../../../notifications/ui/external-groups-panel/external-groups-panel.component';
import { StudentCourse, StudentProfessor } from '../../data-access/student-courses.models';

/**
 * Student course card of "Mis Cursos".
 *
 * Displays all visible course information for the student:
 * - Course title, description, modality, and period
 * - Gamification stats HUD (lives, coins, XP and level)
 * - Teaching staff team displayed naturally without tables
 * - Action buttons to enter / continue the course and open its chat
 * - Telegram and Discord join links when that cohort has a group
 *
 * Framed like the teacher's course cards: the kit's `tpi-card tpi-studs` classes carry the
 * look (studs and hard shadow only in arcade), the same square layout serves both
 * appearances and the cohort color is only an accent, never a fill.
 */
@Component({
  selector: 'app-student-course-card',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericIcon,
    GenericProgress,
    ExternalGroupsPanelComponent,
    TPipe,
  ],
  template: `
    @if (view() === 'list') {
      <article
        class="row-card tile-card tpi-card tpi-studs"
        [class.status-active]="course().active"
        [class.status-archived]="!course().active"
        [class.has-color]="!!course().color"
        [style.--cohort-color]="course().color || null"
      >
        <div class="row-main">
          <header class="row-header">
            <div class="row-title-group">
              <h3 class="course-name">{{ course().name }}</h3>
              <div class="badges-group">
                <generic-badge [tone]="course().active ? 'success' : 'neutral'" size="sm">
                  {{
                    (course().active
                      ? 'courses.studentCard.inProgress'
                      : 'courses.studentCard.archived'
                    ) | t
                  }}
                </generic-badge>
                @if (course().modality) {
                  <generic-badge tone="primary" size="sm">
                    {{ modalityLabel() }}
                  </generic-badge>
                }
              </div>
            </div>
            <span class="period-text">
              <generic-icon name="clock" [size]="14" />
              {{ course().period }}
            </span>
          </header>

          @if (course().description) {
            <p class="course-desc">{{ course().description }}</p>
          }

          @if (course().stats; as stats) {
            <div class="gamification-hud" [attr.aria-label]="'courses.studentCard.statsAria' | t">
              <div class="hud-item" [title]="'courses.studentCard.livesTitle' | t">
                <span class="hud-label">
                  <generic-icon name="heart" [size]="14" />
                  {{ 'courses.studentCard.lives' | t }}
                </span>
                <div class="hud-hearts">
                  <generic-progress
                    [hearts]="true"
                    [value]="stats.lives"
                    [max]="stats.maxLives"
                    size="sm"
                  />
                  <span class="hud-val">{{ stats.lives }}/{{ stats.maxLives }}</span>
                </div>
              </div>

              <div
                class="hud-item hud-item-currency"
                [title]="'courses.studentCard.coinsTitle' | t"
              >
                <span class="hud-label">
                  <generic-icon name="coin" [size]="14" />
                  {{ 'courses.studentCard.coins' | t }}
                </span>
                <span class="hud-val gold-text">{{ formattedCoins() }}</span>
              </div>

              <div class="hud-item" [title]="'courses.studentCard.backpackTitle' | t">
                <span class="hud-label">
                  <generic-icon name="bag" [size]="14" />
                  {{ 'courses.studentCard.backpack' | t }}
                </span>
                <a
                  class="hud-inventory-btn"
                  [routerLink]="['/accounting/inventory']"
                  [queryParams]="{ course: course().id }"
                  [title]="'courses.studentCard.backpackLink' | t"
                  [attr.aria-label]="'courses.studentCard.backpackLink' | t"
                  (click)="$event.stopPropagation()"
                >
                  <span>{{ 'courses.studentCard.viewBackpack' | t }}</span>
                </a>
              </div>

              @if (hasXpMetrics()) {
                <div class="hud-item xp-item" [title]="'courses.studentCard.xpTitle' | t">
                  <div class="xp-header">
                    <span class="hud-label">
                      <generic-icon name="star" [size]="14" />
                      {{ 'courses.studentCard.level' | t: { level: stats.level ?? '' } }}
                    </span>
                    <span class="hud-val xp-val">{{ stats.currentXp }}/{{ stats.levelXp }} XP</span>
                  </div>
                  <div class="xp-bar-container">
                    <div
                      class="xp-progress"
                      role="progressbar"
                      [attr.aria-valuenow]="stats.currentXp"
                      aria-valuemin="0"
                      [attr.aria-valuemax]="stats.levelXp"
                    >
                      <span class="xp-fill" [style.width.%]="xpPercent()"></span>
                    </div>
                  </div>
                </div>
              }
            </div>
          }

          @if (teamMembers().length > 0) {
            <div class="teaching-team" [attr.aria-label]="'courses.card.teachingTeam' | t">
              <span class="team-label">{{ 'courses.card.teachingTeamLabel' | t }}</span>
              <div class="professors-chips">
                @for (prof of teamMembers(); track $index) {
                  <div
                    class="prof-chip"
                    [class.is-current-user]="isProfCurrentUser(prof)"
                    [title]="prof.email || profLabel(prof)"
                  >
                    <span class="prof-avatar">{{ profInitial(profLabel(prof)) }}</span>
                    <span class="prof-name">
                      {{ profLabel(prof) }}
                      @if (isProfCurrentUser(prof)) {
                        <strong class="you-badge">{{ 'courses.card.you' | t }}</strong>
                      }
                    </span>
                    @if (prof.role) {
                      <span class="prof-role">({{ prof.role }})</span>
                    }
                  </div>
                }
              </div>
            </div>
          }

          @if (course().tags && course().tags!.length > 0) {
            <div class="tags-group" [attr.aria-label]="'courses.card.tagsAria' | t">
              @for (tag of course().tags; track tag) {
                <span class="tag-chip">#{{ tag }}</span>
              }
            </div>
          }
        </div>

        <div class="row-action">
          <generic-button
            class="action-roadmap"
            variant="gold"
            size="sm"
            type="button"
            [ariaLabel]="'courses.card.roadmapAria' | t: { name: course().name }"
            (click)="openRoadmap.emit(course().id)"
          >
            <generic-icon name="star" [size]="14" />
            {{ 'courses.card.roadmap' | t }}
          </generic-button>
          <generic-button
            variant="primary"
            size="sm"
            type="button"
            [ariaLabel]="enterLabel() + ': ' + course().name"
            (click)="opened.emit(course().id)"
          >
            {{ enterLabel() }}
            <svg class="arrow-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          </generic-button>
          <generic-button
            variant="secondary"
            size="sm"
            type="button"
            [ariaLabel]="'courses.studentCard.chatAria' | t: { name: course().name }"
            (click)="chatOpened.emit(course().id)"
          >
            {{ 'courses.studentCard.chat' | t }}
          </generic-button>
        </div>

        <app-external-groups-panel
          class="row-groups"
          [courseId]="course().id"
          [canConfigure]="false"
        />
      </article>
    } @else {
      <article
        class="grid-card tile-card tpi-card tpi-studs"
        [class.status-active]="course().active"
        [class.status-archived]="!course().active"
        [class.has-color]="!!course().color"
        [style.--cohort-color]="course().color || null"
      >
        <header class="tile-head">
          <div class="header-main">
            <h2 class="course-name" [title]="course().name">
              @if (course().color) {
                <span
                  class="color-mark"
                  [style.background]="course().color"
                  aria-hidden="true"
                ></span>
              }
              {{ course().name }}
            </h2>
          </div>

          <div class="status-badge-container">
            <generic-badge
              [tone]="course().active ? 'green' : 'neutral'"
              appearance="solid"
              size="sm"
            >
              <span class="badge-content">
                <generic-icon [name]="course().active ? 'check' : 'folder'" [size]="14" />
                <span class="badge-text">
                  {{
                    (course().active
                      ? 'courses.studentCard.active'
                      : 'courses.studentCard.archived'
                    ) | t
                  }}
                </span>
              </span>
            </generic-badge>
            @if (course().modality) {
              <generic-badge tone="primary" size="sm">
                {{ modalityLabel() }}
              </generic-badge>
            }
          </div>
        </header>

        <div class="tile-body">
          @if (course().description) {
            <p class="course-description">{{ course().description }}</p>
          }

          @if (course().period) {
            <div class="tile-period" role="group" [attr.aria-label]="'courses.card.periodAria' | t">
              <generic-icon name="clock" [size]="16" />
              <span class="dates-text">{{ course().period }}</span>
            </div>
          }

          @if (teamMembers().length > 0) {
            <div class="tile-team" [title]="teamNames()">
              <span class="avatar-stack" aria-hidden="true">
                @for (prof of teamMembers().slice(0, 3); track $index) {
                  <span class="prof-avatar" [class.is-current-user]="isProfCurrentUser(prof)">
                    {{ profInitial(profLabel(prof)) }}
                  </span>
                }
              </span>
              <span class="team-summary" aria-hidden="true">{{ teamSummary() }}</span>
              <span class="visually-hidden">
                {{ 'courses.card.teachingTeam' | t }}: {{ teamNames() }}
              </span>
            </div>
          }

          @if (course().tags && course().tags!.length > 0) {
            <div class="tags-group" [attr.aria-label]="'courses.card.tagsAria' | t">
              @for (tag of course().tags; track tag) {
                <span class="tag-chip">#{{ tag }}</span>
              }
            </div>
          }

          @if (course().stats; as stats) {
            <div class="gamification-hud" [attr.aria-label]="'courses.studentCard.statsAria' | t">
              <div class="hud-item" [title]="'courses.studentCard.livesTitle' | t">
                <span class="hud-label">
                  <generic-icon name="heart" [size]="13" />
                  {{ 'courses.studentCard.lives' | t }}
                </span>
                <div class="hud-hearts">
                  <generic-progress
                    [hearts]="true"
                    [value]="stats.lives"
                    [max]="stats.maxLives"
                    size="sm"
                  />
                  <span class="hud-val">{{ stats.lives }}/{{ stats.maxLives }}</span>
                </div>
              </div>

              <div
                class="hud-item hud-item-currency"
                [title]="'courses.studentCard.coinsTitle' | t"
              >
                <span class="hud-label">
                  <generic-icon name="coin" [size]="13" />
                  {{ 'courses.studentCard.coins' | t }}
                </span>
                <span class="hud-val gold-text">{{ formattedCoins() }}</span>
              </div>

              @if (hasXpMetrics()) {
                <div class="hud-item xp-item" [title]="'courses.studentCard.xpTitle' | t">
                  <div class="xp-header">
                    <span class="hud-label">
                      <generic-icon name="star" [size]="13" />
                      {{ 'courses.studentCard.level' | t: { level: stats.level ?? '' } }}
                    </span>
                    <span class="hud-val xp-val">{{ stats.currentXp }}/{{ stats.levelXp }} XP</span>
                  </div>
                  <div class="xp-bar-container">
                    <div
                      class="xp-progress"
                      role="progressbar"
                      [attr.aria-valuenow]="stats.currentXp"
                      aria-valuemin="0"
                      [attr.aria-valuemax]="stats.levelXp"
                    >
                      <span class="xp-fill" [style.width.%]="xpPercent()"></span>
                    </div>
                  </div>
                </div>
              }
            </div>
          }
        </div>

        <app-external-groups-panel
          class="grid-groups"
          [courseId]="course().id"
          [canConfigure]="false"
        />

        <footer class="tile-foot grid-foot">
          <generic-button
            class="action-roadmap"
            variant="gold"
            size="sm"
            type="button"
            [ariaLabel]="'courses.card.roadmapAria' | t: { name: course().name }"
            (click)="openRoadmap.emit(course().id)"
          >
            <generic-icon name="star" [size]="14" />
            {{ 'courses.card.roadmap' | t }}
          </generic-button>
          <generic-button
            variant="primary"
            size="sm"
            type="button"
            [ariaLabel]="enterLabel() + ': ' + course().name"
            (click)="opened.emit(course().id)"
          >
            {{ enterLabel() }}
            <svg class="arrow-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          </generic-button>
          <generic-button
            variant="secondary"
            size="sm"
            type="button"
            [ariaLabel]="'courses.studentCard.chatAria' | t: { name: course().name }"
            (click)="chatOpened.emit(course().id)"
          >
            {{ 'courses.studentCard.chat' | t }}
          </generic-button>
        </footer>
      </article>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        height: 100%;
      }

      /* One layout for both appearances; the kit's tpi-card/tpi-studs classes carry the look
         (studs and hard shadow only in arcade). */
      .tile-card {
        --tile-accent: var(--border-subtle);
        position: relative;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        height: 100%;
        min-height: 20rem;
        min-width: 0;
        padding: 1.25rem;
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-top: 5px solid var(--tile-accent);
        border-radius: var(--radius-card);
      }

      .grid-card {
        gap: 0.75rem;
      }

      .status-active {
        --tile-accent: var(--accent-success-fill);
      }

      /* The course color provides both an accent and a subtle gradient fill. */
      .has-color {
        --tile-accent: var(--cohort-color);
        background: linear-gradient(
          160deg,
          color-mix(in srgb, var(--cohort-color) 16%, var(--bg-surface)) 0%,
          color-mix(in srgb, var(--cohort-color) 4%, var(--bg-surface)) 100%
        );
        border-color: color-mix(in srgb, var(--cohort-color) 40%, var(--border-subtle));
      }

      .tile-card:hover {
        box-shadow: var(--shadow-card, 0 8px 18px -8px rgb(0 0 0 / 35%));
      }

      :root:not([data-appearance='sober']) .tile-card:hover {
        box-shadow: 5px 5px 0 var(--tpi-text);
      }

      @media (prefers-reduced-motion: no-preference) {
        .tile-card {
          transition:
            transform 120ms cubic-bezier(0.25, 1, 0.5, 1),
            box-shadow 120ms cubic-bezier(0.25, 1, 0.5, 1);
        }

        .tile-card:hover {
          transform: translateY(-2px);
        }

        :root:not([data-appearance='sober']) .tile-card:hover {
          transform: translate(-2px, -2px);
        }
      }

      .tile-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 0.5rem;
        padding-bottom: 0.75rem;
        border-bottom: 1px solid var(--border-subtle);
      }

      .header-main {
        min-width: 0;
        flex-grow: 1;
      }

      .course-name {
        margin: 0;
        font-size: 1.125rem;
        font-weight: 700;
        color: var(--tpi-text);
        line-height: 1.3;
      }

      .color-mark {
        display: inline-block;
        width: 0.75rem;
        height: 0.75rem;
        margin-right: 0.4rem;
        border-radius: 50%;
      }

      .status-badge-container {
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: 0.35rem;
        flex-shrink: 0;
      }

      .badge-content {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
      }

      .tile-body {
        display: flex;
        flex: 1 1 auto;
        flex-direction: column;
        gap: 0.6rem;
      }

      .course-description,
      .course-desc {
        margin: 0;
        font-size: 0.875rem;
        line-height: 1.45;
        color: var(--tpi-text-secondary);
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }

      .tile-period,
      .tile-team {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.25rem 0.5rem;
        margin: 0;
        font-size: 0.8125rem;
      }

      .tile-period generic-icon {
        color: var(--tpi-text-secondary);
      }

      .dates-text {
        font-weight: 600;
        color: var(--tpi-text);
      }

      .row-groups {
        grid-column: 1 / -1;
      }

      .grid-groups {
        display: block;
      }

      .avatar-stack {
        display: inline-flex;
      }

      .avatar-stack .prof-avatar {
        width: 1.5rem;
        height: 1.5rem;
        border: 2px solid var(--bg-surface);
      }

      .avatar-stack .prof-avatar + .prof-avatar {
        margin-left: -0.4rem;
      }

      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        margin: -1px;
        padding: 0;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }

      .team-summary {
        min-width: 0;
        overflow: hidden;
        font-weight: 600;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .tile-foot {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-top: auto;
      }

      .tile-foot .action-roadmap {
        margin-right: auto;
      }

      .tile-foot generic-button,
      .row-action generic-button {
        min-width: 0;
      }

      .arrow-icon {
        width: 1rem;
        height: 1rem;
        margin-left: 0.35rem;
        vertical-align: -0.15em;
        fill: none;
        stroke: currentcolor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }

      /* Gamification HUD */
      .gamification-hud {
        display: grid;
        gap: 0.5rem;
        padding: 0.5rem 0.75rem;
        background: var(--tpi-bg-subtle, rgba(255, 255, 255, 0.04));
        border: 1px solid var(--tpi-border);
        border-radius: 8px;
        overflow: hidden;
      }

      .grid-card .gamification-hud {
        grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
        row-gap: 0.6rem;
      }

      .row-card .gamification-hud {
        display: flex;
        align-items: center;
        gap: 1.25rem;
      }

      .hud-item {
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
        min-width: 0;
      }

      .hud-label {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        font-size: 0.75rem;
        font-weight: 500;
        color: var(--tpi-text-secondary);
      }

      .hud-hearts {
        display: flex;
        align-items: center;
        gap: 0.35rem;
      }

      .hud-val {
        font-size: 0.85rem;
        font-weight: 600;
        color: var(--tpi-text);
        white-space: nowrap;
      }

      .gold-text {
        color: var(--tpi-gold, #f59e0b);
      }

      .hud-inventory-btn {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        padding: 0.25rem 0.5rem;
        font-size: 0.75rem;
        font-weight: 600;
        color: var(--tpi-text-secondary);
        background: color-mix(in srgb, var(--tpi-text) 5%, transparent);
        border: 1px solid var(--tpi-border);
        border-radius: 6px;
        text-decoration: none;
        transition:
          color 0.15s ease,
          background 0.15s ease,
          border-color 0.15s ease,
          transform 0.15s ease;
        white-space: nowrap;

        &:hover {
          color: var(--tpi-primary, #6366f1);
          background: color-mix(in srgb, var(--tpi-primary, #6366f1) 12%, transparent);
          border-color: color-mix(in srgb, var(--tpi-primary, #6366f1) 40%, transparent);
          transform: translateY(-1px);
        }

        &:focus-visible {
          outline: 2px solid var(--tpi-primary, #6366f1);
          outline-offset: 2px;
        }
      }

      .grid-card .gamification-hud .xp-item {
        grid-column: 1 / -1;
        width: 100%;
        min-width: 0;
      }

      .row-card .gamification-hud .xp-item {
        min-width: 10rem;
        max-width: 14rem;
      }

      .xp-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        width: 100%;
      }

      .xp-bar-container {
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
        width: 100%;
        min-width: 0;
      }

      .xp-progress {
        width: 100%;
        height: 6px;
        background: var(--tpi-border, rgba(255, 255, 255, 0.15));
        border-radius: 999px;
        overflow: hidden;
        min-width: 0;
      }

      .xp-fill {
        display: block;
        height: 100%;
        background: linear-gradient(90deg, var(--tpi-primary, #6366f1), #a855f7);
        border-radius: 999px;
        transition: width 0.3s ease;
      }

      .xp-val {
        font-size: 0.75rem;
        color: var(--tpi-text-secondary);
        white-space: nowrap;
      }

      /* Teaching Team (row layout keeps the full chips) */
      .teaching-team {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        margin-top: 0.15rem;
      }

      .team-label {
        font-size: 0.6875rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--tpi-text-secondary);
      }

      .professors-chips {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        flex-wrap: wrap;
      }

      .prof-chip {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        padding: 0.15rem 0.5rem;
        background: var(--tpi-bg-card, rgba(255, 255, 255, 0.05));
        border: 1px solid var(--tpi-border);
        border-radius: 9999px;
        font-size: 0.75rem;
        color: var(--tpi-text);
      }

      .prof-chip.is-current-user {
        background: color-mix(in srgb, var(--tpi-primary) 15%, var(--tpi-surface));
        border-color: color-mix(in srgb, var(--tpi-primary) 40%, var(--tpi-border));
        font-weight: 500;
      }

      .prof-avatar {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 1.2rem;
        height: 1.2rem;
        background: var(--tpi-primary);
        color: #fff;
        font-size: 0.65rem;
        font-weight: bold;
        border-radius: 50%;
      }

      .you-badge {
        font-size: 0.7rem;
        font-weight: 700;
        color: var(--tpi-primary);
        margin-left: 0.15rem;
      }

      .prof-role {
        font-size: 0.7rem;
        color: var(--tpi-text-secondary);
      }

      .tags-group {
        display: flex;
        align-items: center;
        gap: 0.35rem;
        flex-wrap: wrap;
      }

      .tag-chip {
        font-size: 0.75rem;
        color: var(--tpi-primary);
        background: color-mix(in srgb, var(--tpi-primary) 10%, transparent);
        padding: 0.15rem 0.5rem;
        border-radius: 9999px;
        font-weight: 500;
        border: 1px solid color-mix(in srgb, var(--tpi-primary) 20%, transparent);
      }

      /* Row / List layout */
      .period-text {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        font-size: 0.8rem;
        color: var(--tpi-text-secondary);
      }

      .badges-group {
        display: flex;
        align-items: center;
        gap: 0.35rem;
        flex-wrap: wrap;
      }

      .row-card {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
        gap: 1.25rem;
        border-top-width: 4px;
      }

      .row-main {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        min-width: 0;
      }

      .row-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        flex-wrap: wrap;
      }

      .row-title-group {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        flex-wrap: wrap;
      }

      .row-action {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.5rem;
        min-width: 0;
      }

      @media (max-width: 48rem) {
        .row-card {
          grid-template-columns: 1fr;
        }

        .row-action {
          justify-content: flex-end;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentCourseCardComponent {
  readonly course = input.required<StudentCourse>();
  readonly view = input<ViewMode>('cards');
  readonly enterLabel = input.required<string>();
  readonly opened = output<string>();
  readonly chatOpened = output<string>();
  /** The student opens this course in Adventure Mode (the 3D roadmap). */
  readonly openRoadmap = output<string>();

  private readonly i18n = inject(I18nPort);

  protected readonly formattedCoins = computed(() =>
    new Intl.NumberFormat(this.i18n.locale()).format(this.course().stats?.coins ?? 0),
  );

  protected readonly hasXpMetrics = computed(() => {
    const stats = this.course().stats;
    return (
      stats?.level !== undefined && stats.currentXp !== undefined && stats.levelXp !== undefined
    );
  });

  protected readonly xpPercent = computed(() => {
    const stats = this.course().stats;
    if (stats?.currentXp === undefined || stats.levelXp === undefined || stats.levelXp <= 0) {
      return 0;
    }
    return Math.min(100, Math.max(0, Math.round((stats.currentXp / stats.levelXp) * 100)));
  });

  protected readonly modalityLabel = computed(() => {
    this.i18n.lang();
    const mod = (this.course().modality ?? '').toUpperCase();
    if (mod === 'VIRTUAL') return this.i18n.t('courses.modality.VIRTUAL');
    if (mod === 'PRESENTIAL' || mod === 'PRESENCIAL')
      return this.i18n.t('courses.modality.PRESENTIAL');
    if (mod === 'HYBRID' || mod === 'HIBRIDA') return this.i18n.t('courses.modality.HYBRID');
    return this.course().modality ?? '';
  });

  /** Teachers that have a name or an email to show; the rest would render as ghosts. */
  protected readonly teamMembers = computed(() =>
    (this.course().professors ?? []).filter(prof => this.profLabel(prof) !== ''),
  );

  private readonly teamLabels = computed(() =>
    this.teamMembers().map(prof => this.profLabel(prof)),
  );

  protected readonly teamNames = computed(() => this.teamLabels().join(', '));

  /** "Ana, Beto +1": the first two names and how many more there are. */
  protected readonly teamSummary = computed(() => {
    const names = this.teamLabels();
    const rest = names.length - 2;
    return names.slice(0, 2).join(', ') + (rest > 0 ? ` +${rest}` : '');
  });

  /** Name, or the email when the name is blank, so a teacher reads the same everywhere. */
  protected profLabel(prof: StudentProfessor): string {
    return prof.name.trim() || (prof.email?.trim() ?? '');
  }

  protected profInitial(name: string): string {
    const trimmed = name.trim();
    return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() : 'P';
  }

  protected isProfCurrentUser(prof: StudentProfessor): boolean {
    return Boolean(prof.isCurrentUser);
  }
}
