import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { GenericBadge, GenericButton, GenericIcon } from '@2026-p4-fe/ui';

import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { cohortDisplayName, readCohortSettings } from '../../data-access/cohort-settings.models';
import { CohortStatus } from '../../data-access/course-cohort.models';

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
 * Presentational header component for the professor cohort layout.
 * Shows cohort metadata, lifecycle status, professor role badge, and invitation code.
 */
@Component({
  selector: 'app-cohort-professor-header',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericIcon],
  template: `
    <header class="cohort-header" role="banner">
      <div class="top-nav-bar">
        <generic-button
          variant="ghost"
          size="sm"
          aria-label="Volver al listado de Mis Cursos"
          (click)="onBack()"
        >
          <span class="back-button-content">
            <span aria-hidden="true">←</span>
            <span>Volver a Mis Cursos</span>
          </span>
        </generic-button>
      </div>

      <div class="header-main-content">
        <div class="titles-and-badges">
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
            <div class="badges-row" role="group" aria-label="Estados y permisos de la cohorte">
              <generic-badge
                [tone]="statusInfo().tone"
                appearance="solid"
                size="sm"
                [attr.aria-label]="statusInfo().ariaLabel"
              >
                <span class="badge-content">
                  <generic-icon
                    [name]="statusInfo().icon"
                    [size]="14"
                    [label]="statusInfo().label"
                  />
                  <span>{{ statusInfo().label }}</span>
                </span>
              </generic-badge>

              <generic-badge
                [tone]="canWrite() ? 'cyan' : 'neutral'"
                appearance="outline"
                size="sm"
                [attr.aria-label]="'Permiso docente: ' + roleLabel()"
              >
                <span class="badge-content">
                  <generic-icon name="user" [size]="14" label="Rol" />
                  <span>{{ roleLabel() }}</span>
                </span>
              </generic-badge>
            </div>
          </div>

          <div class="dates-row" aria-label="Fechas del ciclo lectivo">
            <span class="date-chip">
              <generic-icon name="clock" [size]="15" label="Período de cursada" />
              <span>Período: {{ formattedStartDate() }} — {{ formattedEndDate() }}</span>
            </span>
          </div>
        </div>

        @if (cohort().invitationCode) {
          <div class="invitation-card" aria-label="Código de invitación de la cohorte">
            <div class="invitation-label-row">
              <generic-icon name="link" [size]="14" label="Código de invitación" />
              <span class="invitation-title">Código de invitación</span>
            </div>
            <div class="invitation-action-row">
              <code class="invitation-code" [attr.aria-label]="'Código ' + cohort().invitationCode">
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
                  aria-label="Regenerar código de invitación"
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
    </header>
  `,
  styles: `
    :host {
      display: block;
      background: var(--bg-surface, #1e2024);
      border-bottom: 1px solid var(--border-subtle, #333);
      padding: 1.25rem 1.5rem 1rem;
      color: var(--text-primary, #fff);
    }

    .cohort-header {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      max-width: 80rem;
      margin: 0 auto;
    }

    .top-nav-bar {
      display: flex;
      align-items: center;
    }

    .back-button-content {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      font-weight: 500;
    }

    .header-main-content {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1.5rem;
      flex-wrap: wrap;
    }

    .titles-and-badges {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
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
      color: var(--text-primary, #fff);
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
      color: var(--text-muted);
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

    .dates-row {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.875rem;
      color: var(--text-muted, #9ca3af);
    }

    .date-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }

    .invitation-card {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
      padding: 0.6rem 0.85rem;
      background: var(--bg-surface-alt, #16181b);
      border: 1px dashed var(--border-highlight, #00e5ff);
      border-radius: 8px;
      min-width: 19rem;
    }

    .invitation-label-row {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-muted, #9ca3af);
      font-weight: 600;
    }

    .invitation-action-row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 2.25rem;
    }

    .invitation-action-row generic-button {
      min-width: 5.5rem;
      display: inline-flex;
      justify-content: center;
    }

    .invitation-code {
      font-family: monospace;
      font-size: 1rem;
      font-weight: 700;
      color: var(--color-cyan, var(--accent-secondary-fill, #00e5ff));
      letter-spacing: 0.06em;
      min-width: 8rem;
    }

    .invitation-error {
      margin: 0;
      font-size: 0.8rem;
      color: var(--color-red, #ff6b6b);
    }

    @media (max-width: 48rem) {
      .header-main-content {
        flex-direction: column;
        align-items: stretch;
      }

      .invitation-card {
        align-self: flex-start;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortProfessorHeaderComponent {
  readonly cohort = input.required<CourseCohortDetail>();
  readonly canWrite = input<boolean>(true);
  readonly roleLabel = input<string>('Profesor');
  readonly regenerating = input<boolean>(false);
  readonly regenerateError = input<string>('');

  readonly back = output<void>();
  readonly regenerate = output<void>();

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
