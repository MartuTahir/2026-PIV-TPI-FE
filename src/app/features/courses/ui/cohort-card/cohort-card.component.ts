import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { GenericBadge, GenericButton, GenericIcon } from '@2026-p4-fe/ui';

import { CohortStatus, CourseCohortItem } from '../../data-access/course-cohort.models';

const MILLISECONDS_PER_DAY = 1000 * 60 * 60 * 24;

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
 * Presentational card component representing a course cohort.
 * Accessible via Tab navigation, screen-reader ready, with semantic status representation.
 */
@Component({
  selector: 'app-cohort-card',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericIcon],
  template: `
    <article
      class="cohort-card"
      [class.status-active]="cohort().status === 'ACTIVE'"
      [class.status-draft]="cohort().status === 'DRAFT'"
      [class.status-archived]="cohort().status === 'ARCHIVED'"
      tabindex="0"
      role="article"
      [attr.aria-labelledby]="'cohort-title-' + cohort().id"
    >
      <div class="card-accent-bar" aria-hidden="true"></div>

      <header class="card-header">
        <div class="header-main">
          <h2 class="course-name" [id]="'cohort-title-' + cohort().id">
            {{ cohort().courseBaseName }}
          </h2>
        </div>

        <div class="status-badge-container">
          <generic-badge
            [tone]="statusInfo().tone"
            appearance="solid"
            size="sm"
            [attr.aria-label]="statusInfo().ariaLabel"
          >
            <span class="badge-content">
              <generic-icon [name]="statusInfo().icon" [size]="14" [label]="statusInfo().label" />
              <span class="badge-text">{{ statusInfo().label }}</span>
            </span>
          </generic-badge>
        </div>
      </header>

      <div class="card-body">
        <div class="meta-chips-grid">
          <div class="info-chip dates-chip" aria-label="Período de cursada">
            <generic-icon name="clock" [size]="16" label="Fechas de cursada" />
            <div class="chip-content">
              <span class="chip-label">Período</span>
              <span class="chip-value dates-text">
                {{ formattedStartDate() }} — {{ formattedEndDate() }}
              </span>
              @if (durationLabel()) {
                <span class="duration-hint">Duración: {{ durationLabel() }}</span>
              }
            </div>
          </div>

          <div class="info-chip role-chip" aria-label="Rol docente">
            <generic-icon name="user" [size]="16" label="Rol docente" />
            <div class="chip-content">
              <span class="chip-label">Permiso</span>
              <span
                class="role-badge"
                [class.role-write]="isWriteRole()"
                [class.role-readonly]="!isWriteRole()"
              >
                {{ roleLabel() }}
              </span>
            </div>
          </div>
        </div>

        @if (cohort().invitationCode) {
          <div class="invitation-container" aria-label="Código de invitación">
            <div class="invitation-header">
              <span class="invitation-label">
                <generic-icon name="link" [size]="14" label="Enlace de invitación" />
                Código de invitación
              </span>
              <span class="invitation-hint" aria-hidden="true">Compartí con tus alumnos</span>
            </div>
            <div class="invitation-box">
              <code class="invitation-code">{{ cohort().invitationCode }}</code>
              <generic-button
                variant="ghost"
                size="sm"
                [attr.aria-label]="'Copiar código de invitación: ' + cohort().invitationCode"
                (click)="copyInvitationCode()"
              >
                {{ copySuccess() ? '¡Copiado!' : 'Copiar' }}
              </generic-button>
            </div>
          </div>
        }
      </div>

      <footer class="card-footer">
        <div class="actions">
          <generic-button
            variant="cyan"
            size="sm"
            [attr.aria-label]="'Ver curso ' + cohort().courseBaseName"
            (click)="onViewCohort()"
          >
            Ver curso
          </generic-button>

          @if (canMutate()) {
            <generic-button
              variant="ghost"
              size="sm"
              [attr.aria-label]="'Gestionar cohorte ' + cohort().courseBaseName"
              (click)="onManageCohort()"
            >
              Gestionar
            </generic-button>
          } @else {
            <span class="read-only-indicator" aria-label="Modo solo lectura">Solo lectura</span>
          }
        </div>
      </footer>
    </article>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }

    .cohort-card,
    .card-body,
    .chip-content,
    .invitation-container {
      display: flex;
      flex-direction: column;
    }

    .cohort-card {
      position: relative;
      justify-content: space-between;
      height: 100%;
      padding: 1.25rem;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 12px;
      overflow: hidden;
    }

    .cohort-card:hover {
      transform: translateY(-2px);
      border-color: var(--border-highlight);
    }

    .cohort-card:focus-visible {
      outline: 2px solid var(--accent-primary);
    }

    .card-accent-bar {
      position: absolute;
      inset: 0 0 auto 0;
      height: 4px;
      background: var(--border-subtle);
    }
    .status-active .card-accent-bar {
      background: var(--accent-success-fill);
    }
    .status-draft .card-accent-bar {
      background: var(--accent-gold-fill);
    }

    .card-header,
    .invitation-header,
    .invitation-box,
    .actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .card-header {
      align-items: flex-start;
      padding: 0.25rem 0 0.75rem;
      border-bottom: 1px solid var(--border-subtle);
    }

    .actions {
      justify-content: flex-end;
      flex-wrap: wrap;
    }

    .card-body {
      gap: 0.75rem;
      padding: 0.75rem 0;
      flex-grow: 1;
    }

    .course-name {
      margin: 0;
      font-size: 1.125rem;
      font-weight: 700;
    }

    .meta-chips-grid {
      display: grid;
      gap: 0.5rem;
    }

    .info-chip,
    .invitation-container {
      padding: 0.5rem 0.75rem;
      background: var(--bg-surface-alt);
      border-radius: 8px;
    }

    .info-chip,
    .badge-content,
    .invitation-label {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }

    .info-chip {
      gap: 0.65rem;
      border: 1px solid var(--border-subtle);
      font-size: 0.8125rem;
    }

    .chip-label,
    .invitation-label {
      font-size: 0.6875rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--text-muted);
      font-weight: 600;
    }

    .duration-hint {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--accent-secondary);
      margin-top: 0.15rem;
    }

    .role-badge {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--text-muted);
    }
    .role-write {
      color: var(--accent-success);
    }

    .invitation-container {
      gap: 0.35rem;
      border: 1px dashed var(--border-highlight);
    }

    .invitation-hint,
    .read-only-indicator {
      font-size: 0.7rem;
      color: var(--text-muted);
      font-style: italic;
    }

    .invitation-code {
      font-size: 0.875rem;
      font-weight: 700;
      color: var(--accent-gold);
    }

    .card-footer {
      padding-top: 0.75rem;
      border-top: 1px solid var(--border-subtle);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortCardComponent {
  readonly cohort = input.required<CourseCohortItem>();

  readonly viewCohort = output<CourseCohortItem>();
  readonly manageCohort = output<CourseCohortItem>();

  readonly copySuccess = signal(false);

  readonly statusInfo = computed<StatusConfig>(() => {
    return STATUS_CONFIGS[this.cohort().status] ?? STATUS_CONFIGS.DRAFT;
  });

  readonly isWriteRole = computed<boolean>(() => {
    const role = this.cohort().professorRole;
    return role === 'GESTOR' || role === 'PROFESOR';
  });

  readonly canMutate = this.isWriteRole;

  readonly roleLabel = computed<string>(() => {
    switch (this.cohort().professorRole) {
      case 'GESTOR':
        return 'Gestor';
      case 'PROFESOR':
        return 'Profesor con Escritura';
      case 'PROFESOR_LECTURA':
      default:
        return 'Profesor Solo Lectura';
    }
  });

  readonly formattedStartDate = computed<string>(() => {
    return this.formatDate(this.cohort().startDate);
  });

  readonly formattedEndDate = computed<string>(() => {
    return this.formatDate(this.cohort().endDate);
  });

  /** Human-readable length of the cohort, e.g. "5 meses (19 semanas)"; empty for invalid ranges. */
  readonly durationLabel = computed<string>(() => {
    const { startDate, endDate } = this.cohort();
    if (!startDate || !endDate) return '';
    const days = Math.round(
      (new Date(endDate).getTime() - new Date(startDate).getTime()) / MILLISECONDS_PER_DAY,
    );
    if (!Number.isFinite(days) || days <= 0) return '';
    if (days < 7) return `${days} ${days === 1 ? 'día' : 'días'}`;
    const weeks = Math.round(days / 7);
    if (weeks < 4) return `${weeks} ${weeks === 1 ? 'semana' : 'semanas'} (${days} días)`;
    const months = Math.round(days / 30);
    return `${months} ${months === 1 ? 'mes' : 'meses'} (${weeks} semanas)`;
  });

  onViewCohort(): void {
    this.viewCohort.emit(this.cohort());
  }

  onManageCohort(): void {
    if (this.canMutate()) {
      this.manageCohort.emit(this.cohort());
    }
  }

  async copyInvitationCode(): Promise<void> {
    const code = this.cohort().invitationCode;
    if (!code) return;

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(code);
        this.copySuccess.set(true);
        setTimeout(() => this.copySuccess.set(false), 2000);
      }
    } catch {
      // Graceful fallback if clipboard API fails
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
