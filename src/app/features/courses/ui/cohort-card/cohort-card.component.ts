import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { GenericBadge, GenericButton, GenericIcon } from '@2026-p4-fe/ui';

import { CohortStatus, CourseCohortItem } from '../../data-access/course-cohort.models';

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
      tabindex="0"
      role="article"
      [attr.aria-labelledby]="'cohort-title-' + cohort().id"
      (keydown.enter)="onCardEnter($event)"
    >
      <header class="card-header">
        <div class="header-main">
          <span class="cohort-id" [attr.aria-label]="'Identificador de cohorte: ' + cohort().id">
            ID: {{ cohort().id }}
          </span>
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
        <div class="info-row dates-row" aria-label="Período de cursada">
          <generic-icon name="clock" [size]="16" label="Fechas de cursada" />
          <span class="dates-text">
            <strong>Inicio:</strong>
            {{ formattedStartDate() }} —
            <strong>Fin:</strong>
            {{ formattedEndDate() }}
          </span>
        </div>

        <div class="info-row role-row" aria-label="Rol docente">
          <generic-icon name="user" [size]="16" label="Rol docente" />
          <span class="role-text">
            <strong>Rol:</strong>
            <span
              class="role-badge"
              [class.role-write]="isWriteRole()"
              [class.role-readonly]="!isWriteRole()"
            >
              {{ roleLabel() }}
            </span>
          </span>
        </div>

        @if (cohort().invitationCode) {
          <div class="info-row invitation-row" aria-label="Código de invitación">
            <generic-icon name="link" [size]="16" label="Código de invitación" />
            <div class="invitation-details">
              <span class="invitation-label"><strong>Código:</strong></span>
              <code class="invitation-code">{{ cohort().invitationCode }}</code>
              <generic-button
                variant="ghost"
                size="sm"
                [attr.aria-label]="'Copiar código de invitación: ' + cohort().invitationCode"
                (click)="copyInvitationCode()"
              >
                {{ copySuccess() ? 'Copiado' : 'Copiar' }}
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

          @if (isWriteRole()) {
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

    .cohort-card {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      height: 100%;
      padding: 1.25rem;
      background: var(--surface-card, #131722);
      border: 1px solid var(--border-subtle, #272d3f);
      border-radius: var(--radius-lg, 0.5rem);
      transition:
        border-color 0.2s ease,
        box-shadow 0.2s ease,
        transform 0.2s ease;
      outline: none;
    }

    .cohort-card:focus-visible {
      border-color: var(--color-cyan, #00e5ff);
      box-shadow: 0 0 0 2px var(--color-cyan, #00e5ff);
      transform: translateY(-2px);
    }

    .cohort-card:hover {
      border-color: var(--border-hover, #3d4663);
    }

    .card-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
      padding-bottom: 0.75rem;
      border-bottom: 1px solid var(--border-subtle, #272d3f);
    }

    .header-main {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      min-width: 0;
    }

    .cohort-id {
      font-size: 0.75rem;
      color: var(--text-muted, #7c8ba1);
      font-family: monospace;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .course-name {
      margin: 0;
      font-size: 1.125rem;
      font-weight: 600;
      color: var(--text-primary, #f1f5f9);
      line-height: 1.3;
      word-break: break-word;
    }

    .status-badge-container {
      flex-shrink: 0;
    }

    .badge-content {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
    }

    .badge-text {
      font-weight: 600;
      font-size: 0.75rem;
    }

    .card-body {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding: 1rem 0;
      flex-grow: 1;
    }

    .info-row {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.875rem;
      color: var(--text-secondary, #cbd5e1);
    }

    .dates-text strong,
    .role-text strong,
    .invitation-label strong {
      color: var(--text-primary, #f1f5f9);
    }

    .role-badge {
      display: inline-block;
      margin-left: 0.25rem;
      padding: 0.125rem 0.5rem;
      border-radius: var(--radius-sm, 0.25rem);
      font-size: 0.75rem;
      font-weight: 600;
    }

    .role-write {
      background: rgba(0, 229, 255, 0.12);
      color: var(--color-cyan, #00e5ff);
      border: 1px solid rgba(0, 229, 255, 0.3);
    }

    .role-readonly {
      background: rgba(148, 163, 184, 0.12);
      color: var(--text-muted, #94a3b8);
      border: 1px solid rgba(148, 163, 184, 0.3);
    }

    .invitation-details {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .invitation-code {
      padding: 0.125rem 0.375rem;
      background: var(--surface-code, #1a2030);
      border: 1px solid var(--border-subtle, #272d3f);
      border-radius: var(--radius-sm, 0.25rem);
      font-family: monospace;
      font-size: 0.8125rem;
      color: var(--color-gold, #ffd700);
    }

    .card-footer {
      padding-top: 0.75rem;
      border-top: 1px solid var(--border-subtle, #272d3f);
    }

    .actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 0.5rem;
    }

    .read-only-indicator {
      font-size: 0.75rem;
      color: var(--text-muted, #94a3b8);
      font-style: italic;
      padding: 0.25rem 0.5rem;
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
    return this.cohort().professorRole === 'WRITE';
  });

  readonly roleLabel = computed<string>(() => {
    return this.isWriteRole() ? 'Profesor con Escritura' : 'Profesor Solo Lectura';
  });

  readonly formattedStartDate = computed<string>(() => {
    return this.formatDate(this.cohort().startDate);
  });

  readonly formattedEndDate = computed<string>(() => {
    return this.formatDate(this.cohort().endDate);
  });

  onCardEnter(event: Event): void {
    // Only trigger if the article itself was the focus target
    if (event.target === event.currentTarget) {
      this.onViewCohort();
    }
  }

  onViewCohort(): void {
    this.viewCohort.emit(this.cohort());
  }

  onManageCohort(): void {
    if (this.isWriteRole()) {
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
