import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericIcon,
  GenericProgress,
  ViewMode,
} from '@2026-p4-fe/ui';

import { ExternalGroupsPanelComponent } from '../../../notifications/ui/external-groups-panel/external-groups-panel.component';
import { StudentCourse, StudentProfessor } from '../../data-access/student-courses.models';

const NUMBER = new Intl.NumberFormat('es-AR');

/**
 * Student course card of "Mis Cursos".
 *
 * Displays all visible course information for the student:
 * - Course title, description, modality, and period
 * - Gamification stats HUD (lives, coins, XP, level and inventory link)
 * - Teaching staff team displayed naturally without tables
 * - Visible sections and activities preview
 * - Action button to enter / continue the course
 * - Telegram and Discord join links when that cohort has a group
 */
@Component({
  selector: 'app-student-course-card',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericIcon,
    GenericProgress,
    ExternalGroupsPanelComponent,
  ],
  template: `
    @if (view() === 'list') {
      <generic-card padding="md" class="card-wrapper">
        <article class="row-card" [style.--course-accent]="course().color || 'var(--tpi-primary)'">
          <div class="color-accent-bar" aria-hidden="true"></div>
          <div class="row-main">
            <header class="row-header">
              <div class="row-title-group">
                <h3 class="course-name">{{ course().name }}</h3>
                <div class="badges-group">
                  <generic-badge [tone]="course().active ? 'success' : 'neutral'" size="sm">
                    {{ course().active ? 'En curso' : 'Archivada' }}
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
              <div class="gamification-hud" aria-label="Progreso y estadísticas del curso">
                <div class="hud-item" title="Vidas disponibles">
                  <span class="hud-label">
                    <generic-icon name="heart" [size]="14" />
                    Vidas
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

                <div class="hud-item hud-item-currency" title="Monedas acumuladas">
                  <span class="hud-label">
                    <generic-icon name="coin" [size]="14" />
                    Monedas
                  </span>
                  <span class="hud-val gold-text">{{ formattedCoins() }}</span>
                </div>

                <div class="hud-item" title="Inventario y mochila">
                  <span class="hud-label">
                    <generic-icon name="bag" [size]="14" />
                    Mochila
                  </span>
                  <a
                    class="hud-inventory-btn"
                    [routerLink]="['/accounting/inventory']"
                    [queryParams]="{ course: course().id }"
                    title="Ver inventario y mochila del curso"
                    aria-label="Ver inventario y mochila del curso"
                    (click)="$event.stopPropagation()"
                  >
                    <span>Ver mochila</span>
                  </a>
                </div>

                @if (hasXpMetrics()) {
                  <div class="hud-item xp-item" title="Nivel y experiencia">
                    <div class="xp-header">
                      <span class="hud-label">
                        <generic-icon name="star" [size]="14" />
                        Nivel {{ stats.level }}
                      </span>
                      <span class="hud-val xp-val">
                        {{ stats.currentXp }}/{{ stats.levelXp }} XP
                      </span>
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

            @if (course().professors && course().professors!.length > 0) {
              <div class="teaching-team" aria-label="Equipo docente">
                <span class="team-label">Equipo docente:</span>
                <div class="professors-chips">
                  @for (prof of course().professors; track prof.id ?? prof.email ?? prof.name) {
                    <div
                      class="prof-chip"
                      [class.is-current-user]="isProfCurrentUser(prof)"
                      [title]="prof.email || prof.name"
                    >
                      <span class="prof-avatar">{{ profInitial(prof.name) }}</span>
                      <span class="prof-name">
                        {{ prof.name }}
                        @if (isProfCurrentUser(prof)) {
                          <strong class="you-badge">(tú)</strong>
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
              <div class="tags-group" aria-label="Etiquetas del curso">
                @for (tag of course().tags; track tag) {
                  <span class="tag-chip">#{{ tag }}</span>
                }
              </div>
            }
          </div>

          <div class="row-action">
            <generic-button
              variant="primary"
              size="sm"
              type="button"
              [ariaLabel]="enterLabel() + ': ' + course().name"
              (click)="opened.emit(course().id)"
            >
              {{ enterLabel() }}
            </generic-button>
            <generic-button
              variant="secondary"
              size="sm"
              type="button"
              [ariaLabel]="'Chat del curso: ' + course().name"
              (click)="chatOpened.emit(course().id)"
            >
              Chat
            </generic-button>
          </div>
          <app-external-groups-panel
            class="row-groups"
            [courseId]="course().id"
            [canConfigure]="false"
          />
        </article>
      </generic-card>
    } @else {
      <article
        class="cohort-card grid-card"
        [class.status-active]="course().active"
        [class.status-archived]="!course().active"
        [class.has-color]="!!course().color"
        [style.--cohort-color]="course().color || null"
        [style.--course-accent]="course().color || 'var(--tpi-primary)'"
      >
        <div class="card-accent-bar" aria-hidden="true"></div>

        <header class="card-header">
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
                <span class="badge-text">{{ course().active ? 'Activa' : 'Archivada' }}</span>
              </span>
            </generic-badge>
            @if (course().modality) {
              <generic-badge tone="primary" size="sm">
                {{ modalityLabel() }}
              </generic-badge>
            }
          </div>
        </header>

        <div class="card-body">
          @if (course().description) {
            <p class="course-description">{{ course().description }}</p>
          }

          <div class="meta-chips-grid">
            @if (course().period) {
              <div class="info-chip dates-chip" aria-label="Período de cursada">
                <generic-icon name="clock" [size]="16" />
                <div class="chip-content">
                  <span class="chip-label">Período</span>
                  <span class="chip-value dates-text">{{ course().period }}</span>
                </div>
              </div>
            }

            @if (course().stats; as stats) {
              <div class="gamification-hud" aria-label="Progreso y estadísticas del curso">
                <div class="hud-item" title="Vidas disponibles">
                  <span class="hud-label">
                    <generic-icon name="heart" [size]="13" />
                    Vidas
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

                <div class="hud-item hud-item-currency" title="Monedas acumuladas">
                  <div class="currency-and-inventory">
                    <div class="currency-group">
                      <span class="hud-label">
                        <generic-icon name="coin" [size]="13" />
                        Monedas
                      </span>
                      <span class="hud-val gold-text">{{ formattedCoins() }}</span>
                    </div>
                    <a
                      class="hud-inventory-btn"
                      [routerLink]="['/accounting/inventory']"
                      [queryParams]="{ course: course().id }"
                      title="Ver inventario y mochila del curso"
                      aria-label="Ver inventario y mochila del curso"
                      (click)="$event.stopPropagation()"
                    >
                      <generic-icon name="bag" [size]="13" />
                      <span>Mochila</span>
                    </a>
                  </div>
                </div>

                @if (hasXpMetrics()) {
                  <div class="hud-item xp-item" title="Nivel y experiencia">
                    <div class="xp-header">
                      <span class="hud-label">
                        <generic-icon name="star" [size]="13" />
                        Nivel {{ stats.level }}
                      </span>
                      <span class="hud-val xp-val">
                        {{ stats.currentXp }}/{{ stats.levelXp }} XP
                      </span>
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

            @if (course().professors && course().professors!.length > 0) {
              <div class="teaching-team" aria-label="Equipo docente">
                <span class="team-label">Equipo docente:</span>
                <div class="professors-chips">
                  @for (prof of course().professors; track prof.id ?? prof.email ?? prof.name) {
                    <div
                      class="prof-chip"
                      [class.is-current-user]="isProfCurrentUser(prof)"
                      [title]="prof.email || prof.name"
                    >
                      <span class="prof-avatar">{{ profInitial(prof.name) }}</span>
                      <span class="prof-name">
                        {{ prof.name }}
                        @if (isProfCurrentUser(prof)) {
                          <strong class="you-badge">(tú)</strong>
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
          </div>

          @if (course().tags && course().tags!.length > 0) {
            <div class="tags-group" aria-label="Etiquetas del curso">
              @for (tag of course().tags; track tag) {
                <span class="tag-chip">#{{ tag }}</span>
              }
            </div>
          }
        </div>

        <app-external-groups-panel
          class="grid-groups"
          [courseId]="course().id"
          [canConfigure]="false"
        />

        <footer class="card-footer grid-foot">
          <div class="actions">
            <generic-button
              variant="primary"
              size="sm"
              type="button"
              [ariaLabel]="enterLabel() + ': ' + course().name"
              (click)="opened.emit(course().id)"
            >
              {{ enterLabel() }}
            </generic-button>
            <generic-button
              variant="secondary"
              size="sm"
              type="button"
              [ariaLabel]="'Chat del curso: ' + course().name"
              (click)="chatOpened.emit(course().id)"
            >
              Chat
            </generic-button>
          </div>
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

      .cohort-card {
        position: relative;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        height: 100%;
        padding: 1.25rem;
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: 12px;
        overflow: hidden;
        transition:
          transform 0.15s ease,
          border-color 0.15s ease,
          box-shadow 0.15s ease;
      }

      .cohort-card:hover {
        transform: translateY(-2px);
        border-color: var(--border-highlight);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
      }

      .card-accent-bar {
        position: absolute;
        inset: 0 0 auto 0;
        height: 4px;
        background: var(--border-subtle);
      }

      .status-active .card-accent-bar {
        background: var(--accent-success-fill, #22c55e);
      }

      .status-archived .card-accent-bar {
        background: var(--border-subtle);
      }

      .cohort-card.has-color {
        background: linear-gradient(
          160deg,
          color-mix(in srgb, var(--cohort-color) 22%, var(--bg-surface)) 0%,
          color-mix(in srgb, var(--cohort-color) 8%, var(--bg-surface)) 100%
        );
        border-color: color-mix(in srgb, var(--cohort-color) 55%, var(--border-subtle));
      }

      .cohort-card.has-color:hover {
        border-color: var(--cohort-color);
      }

      .cohort-card.has-color .card-accent-bar {
        background: var(--cohort-color);
      }

      .cohort-card.has-color .card-header,
      .cohort-card.has-color .card-footer {
        border-color: color-mix(in srgb, var(--cohort-color) 35%, var(--border-subtle));
      }

      .cohort-card.has-color .info-chip {
        background: color-mix(in srgb, var(--cohort-color) 12%, var(--bg-surface-alt));
        border-color: color-mix(in srgb, var(--cohort-color) 35%, var(--border-subtle));
      }

      .card-header {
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
        align-items: center;
        gap: 0.35rem;
        flex-shrink: 0;
      }

      .badge-content {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
      }

      .card-body {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        padding: 0.75rem 0;
        flex-grow: 1;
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

      .meta-chips-grid {
        display: grid;
        gap: 0.5rem;
      }

      .info-chip {
        display: inline-flex;
        align-items: center;
        gap: 0.65rem;
        padding: 0.5rem 0.75rem;
        background: var(--bg-surface-alt, rgba(255, 255, 255, 0.03));
        border: 1px solid var(--border-subtle);
        border-radius: 8px;
        font-size: 0.8125rem;
      }

      .chip-content {
        display: flex;
        flex-direction: column;
      }

      .chip-label {
        font-size: 0.6875rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--tpi-text-secondary);
        font-weight: 600;
      }

      .dates-text {
        font-size: 0.8125rem;
        font-weight: 600;
        color: var(--tpi-text);
      }

      .row-groups {
        grid-column: 1 / -1;
      }

      .grid-groups {
        display: block;
      }

      .card-footer {
        padding-top: 0.75rem;
        border-top: 1px solid var(--border-subtle);
      }

      .card-footer .actions,
      .grid-foot {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 0.5rem;
      }

      /* Gamification HUD */
      .gamification-hud {
        display: grid;
        gap: 0.5rem;
        padding: 0.5rem 0.75rem;
        background: var(--tpi-bg-subtle, rgba(255, 255, 255, 0.04));
        border: 1px solid var(--tpi-border);
        border-radius: 8px;
        margin-top: 0.15rem;
        overflow: hidden;
      }

      .grid-card .gamification-hud {
        grid-template-columns: 1fr 1fr;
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

      .currency-and-inventory {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 0.5rem;
        width: 100%;
      }

      .currency-group {
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
        min-width: 0;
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
        margin-bottom: 0.05rem;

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

      /* Teaching Team */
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

      .professors-chips,
      .tutors-chips-group {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        flex-wrap: wrap;
      }

      .prof-chip,
      .tutor-chip {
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

      .prof-chip.is-current-user,
      .tutor-chip.is-current-user {
        background: color-mix(in srgb, var(--tpi-primary) 15%, var(--tpi-surface));
        border-color: color-mix(in srgb, var(--tpi-primary) 40%, var(--tpi-border));
        font-weight: 500;
      }

      .prof-avatar,
      .tutor-avatar {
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

      .prof-role,
      .tutor-role {
        font-size: 0.7rem;
        color: var(--tpi-text-secondary);
      }

      .tags-group {
        display: flex;
        align-items: center;
        gap: 0.35rem;
        flex-wrap: wrap;
        margin-top: 0.15rem;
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

      .section-chip {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        padding: 0.15rem 0.45rem;
        background: var(--tpi-bg-card, rgba(255, 255, 255, 0.05));
        border: 1px solid var(--tpi-border);
        border-radius: 4px;
        font-size: 0.75rem;
        color: var(--tpi-text);
      }

      .sec-count {
        color: var(--tpi-text-secondary);
        font-size: 0.7rem;
      }

      /* Row / List layout */
      .card-wrapper {
        position: relative;
        overflow: hidden;
        transition:
          transform 0.15s ease,
          box-shadow 0.15s ease;
      }

      .card-wrapper:hover {
        transform: translateY(-2px);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
      }

      .color-accent-bar {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 4px;
        background: var(--course-accent, var(--tpi-primary));
      }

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

      @media (max-width: 48rem) {
        .row-card {
          grid-template-columns: 1fr;
        }

        .row-action {
          display: flex;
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

  protected readonly formattedCoins = computed(() =>
    NUMBER.format(this.course().stats?.coins ?? 0),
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
    const mod = (this.course().modality ?? '').toUpperCase();
    if (mod === 'VIRTUAL') return 'Virtual';
    if (mod === 'PRESENTIAL' || mod === 'PRESENCIAL') return 'Presencial';
    if (mod === 'HYBRID' || mod === 'HIBRIDA') return 'Híbrida';
    return this.course().modality ?? '';
  });

  protected profInitial(name: string): string {
    const trimmed = name.trim();
    return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() : 'P';
  }

  protected isProfCurrentUser(prof: StudentProfessor): boolean {
    return Boolean(prof.isCurrentUser);
  }
}
