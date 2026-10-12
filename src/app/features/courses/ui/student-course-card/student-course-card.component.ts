import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericCard, GenericIcon, ViewMode } from '@2026-p4-fe/ui';

import { StudentCourse, StudentProfessor } from '../../data-access/student-courses.models';

/**
 * Student course card of "Mis Cursos".
 *
 * Adopts the canonical Home course card style (header banner with diagonal stripes,
 * standardized `<dl class="stats">` for lives, coins, and XP, and generic-card wrapper
 * for arcade vs sober mode adaptation) while rendering cohort metadata configured in
 * creation and edition: description, modality, schedule/time, classroom, professors,
 * tags, and color accent.
 */
@Component({
  selector: 'app-student-course-card',
  standalone: true,
  imports: [DecimalPipe, GenericBadge, GenericButton, GenericCard, GenericIcon],
  template: `
    @if (view() === 'list') {
      <generic-card padding="none">
        <article class="row-card" [style.--course-accent]="course().color || 'var(--tpi-primary)'">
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
                  @if (course().classroom) {
                    <generic-badge tone="neutral" size="sm">
                      Aula: {{ course().classroom }}
                    </generic-badge>
                  }
                </div>
              </div>
              <div class="meta-schedule-row">
                @if (course().startTime && course().endTime) {
                  <span class="schedule-text">
                    <generic-icon name="clock" [size]="14" />
                    {{ course().startTime }} – {{ course().endTime }}
                  </span>
                }
                <span class="period-text">
                  <generic-icon name="clock" [size]="14" />
                  {{ course().period }}
                </span>
              </div>
            </header>

            @if (course().description) {
              <p class="course-desc">{{ course().description }}</p>
            }

            <dl class="stats" [class.unknown]="!course().stats">
              <div class="stat lives">
                <dt class="sr-only">Vidas</dt>
                <dd>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M12 21s-7.5-4.6-9.5-9.2C1.1 8.4 3 5 6.4 5c2 0 3.6 1.1 4.6 2.7h2C14 6.1 15.6 5 17.6 5 21 5 22.9 8.4 21.5 11.8 19.5 16.4 12 21 12 21Z"
                    />
                  </svg>
                  @if (course().stats; as stats) {
                    {{ stats.lives }} / {{ stats.maxLives }} Vidas
                  } @else {
                    — Vidas
                  }
                </dd>
              </div>
              <div class="stat coins">
                <dt class="sr-only">Monedas</dt>
                <dd>
                  @if (course().stats; as stats) {
                    <b class="num">{{ stats.coins | number: '1.0-0' }}</b>
                    {{ stats.coins === 1 ? 'moneda' : 'monedas' }}
                  } @else {
                    <b class="num">—</b>
                    monedas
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
              <span class="enter-arrow" aria-hidden="true">→</span>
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
        </article>
      </generic-card>
    } @else {
      <generic-card padding="none">
        <article class="card" [style.--banner-accent]="course().color || null">
          <header class="banner">
            <div class="banner-top">
              <div class="banner-badges">
                @if (course().modality) {
                  <span class="banner-badge">{{ modalityLabel() }}</span>
                }
                @if (course().classroom) {
                  <span
                    class="banner-badge classroom-badge"
                    [title]="'Aula: ' + course().classroom"
                  >
                    {{ course().classroom }}
                  </span>
                }
              </div>
              <div class="banner-timing">
                @if (course().startTime && course().endTime) {
                  <span class="banner-time">{{ course().startTime }} – {{ course().endTime }}</span>
                }
                <span class="banner-period">{{ course().period }}</span>
              </div>
            </div>
            <h3 class="name" [title]="course().name">{{ course().name }}</h3>
          </header>

          <div class="body">
            @if (course().description) {
              <p class="course-desc">{{ course().description }}</p>
            }

            <dl class="stats" [class.unknown]="!course().stats">
              <div class="stat lives">
                <dt class="sr-only">Vidas</dt>
                <dd>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M12 21s-7.5-4.6-9.5-9.2C1.1 8.4 3 5 6.4 5c2 0 3.6 1.1 4.6 2.7h2C14 6.1 15.6 5 17.6 5 21 5 22.9 8.4 21.5 11.8 19.5 16.4 12 21 12 21Z"
                    />
                  </svg>
                  @if (course().stats; as stats) {
                    {{ stats.lives }} / {{ stats.maxLives }} Vidas
                  } @else {
                    — Vidas
                  }
                </dd>
              </div>
              <div class="stat coins">
                <dt class="sr-only">Monedas</dt>
                <dd>
                  @if (course().stats; as stats) {
                    <b class="num">{{ stats.coins | number: '1.0-0' }}</b>
                    {{ stats.coins === 1 ? 'moneda' : 'monedas' }}
                  } @else {
                    <b class="num">—</b>
                    monedas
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

            <div class="actions">
              <generic-button
                class="enter"
                variant="primary"
                size="md"
                type="button"
                [block]="true"
                [ariaLabel]="enterLabel() + ': ' + course().name"
                (click)="opened.emit(course().id)"
              >
                {{ enterLabel() }}
                <span class="enter-arrow" aria-hidden="true">›</span>
              </generic-button>
              <generic-button
                variant="secondary"
                size="md"
                type="button"
                [ariaLabel]="'Chat del curso: ' + course().name"
                (click)="chatOpened.emit(course().id)"
              >
                Chat
              </generic-button>
            </div>
          </div>
        </article>
      </generic-card>
    }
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

    .banner {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-height: 7.5rem;
      padding: 1rem 1.25rem;
      background:
        repeating-linear-gradient(
          135deg,
          transparent 0 1.1rem,
          color-mix(in srgb, white 7%, transparent) 1.1rem 2.2rem
        ),
        linear-gradient(
          135deg,
          color-mix(in srgb, var(--banner-accent, var(--tpi-primary)) 45%, black),
          color-mix(in srgb, var(--banner-accent, var(--tpi-primary)) 65%, black)
        );
      color: white;
    }

    .banner-top {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 0.5rem;
      flex-wrap: wrap;
    }

    .banner-badges {
      display: flex;
      align-items: center;
      gap: 0.35rem;
      flex-wrap: wrap;
    }

    .banner-timing {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-left: auto;
      font-size: 0.75rem;
      color: rgba(255, 255, 255, 0.85);
      font-variant-numeric: tabular-nums;
    }

    .banner-time {
      opacity: 0.9;
    }

    .banner-badge {
      display: inline-flex;
      align-items: center;
      padding: 0.15rem 0.45rem;
      background: rgba(255, 255, 255, 0.2);
      backdrop-filter: blur(4px);
      border-radius: 999px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      font-size: 0.6875rem;
    }

    .classroom-badge {
      background: rgba(255, 255, 255, 0.15);
      text-transform: none;
      font-weight: 500;
    }

    .banner-period {
      white-space: nowrap;
    }

    .name {
      margin: 0;
      font-size: 1.5rem;
      font-weight: 800;
      line-height: 1.2;
      color: white;
      overflow-wrap: anywhere;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .body {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 0.875rem;
      padding: 1.25rem;
    }

    .course-desc {
      margin: 0;
      font-size: var(--fs-small);
      color: var(--tpi-text-secondary);
      line-height: 1.45;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .stats {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 0.75rem;
      margin: 0;
      padding: 0.625rem 0.875rem;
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

    .teaching-team {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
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
      background: var(--tpi-surface, rgba(255, 255, 255, 0.05));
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
      width: 1.15rem;
      height: 1.15rem;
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

    .actions {
      display: flex;
      gap: 0.5rem;
      margin-top: auto;
    }

    .enter {
      flex: 1;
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

    /* List row layout */
    .row-card {
      padding: 1.25rem;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 1.25rem;
      border-left: var(--border-width, 3px) solid var(--course-accent, var(--tpi-primary));
    }

    .row-main {
      display: flex;
      flex-direction: column;
      gap: 0.625rem;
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

    .course-name {
      margin: 0;
      font-size: var(--fs-body);
      font-weight: 700;
    }

    .badges-group {
      display: flex;
      align-items: center;
      gap: 0.35rem;
      flex-wrap: wrap;
    }

    .meta-schedule-row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      font-size: 0.8rem;
      color: var(--tpi-text-secondary);
      flex-wrap: wrap;
    }

    .schedule-text,
    .period-text {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }

    .row-action {
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;
      margin-top: 0.25rem;
    }

    @media (max-width: 48rem) {
      .row-card {
        grid-template-columns: 1fr;
      }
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
export class StudentCourseCardComponent {
  readonly course = input.required<StudentCourse>();
  readonly view = input<ViewMode>('cards');
  readonly enterLabel = input.required<string>();
  readonly opened = output<string>();
  readonly chatOpened = output<string>();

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
