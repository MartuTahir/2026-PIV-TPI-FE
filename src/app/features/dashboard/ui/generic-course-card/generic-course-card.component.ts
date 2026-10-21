import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericIcon,
  GenericProgress,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CourseStats } from '../../../../core/ui/course-card/course-card.component';

/** Variant of the generic course card. */
export type GenericCourseCardVariant = 'student' | 'professor' | 'manager';

/** Action buttons configuration for the card. */
export interface CourseCardAction {
  label: string;
  variant: 'primary' | 'secondary' | 'gold' | 'ghost';
  ariaLabel: string;
  routerLink?: string | string[];
  click?: () => void;
}

/** Data for the generic course card. */
export interface GenericCourseCardData {
  id: string;
  name: string;
  period?: string;
  stats?: CourseStats | null;
  variant: GenericCourseCardVariant;
  /** Student-specific data */
  attendancePercent?: number | null;
  attendanceFlagged?: boolean;
  /** Professor-specific data */
  flaggedCount?: number;
  pendingCount?: number;
  /** Manager-specific data */
  activeStudents?: number;
  /** Custom actions */
  actions?: CourseCardAction[];
}

/**
 * Generic course card component that can be used across all roles.
 * Adapts its display based on the variant (student, professor, manager).
 */
@Component({
  selector: 'app-generic-course-card',
  standalone: true,
  imports: [
    RouterLink,
    DecimalPipe,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericIcon,
    GenericProgress,
    TPipe,
  ],
  template: `
    <generic-card padding="none" [class.compact]="compact()">
      <article class="card" [class.compact]="compact()">
        <header class="banner" [style.background-color]="bannerColor()">
          <h3 class="name" [title]="course().name">{{ course().name }}</h3>
          @if (course().period) {
            <span class="period">{{ course().period }}</span>
          }
        </header>

        <div class="body">
          @if (course().variant === 'student') {
            <ng-container *ngTemplateOutlet="studentContent" />
          } @else if (course().variant === 'professor') {
            <ng-container *ngTemplateOutlet="professorContent" />
          } @else if (course().variant === 'manager') {
            <ng-container *ngTemplateOutlet="managerContent" />
          }
        </div>

        <footer class="actions" [class.compact]="compact()">
          @if (course().actions && course().actions.length > 0) {
            @for (action of course().actions; track action.label) {
              <generic-button
                variant="ghost"
                size="sm"
                [routerLink]="action.routerLink"
                (click)="action.click?.()"
                [attr.aria-label]="action.ariaLabel"
              >
                {{ action.label }}
              </generic-button>
            }
          } @else {
            <ng-container *ngTemplateOutlet="defaultActions" />
          }
        </footer>
      </article>
    </generic-card>

    <ng-template #studentContent>
      <dl class="stats" [class.unknown]="!course().stats">
        <div class="stat lives">
          <dt class="sr-only">{{ 'courses.courseCard.lives' | t }}</dt>
          <dd>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M12 21s-7.5-4.6-9.5-9.2C1.1 8.4 3 5 6.4 5c2 0 3.6 1.1 4.6 2.7h2C14 6.1 15.6 5 17.6 5 21 5 22.9 8.4 21.5 11.8 19.5 16.4 12 21 12 21Z"
              />
            </svg>
            @if (course().stats; as stats) {
              {{ 'courses.courseCard.livesValue' | t: { lives: stats.lives, max: stats.maxLives } }}
            } @else {
              {{ 'courses.courseCard.livesUnknown' | t }}
            }
          </dd>
        </div>
        <div class="stat coins">
          <dt class="sr-only">{{ 'courses.courseCard.coins' | t }}</dt>
          <dd>
            @if (course().stats; as stats) {
              <b class="num">{{ stats.coins | number: '1.0-0' }}</b>
              {{
                (stats.coins === 1 ? 'courses.courseCard.coinOne' : 'courses.courseCard.coinOther')
                  | t
              }}
            } @else {
              <b class="num">—</b>
              {{ 'courses.courseCard.coinOther' | t }}
            }
          </dd>
        </div>
        <div class="stat xp">
          <dt class="sr-only">XP</dt>
          <dd>
            @if (course().stats?.xp; as xp) {
              <b class="num">{{ xp | number: '1.0-0' }}</b>
            } @else if (course().stats?.xp === 0) {
              <b class="num">0</b>
            } @else {
              <b class="num">—</b>
            }
            XP
          </dd>
        </div>
      </dl>

      @if (course().attendancePercent !== undefined && course().attendancePercent !== null) {
        <div class="attendance-preview">
          <generic-progress
            size="sm"
            [label]="'homeSummary.attendance.mine' | t"
            [value]="course().attendancePercent!"
            [max]="100"
            [showPercent]="true"
            [tone]="course().attendanceFlagged ? 'gold' : 'primary'"
          />
          @if (course().attendanceFlagged) {
            <generic-badge tone="gold" size="sm">
              {{ 'homeSummary.attendance.alert' | t }}
            </generic-badge>
          }
        </div>
      }
    </ng-template>

    <ng-template #professorContent>
      <div class="professor-metrics">
        <div class="metric">
          <span class="metric-label">{{ 'homeSummary.professor.flagged' | t }}</span>
          <generic-badge [tone]="(course().flaggedCount ?? 0) > 0 ? 'gold' : 'success'" size="sm">
            {{ course().flaggedCount ?? 0 }}
          </generic-badge>
        </div>
        <div class="metric">
          <span class="metric-label">{{ 'homeSummary.professor.pendingRequests' | t }}</span>
          <generic-badge [tone]="(course().pendingCount ?? 0) > 0 ? 'gold' : 'success'" size="sm">
            {{ course().pendingCount ?? 0 }}
          </generic-badge>
        </div>
      </div>
    </ng-template>

    <ng-template #managerContent>
      <div class="manager-metrics">
        <div class="metric">
          <span class="metric-label">{{ 'homeSummary.manager.activeStudents' | t }}</span>
          <generic-badge tone="primary" size="sm">
            {{ course().activeStudents ?? 0 }}
          </generic-badge>
        </div>
      </div>
    </ng-template>

    <ng-template #defaultActions>
      @if (course().variant === 'student') {
        <generic-button
          class="roadmap"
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
          class="enter"
          variant="primary"
          size="sm"
          type="button"
          [block]="!compact()"
          [attr.aria-label]="'dashboard.recentCourses.continue' + ': ' + course().name"
          (click)="opened.emit(course().id)"
        >
          {{ 'dashboard.recentCourses.continue' | t }}
          <span class="enter-arrow" aria-hidden="true">›</span>
        </generic-button>
      } @else if (course().variant === 'professor') {
        <a genericButton variant="primary" size="sm" [routerLink]="['/courses', course().id]">
          {{ 'homeSummary.openCourse' | t }}
        </a>
        <a
          genericButton
          variant="ghost"
          size="sm"
          [routerLink]="['/courses', course().id, 'grades']"
        >
          {{ 'homeSummary.professor.grades' | t }}
        </a>
      }
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
    }

    .card {
      display: flex;
      flex-direction: column;
      height: 100%;
      overflow: hidden;
    }

    .card.compact {
      min-height: auto;
    }

    .banner {
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      aspect-ratio: 1 / 1;
      padding: 1rem 1.125rem;
      background:
        repeating-linear-gradient(
          135deg,
          transparent 0 1rem,
          color-mix(in srgb, white 7%, transparent) 1rem 2rem
        ),
        linear-gradient(
          135deg,
          color-mix(in srgb, var(--tpi-primary) 45%, black),
          color-mix(in srgb, var(--tpi-primary) 65%, black)
        );
      color: white;
    }

    .banner[style*='background-color'] {
      background-image: none;
    }

    .name {
      margin: 0;
      font-size: 1.5rem;
      font-weight: 800;
      line-height: 1.15;
      color: white;
      overflow-wrap: anywhere;
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .period {
      font-size: var(--fs-small);
      opacity: 0.85;
      margin-top: 0.25rem;
    }

    .body {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 0.75rem;
      padding: 0.875rem 1rem;
    }

    .card.compact .body {
      gap: 0.5rem;
      padding: 0.5rem 0.75rem;
    }

    .stats {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.375rem 0.75rem;
      margin: 0;
      padding: 0.5rem 0.75rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-control, 6px);
      font-size: var(--fs-small);
    }

    .stat dd {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      margin: 0;
      font-variant-numeric: tabular-nums;
    }

    .lives dd {
      color: var(--tpi-danger);
      font-weight: 600;
    }

    .lives svg {
      width: 1rem;
      height: 1rem;
      fill: currentcolor;
    }

    .coins dd {
      color: var(--tpi-text-secondary);
    }

    .coins b {
      color: var(--accent-gold);
    }

    .xp dd {
      color: var(--tpi-primary);
      font-weight: 700;
    }

    .unknown .stat dd,
    .unknown .coins b {
      color: var(--tpi-text-secondary);
      font-weight: 400;
    }

    .attendance-preview {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding-top: 0.25rem;
    }

    .professor-metrics,
    .manager-metrics {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      align-items: center;
    }

    .metric {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
    }

    .metric-label {
      font-size: var(--fs-small);
      color: var(--tpi-text-secondary);
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      margin-top: auto;
      padding: 0.75rem 1rem;
      border-top: 1px solid var(--tpi-border);
    }

    .card.compact .actions {
      padding: 0.5rem 0.75rem;
    }

    .actions > generic-button {
      min-width: 0;
    }

    .roadmap {
      flex: 0 1 auto;
    }

    .enter {
      flex: 1 1 9rem;
    }

    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    @media (prefers-reduced-motion: no-preference) {
      generic-card {
        border-radius: var(--radius-card);
        transition:
          transform 0.18s var(--ease-out),
          box-shadow 0.18s var(--ease-out);
      }

      :host(:hover) generic-card {
        transform: translateY(-2px);
        box-shadow: var(--shadow-card);
      }

      .enter-arrow {
        display: inline-block;
        transition: transform 0.18s var(--ease-out);
      }

      :host(:hover) .enter-arrow {
        transform: translateX(3px);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GenericCourseCardComponent {
  readonly course = input.required<GenericCourseCardData>();
  readonly compact = input(false);
  readonly opened = output<string>();
  readonly openRoadmap = output<string>();
}
