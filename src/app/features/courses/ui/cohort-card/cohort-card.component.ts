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
      [class.status-active]="cohort().status === 'ACTIVE'"
      [class.status-draft]="cohort().status === 'DRAFT'"
      [class.status-archived]="cohort().status === 'ARCHIVED'"
      tabindex="0"
      role="article"
      [attr.aria-labelledby]="'cohort-title-' + cohort().id"
      (keydown.enter)="onCardEnter($event)"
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
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      height: 100%;
      padding: 1.25rem 1.35rem;
      background: var(--bg-surface, #f7f1e4);
      color: var(--text-primary, #16130f);
      border: 1px solid var(--border-subtle, #c4b396);
      border-radius: 12px;
      overflow: hidden;
      outline: none;
      box-shadow:
        0 1px 3px rgba(0, 0, 0, 0.05),
        0 4px 12px rgba(0, 0, 0, 0.03);
      transition:
        transform 0.18s ease,
        border-color 0.18s ease,
        box-shadow 0.18s ease;
    }

    .cohort-card:hover {
      transform: translateY(-2px);
      border-color: var(--border-highlight, #8a6a1a);
      box-shadow:
        0 4px 6px -1px rgba(0, 0, 0, 0.08),
        0 10px 20px -3px rgba(0, 0, 0, 0.08);
    }

    .cohort-card:focus-visible {
      border-color: var(--accent-primary, #0c2e32);
      box-shadow: 0 0 0 3px rgba(94, 184, 194, 0.35);
    }

    /* Top accent bar indicating cohort lifecycle status */
    .card-accent-bar {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 4px;
      background: var(--border-subtle, #c4b396);
      transition: background-color 0.2s ease;
    }

    .cohort-card.status-active .card-accent-bar {
      background: var(--accent-success-fill, #146c43);
    }

    .cohort-card.status-draft .card-accent-bar {
      background: var(--accent-gold-fill, #c4921a);
    }

    .cohort-card.status-archived .card-accent-bar {
      background: var(--border-subtle, #c4b396);
      opacity: 0.6;
    }

    .card-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.75rem;
      padding-top: 0.25rem;
      padding-bottom: 0.85rem;
      border-bottom: 1px solid var(--border-subtle, #c4b396);
    }

    .header-main {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      min-width: 0;
    }

    .course-name {
      margin: 0;
      font-family: var(--font-arcade), sans-serif;
      font-size: 1.15rem;
      font-weight: 700;
      line-height: 1.35;
      color: var(--text-primary, #16130f);
      letter-spacing: -0.01em;
    }

    .status-badge-container {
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
      gap: 0.85rem;
      padding: 1rem 0;
      flex-grow: 1;
    }

    .meta-chips-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 0.6rem;
    }

    .info-chip {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      padding: 0.55rem 0.75rem;
      background: var(--bg-surface-alt, #eadfc8);
      border: 1px solid var(--border-subtle, #c4b396);
      border-radius: 8px;
      font-size: 0.8125rem;
      color: var(--text-primary, #16130f);
    }

    .info-chip generic-icon {
      flex-shrink: 0;
      color: var(--text-muted, #3a342c);
    }

    .chip-content {
      display: flex;
      flex-direction: column;
      gap: 0.1rem;
      min-width: 0;
    }

    .chip-label {
      font-size: 0.6875rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--text-muted, #3a342c);
      font-weight: 600;
    }

    .chip-value {
      font-size: 0.8125rem;
      color: var(--text-primary, #16130f);
      font-weight: 500;
    }

    .role-badge {
      display: inline-block;
      font-size: 0.75rem;
      font-weight: 600;
    }

    .role-write {
      color: var(--accent-success, #146c43);
    }

    .role-readonly {
      color: var(--text-muted, #3a342c);
    }

    .invitation-container {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
      padding: 0.65rem 0.75rem;
      background: var(--bg-surface-alt, #eadfc8);
      border: 1px dashed var(--border-highlight, #8a6a1a);
      border-radius: 8px;
    }

    .invitation-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .invitation-label {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      font-size: 0.6875rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--text-muted, #3a342c);
      font-weight: 600;
    }

    .invitation-hint {
      font-size: 0.6875rem;
      color: var(--text-muted, #3a342c);
      font-style: italic;
    }

    .invitation-box {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }

    .invitation-code {
      font-family: monospace;
      font-size: 0.875rem;
      font-weight: 700;
      color: var(--accent-gold, #2a1c0a);
      letter-spacing: 0.05em;
      user-select: all;
    }

    .card-footer {
      padding-top: 0.85rem;
      border-top: 1px solid var(--border-subtle, #c4b396);
    }

    .actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 0.5rem;
    }

    .read-only-indicator {
      font-size: 0.75rem;
      color: var(--text-muted, #3a342c);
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
