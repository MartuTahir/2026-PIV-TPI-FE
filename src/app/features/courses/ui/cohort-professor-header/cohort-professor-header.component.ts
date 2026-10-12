import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericBadge, GenericButton, GenericIcon, GenericProgress } from '@2026-p4-fe/ui';

import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { cohortDisplayName, readCohortSettings } from '../../data-access/cohort-settings.models';
import {
  CohortTutorInfo,
  CurrentUserIdentity,
  extractTutorsList,
} from '../../data-access/cohort-tutors.util';
import { CohortStatus } from '../../data-access/course-cohort.models';
import { StudentCourseStats } from '../../data-access/student-courses.models';

import { TPipe } from '../../../../core/i18n';
const NUMBER = new Intl.NumberFormat('es-AR');

interface StatusConfig {
  label: string;
  tone: 'green' | 'gold' | 'neutral';
  icon: 'check' | 'clock' | 'folder';
  ariaLabel: string;
}

const STATUS_CONFIGS: Record<CohortStatus, StatusConfig> = {
  ACTIVE: {
    label: 'Activa',
    tone: 'green',
    icon: 'check',
    ariaLabel: 'Estado de la cohorte: Activa',
  },
  DRAFT: {
    label: 'Borrador',
    tone: 'gold',
    icon: 'clock',
    ariaLabel: 'Estado de la cohorte: Borrador',
  },
  ARCHIVED: {
    label: 'Archivada',
    tone: 'neutral',
    icon: 'folder',
    ariaLabel: 'Estado de la cohorte: Archivada',
  },
};

/**
 * Presentational header component for the professor and student cohort layout.
 * Shows cohort metadata, lifecycle status, role badge, roadmap navigation, gamification HUD, and invitation code.
 */
@Component({
  selector: 'app-cohort-professor-header',
  standalone: true,
  imports: [TPipe, RouterLink, GenericBadge, GenericButton, GenericIcon, GenericProgress],
  template: `
    <header class="cohort-header" role="banner">
      <div class="top-nav-bar">
        <generic-button
          variant="ghost"
          size="sm"
          [attr.aria-label]="'courses.profHeader.volverAlListadoDeMis' | t"
          (click)="onBack()"
        >
          <span class="back-button-content">
            <span aria-hidden="true">←</span>
            <span>{{ 'courses.profHeader.volverAMisCursos' | t }}</span>
          </span>
        </generic-button>

        <generic-button
          variant="primary"
          size="sm"
          [attr.aria-label]="'courses.profHeader.abrirElCursoEnModo' | t"
          (click)="openRoadmap.emit()"
        >
          <span class="back-button-content">
            <generic-icon name="star" [size]="14" />
            <span>{{ 'courses.profHeader.modoAventuraRoadmap3d' | t }}</span>
          </span>
        </generic-button>
      </div>

      <div class="header-grid">
        <div class="header-left-col">
          <div class="titles-row">
            @if (settings().color) {
              <span
                class="color-mark"
                [style.background]="settings().color"
                aria-hidden="true"
              ></span>
            }
            <h1 class="course-title">{{ displayName() }}</h1>
            @if (displayName() !== cohort().courseBaseName) {
              <span class="course-base-name">{{ cohort().courseBaseName }}</span>
            }
            <div
              class="badges-row"
              role="group"
              [attr.aria-label]="'courses.profHeader.estadosYPermisosDeLa' | t"
            >
              <generic-badge
                [tone]="statusInfo().tone"
                appearance="solid"
                size="sm"
                [attr.aria-label]="statusInfo().ariaLabel"
              >
                <span class="badge-content">
                  <generic-icon [name]="statusInfo().icon" [size]="14" />
                  <span>{{ statusInfo().label }}</span>
                </span>
              </generic-badge>

              <generic-badge
                [tone]="isStudent() ? 'primary' : canWrite() ? 'cyan' : 'neutral'"
                appearance="outline"
                size="sm"
                [attr.aria-label]="(isStudent() ? 'Rol: ' : 'Permiso docente: ') + roleLabel()"
              >
                <span class="badge-content">
                  <generic-icon name="user" [size]="14" />
                  <span>{{ roleLabel() }}</span>
                </span>
              </generic-badge>
            </div>
          </div>

          @if (settings().description) {
            <p class="course-description">{{ settings().description }}</p>
          }

          <div
            class="meta-chips-row"
            [attr.aria-label]="'courses.profHeader.informacionDeLaCursada' | t"
          >
            <span class="meta-chip date-chip">
              <generic-icon name="clock" [size]="14" />
              <span>
                {{
                  'courses.profHeader.periodoFormattedstartdateFormattedenddate'
                    | t
                      : {
                          formattedStartDate: formattedStartDate(),
                          formattedEndDate: formattedEndDate(),
                        }
                }}
              </span>
            </span>
            @if (settings().modality) {
              <span class="meta-chip">
                <generic-icon name="book" [size]="14" />
                <span>
                  {{
                    'courses.profHeader.modalidadModalitylabel'
                      | t: { modalityLabel: modalityLabel() }
                  }}
                </span>
              </span>
            }
            @if (settings().startTime && settings().endTime) {
              <span class="meta-chip">
                <generic-icon name="clock" [size]="14" />
                <span>
                  {{
                    'courses.profHeader.horarioStarttimeAEndtime'
                      | t: { startTime: settings().startTime, endTime: settings().endTime }
                  }}
                </span>
              </span>
            }
            @if (settings().classroom) {
              <span class="meta-chip">
                <generic-icon name="folder" [size]="14" />
                <span>
                  {{ 'courses.profHeader.aulaClassroom' | t: { classroom: settings().classroom } }}
                </span>
              </span>
            }
            @for (tag of settings().tags; track tag) {
              <span class="meta-chip tag-chip">#{{ tag }}</span>
            }
          </div>

          @if (tutorsList().length > 0) {
            <div class="tutors-section" [attr.aria-label]="'courses.profHeader.equipoDocente' | t">
              <span class="tutors-label">{{ 'courses.profHeader.equipoDocente2' | t }}</span>
              <div class="tutors-chips-group">
                @for (tutor of tutorsList(); track tutor.id ?? tutor.email ?? tutor.name) {
                  <div
                    class="tutor-chip"
                    [class.is-current-user]="tutor.isCurrentUser"
                    [title]="tutor.email || tutor.name"
                  >
                    <span class="tutor-avatar">{{ tutorInitial(tutor.name) }}</span>
                    <span class="tutor-name">
                      {{ tutor.name }}
                      @if (tutor.isCurrentUser) {
                        <strong class="you-badge">{{ 'courses.profHeader.tu' | t }}</strong>
                      }
                    </span>
                    @if (tutor.role) {
                      <span class="tutor-role">({{ tutor.role }})</span>
                    }
                  </div>
                }
              </div>
            </div>
          }
        </div>

        <div class="header-right-col">
          @if (isStudent() && studentStats(); as stats) {
            <div
              class="student-hud-panel"
              [attr.aria-label]="'courses.profHeader.tusEstadisticasEnEstaAsignatura' | t"
            >
              <div class="hud-item" [title]="'courses.profHeader.vidasDisponibles' | t">
                <span class="hud-label">
                  <generic-icon name="heart" [size]="14" />
                  <span>{{ 'courses.profHeader.vidas' | t }}</span>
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

              <div class="hud-item" [title]="'courses.profHeader.monedasAcumuladas' | t">
                <span class="hud-label">
                  <generic-icon name="coin" [size]="14" />
                  <span>{{ 'courses.profHeader.monedas' | t }}</span>
                </span>
                <span class="hud-val gold-text">{{ formattedCoins() }}</span>
              </div>

              @if (hasXpMetrics()) {
                <div class="hud-item xp-item" [title]="'courses.profHeader.nivelYExperiencia' | t">
                  <span class="hud-label">
                    <generic-icon name="star" [size]="14" />
                    <span>
                      {{ 'courses.profHeader.nivelLevel' | t: { level: stats.level ?? 0 } }}
                    </span>
                  </span>
                  <div class="xp-bar-wrap">
                    <div
                      class="xp-progress-bar"
                      role="progressbar"
                      [attr.aria-valuenow]="stats.currentXp"
                      aria-valuemin="0"
                      [attr.aria-valuemax]="stats.levelXp"
                    >
                      <span class="xp-fill" [style.width.%]="xpPercent()"></span>
                    </div>
                    <span class="hud-val xp-val">
                      {{
                        'courses.profHeader.currentxpLevelxpXp'
                          | t: { currentXp: stats.currentXp ?? 0, levelXp: stats.levelXp ?? 0 }
                      }}
                    </span>
                  </div>
                </div>
              }

              <div
                class="hud-item hud-inventory-item"
                [title]="'courses.profHeader.mochilaEInventarioDelCurso' | t"
              >
                <a
                  class="hud-inventory-link"
                  [routerLink]="['/accounting/inventory']"
                  [queryParams]="{ course: cohort().id }"
                  [title]="'courses.profHeader.verInventarioYEquipamientoDel' | t"
                  [attr.aria-label]="'courses.profHeader.verInventarioYEquipamientoDel' | t"
                >
                  <generic-icon name="bag" [size]="16" />
                  <span>{{ 'courses.profHeader.mochila' | t }}</span>
                </a>
              </div>
            </div>
          }

          @if (!isStudent() && cohort().invitationCode) {
            <div
              class="invitation-card"
              [attr.aria-label]="'courses.profHeader.codigoDeInvitacionDeLa' | t"
            >
              <div class="invitation-label-row">
                <generic-icon name="link" [size]="14" />
                <span class="invitation-title">
                  {{ 'courses.profHeader.codigoDeInvitacion' | t }}
                </span>
              </div>
              <div class="invitation-action-row">
                <code
                  class="invitation-code"
                  [attr.aria-label]="'Código ' + cohort().invitationCode"
                >
                  {{ cohort().invitationCode }}
                </code>
                <generic-button
                  variant="ghost"
                  size="sm"
                  [attr.aria-label]="'Copiar código de invitación ' + cohort().invitationCode"
                  (click)="copyCode()"
                >
                  {{ copySuccess() ? '¡Copiado!' : 'Copiar' }}
                </generic-button>
                @if (canWrite()) {
                  <generic-button
                    variant="ghost"
                    size="sm"
                    [attr.aria-label]="'courses.profHeader.regenerarCodigoDeInvitacion' | t"
                    [disabled]="regenerating()"
                    (click)="regenerate.emit()"
                  >
                    {{ regenerating() ? 'Regenerando...' : 'Regenerar' }}
                  </generic-button>
                }
              </div>
              @if (regenerateError()) {
                <p class="invitation-error" role="alert">{{ regenerateError() }}</p>
              }
            </div>
          }
        </div>
      </div>
    </header>
  `,
  styles: `
    :host {
      display: block;
      background: var(--tpi-surface);
      border-bottom: 1px solid var(--tpi-border);
      padding: 1.25rem 1.5rem 1.25rem;
      color: var(--tpi-text);
    }

    .cohort-header {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
      max-width: 80rem;
      margin: 0 auto;
    }

    .top-nav-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      flex-wrap: wrap;
    }

    .back-button-content {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      font-weight: 500;
    }

    .header-grid {
      display: grid;
      grid-template-columns: 1fr auto;
      align-items: start;
      gap: 2rem;
    }

    .header-left-col {
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
      min-width: 0;
    }

    .titles-row {
      display: flex;
      align-items: center;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .course-title {
      margin: 0;
      font-size: clamp(1.4rem, 2.5vw, 1.875rem);
      font-weight: 700;
      color: var(--tpi-text);
      letter-spacing: -0.01em;
    }

    .color-mark {
      width: 0.875rem;
      height: 0.875rem;
      border-radius: 50%;
      flex-shrink: 0;
    }

    .course-base-name {
      font-size: 0.875rem;
      color: var(--tpi-text-secondary);
    }

    .badges-row {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
    }

    .badge-content {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }

    .course-description {
      margin: 0;
      font-size: 0.95rem;
      line-height: 1.55;
      color: var(--tpi-text-secondary);
      max-width: 54rem;
    }

    .meta-chips-row {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
      font-size: 0.85rem;
      color: var(--tpi-text-secondary);
    }

    .meta-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.25rem 0.65rem;
      background: color-mix(in srgb, var(--tpi-text) 5%, var(--tpi-surface));
      border: 1px solid var(--tpi-border);
      border-radius: 9999px;
      font-size: 0.8rem;
    }

    .tag-chip {
      color: var(--tpi-primary);
      font-weight: 500;
      background: color-mix(in srgb, var(--tpi-primary) 10%, var(--tpi-surface));
      border-color: color-mix(in srgb, var(--tpi-primary) 25%, var(--tpi-border));
    }

    /* Tutors / Teaching Staff */
    .tutors-section {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      flex-wrap: wrap;
      margin-top: 0.15rem;
    }

    .tutors-label {
      font-size: 0.8rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--tpi-text-secondary);
    }

    .tutors-chips-group {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .tutor-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.2rem 0.6rem;
      background: var(--tpi-bg-card, rgba(255, 255, 255, 0.05));
      border: 1px solid var(--tpi-border);
      border-radius: 9999px;
      font-size: 0.8rem;
      color: var(--tpi-text);
    }

    .tutor-chip.is-current-user {
      background: color-mix(in srgb, var(--tpi-primary) 15%, var(--tpi-surface));
      border-color: color-mix(in srgb, var(--tpi-primary) 40%, var(--tpi-border));
      font-weight: 500;
    }

    .tutor-avatar {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 1.35rem;
      height: 1.35rem;
      background: var(--tpi-primary);
      color: #fff;
      font-size: 0.7rem;
      font-weight: bold;
      border-radius: 50%;
    }

    .you-badge {
      font-size: 0.75rem;
      font-weight: 700;
      color: var(--tpi-primary);
      margin-left: 0.2rem;
    }

    .tutor-role {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary);
    }

    /* Right Column: Gamification HUD or Invitation Card */
    .header-right-col {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      align-items: flex-end;
    }

    .student-hud-panel {
      display: flex;
      align-items: center;
      gap: 1.25rem;
      padding: 0.75rem 1.15rem;
      background: color-mix(in srgb, var(--tpi-text) 4%, var(--tpi-surface));
      border: 1px solid var(--tpi-border);
      border-radius: 12px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
    }

    .hud-item {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .hud-label {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--tpi-text-secondary);
    }

    .hud-hearts {
      display: flex;
      align-items: center;
      gap: 0.45rem;
    }

    .hud-val {
      font-size: 0.875rem;
      font-weight: 700;
      color: var(--tpi-text);
    }

    .gold-text {
      color: var(--tpi-gold, #f59e0b);
    }

    .xp-item {
      min-width: 9rem;
    }

    .xp-bar-wrap {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .xp-progress-bar {
      width: 100%;
      height: 6px;
      background: var(--tpi-border, rgba(255, 255, 255, 0.15));
      border-radius: 999px;
      overflow: hidden;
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
      font-weight: 500;
      color: var(--tpi-text-secondary);
    }

    .hud-inventory-item {
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .hud-inventory-link {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.4rem 0.75rem;
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--tpi-text);
      background: color-mix(in srgb, var(--tpi-primary, #6366f1) 10%, transparent);
      border: 1px solid color-mix(in srgb, var(--tpi-primary, #6366f1) 25%, var(--tpi-border));
      border-radius: 8px;
      text-decoration: none;
      transition:
        color 0.15s ease,
        background 0.15s ease,
        border-color 0.15s ease,
        transform 0.15s ease;
      white-space: nowrap;

      &:hover {
        color: var(--tpi-primary, #6366f1);
        background: color-mix(in srgb, var(--tpi-primary, #6366f1) 18%, transparent);
        border-color: var(--tpi-primary, #6366f1);
        transform: translateY(-1px);
      }

      &:focus-visible {
        outline: 2px solid var(--tpi-primary, #6366f1);
        outline-offset: 2px;
      }
    }

    .invitation-card {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
      padding: 0.6rem 0.85rem;
      background: color-mix(in srgb, var(--tpi-text) 6%, var(--tpi-surface));
      border: 1px dashed var(--tpi-primary);
      border-radius: 8px;
    }

    .invitation-label-row {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--tpi-text-secondary);
      font-weight: 600;
    }

    .invitation-action-row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .invitation-code {
      font-family: monospace;
      font-size: 1rem;
      font-weight: 700;
      color: var(--tpi-secondary);
      letter-spacing: 0.06em;
    }

    .invitation-error {
      margin: 0;
      font-size: 0.8rem;
      color: var(--tpi-danger);
    }

    @media (max-width: 64rem) {
      .header-grid {
        grid-template-columns: 1fr;
      }

      .header-right-col {
        align-items: stretch;
      }

      .student-hud-panel {
        justify-content: space-between;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortProfessorHeaderComponent {
  readonly cohort = input.required<CourseCohortDetail>();
  readonly currentUser = input<CurrentUserIdentity | null>(null);
  readonly studentStats = input<StudentCourseStats | null>(null);
  readonly canWrite = input<boolean>(true);
  readonly isStudent = input<boolean>(false);
  readonly roleLabel = input<string>('Profesor');
  readonly regenerating = input<boolean>(false);
  readonly regenerateError = input<string>('');

  readonly back = output<void>();
  readonly regenerate = output<void>();
  readonly openRoadmap = output<void>();

  readonly copySuccess = signal(false);

  readonly settings = computed(() => readCohortSettings(this.cohort().settings));
  readonly displayName = computed(() => cohortDisplayName(this.cohort()));

  readonly statusInfo = computed<StatusConfig>(() => {
    return STATUS_CONFIGS[this.cohort().status] ?? STATUS_CONFIGS.ACTIVE;
  });

  readonly formattedStartDate = computed<string>(() => {
    return this.formatDate(this.cohort().startDate);
  });

  readonly formattedEndDate = computed<string>(() => {
    return this.formatDate(this.cohort().endDate);
  });

  readonly modalityLabel = computed(() => {
    const mod = (this.settings().modality ?? '').toUpperCase();
    if (mod === 'VIRTUAL') return 'Virtual';
    if (mod === 'PRESENTIAL' || mod === 'PRESENCIAL') return 'Presencial';
    if (mod === 'HYBRID' || mod === 'HIBRIDA') return 'Híbrida';
    return this.settings().modality ?? '';
  });

  readonly formattedCoins = computed(() => NUMBER.format(this.studentStats()?.coins ?? 0));

  readonly hasXpMetrics = computed(() => {
    const stats = this.studentStats();
    return (
      stats?.level !== undefined && stats.currentXp !== undefined && stats.levelXp !== undefined
    );
  });

  readonly xpPercent = computed(() => {
    const stats = this.studentStats();
    if (stats?.currentXp === undefined || stats.levelXp === undefined || stats.levelXp <= 0) {
      return 0;
    }
    return Math.min(100, Math.max(0, Math.round((stats.currentXp / stats.levelXp) * 100)));
  });

  readonly tutorsList = computed<readonly CohortTutorInfo[]>(() => {
    return extractTutorsList(this.cohort().settings, this.currentUser());
  });

  tutorInitial(name: string): string {
    const trimmed = name.trim();
    return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() : 'T';
  }

  onBack(): void {
    this.back.emit();
  }

  async copyCode(): Promise<void> {
    const code = this.cohort().invitationCode;
    if (!code) return;

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(code);
        this.copySuccess.set(true);
        setTimeout(() => this.copySuccess.set(false), 2000);
      }
    } catch {
      this.copySuccess.set(false);
    }
  }

  private formatDate(dateStr: string): string {
    if (!dateStr) return '—';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const [year, month, day] = parts;
      return `${day}/${month}/${year}`;
    }
    return dateStr;
  }
}
