import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { GenericBadge, GenericButton, GenericIcon, ViewMode } from '@2026-p4-fe/ui';

import { cohortDisplayName, readCohortSettings } from '../../data-access/cohort-settings.models';
import {
  CohortTutorInfo,
  CurrentUserIdentity,
  extractTutorsList,
} from '../../data-access/cohort-tutors.util';
import { CohortRole, CohortStatus, CourseCohortItem } from '../../data-access/course-cohort.models';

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
    ariaLabel: 'Estado del curso: Activa',
  },
  DRAFT: {
    label: 'Borrador',
    tone: 'gold',
    icon: 'clock',
    ariaLabel: 'Estado del curso: Borrador',
  },
  ARCHIVED: {
    label: 'Archivada',
    tone: 'neutral',
    icon: 'folder',
    ariaLabel: 'Estado del curso: Archivada',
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
    @if (view() === 'list') {
      <article
        class="cohort-card cohort-card-row"
        [class.status-active]="cohort().status === 'ACTIVE'"
        [class.status-draft]="cohort().status === 'DRAFT'"
        [class.status-archived]="cohort().status === 'ARCHIVED'"
        [class.has-color]="!!color()"
        [style.--cohort-color]="color() || null"
        tabindex="0"
        role="article"
        [attr.aria-labelledby]="'cohort-title-' + cohort().id"
        (keydown.enter)="onCardEnter($event)"
      >
        <div class="card-accent-bar" aria-hidden="true"></div>

        <div class="row-main">
          <header class="row-header">
            <div class="row-title-group">
              <h2 class="course-name" [id]="'cohort-title-' + cohort().id">
                @if (color()) {
                  <span class="color-mark" [style.background]="color()" aria-hidden="true"></span>
                }
                {{ displayName() }}
              </h2>
              @if (displayName() !== cohort().courseBaseName) {
                <span class="course-base-name">Materia: {{ cohort().courseBaseName }}</span>
              }
              <div class="status-badge-container">
                <generic-badge
                  [tone]="statusInfo().tone"
                  appearance="solid"
                  size="sm"
                  [attr.aria-label]="statusInfo().ariaLabel"
                >
                  <span class="badge-content">
                    <generic-icon [name]="statusInfo().icon" [size]="14" />
                    <span class="badge-text">{{ statusInfo().label }}</span>
                  </span>
                </generic-badge>
              </div>
            </div>

            <span class="period-text">
              <generic-icon name="clock" [size]="14" />
              {{ formattedStartDate() }} — {{ formattedEndDate() }}
            </span>
          </header>

          @if (shortDescription()) {
            <p class="course-description cohort-short-desc">{{ shortDescription() }}</p>
          }

          <div class="row-meta">
            @if (tutorsList().length > 0) {
              <div class="tutors-chips-group" aria-label="Equipo docente">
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
                        <strong class="you-badge">(tú)</strong>
                      }
                    </span>
                    @if (tutor.role) {
                      <span class="tutor-role">({{ tutor.role }})</span>
                    }
                  </div>
                }
              </div>
            } @else {
              <span class="prof-text">{{ professorsDisplay() }}</span>
            }

            @if (cohort().invitationCode) {
              <div class="invitation-inline">
                <span class="invitation-label">Código:</span>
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
            }
          </div>
        </div>

        <div class="row-action">
          <generic-button
            variant="primary"
            size="sm"
            [attr.aria-label]="'Ver curso ' + displayName()"
            (click)="onViewCohort()"
          >
            Ver curso
          </generic-button>
          @if (!canMutate()) {
            <span class="read-only-indicator">Solo lectura</span>
          }
        </div>
      </article>
    } @else {
      <article
        class="cohort-card"
        [class.status-active]="cohort().status === 'ACTIVE'"
        [class.status-draft]="cohort().status === 'DRAFT'"
        [class.status-archived]="cohort().status === 'ARCHIVED'"
        [class.has-color]="!!color()"
        [style.--cohort-color]="color() || null"
        tabindex="0"
        role="article"
        [attr.aria-labelledby]="'cohort-title-' + cohort().id"
        (keydown.enter)="onCardEnter($event)"
      >
        <div class="card-accent-bar" aria-hidden="true"></div>

        <header class="card-header">
          <div class="header-main">
            <h2 class="course-name" [id]="'cohort-title-' + cohort().id">
              @if (color()) {
                <span class="color-mark" [style.background]="color()" aria-hidden="true"></span>
              }
              {{ displayName() }}
            </h2>
            @if (displayName() !== cohort().courseBaseName) {
              <p class="course-base-name">Materia: {{ cohort().courseBaseName }}</p>
            }
          </div>

          <div class="status-badge-container">
            <generic-badge
              [tone]="statusInfo().tone"
              appearance="solid"
              size="sm"
              [attr.aria-label]="statusInfo().ariaLabel"
            >
              <span class="badge-content">
                <generic-icon [name]="statusInfo().icon" [size]="14" />
                <span class="badge-text">{{ statusInfo().label }}</span>
              </span>
            </generic-badge>
          </div>
        </header>

        <div class="card-body">
          @if (shortDescription()) {
            <p class="course-description cohort-short-desc">{{ shortDescription() }}</p>
          }

          <div class="meta-chips-grid">
            <div class="info-chip dates-chip" aria-label="Período de cursada">
              <generic-icon name="clock" [size]="16" />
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

            @if (tutorsList().length > 0) {
              <div class="teaching-team" aria-label="Equipo docente">
                <span class="team-label">Equipo docente:</span>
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
                          <strong class="you-badge">(tú)</strong>
                        }
                      </span>
                      @if (tutor.role) {
                        <span class="tutor-role">({{ tutor.role }})</span>
                      }
                    </div>
                  }
                </div>
              </div>
            } @else {
              <div class="info-chip prof-chip" aria-label="Cuerpo docente">
                <generic-icon name="user" [size]="16" />
                <div class="chip-content">
                  <span class="chip-label">Cuerpo Docente</span>
                  <span class="prof-text">
                    {{ professorsDisplay() }}
                  </span>
                </div>
              </div>
            }
          </div>

          @if (settings().tags && settings().tags.length > 0) {
            <div class="tags-group" aria-label="Etiquetas del curso">
              @for (tag of settings().tags; track tag) {
                <span class="tag-chip">#{{ tag }}</span>
              }
            </div>
          }

          @if (cohort().invitationCode) {
            <div class="invitation-container" aria-label="Código de invitación">
              <div class="invitation-header">
                <span class="invitation-label">
                  <generic-icon name="link" [size]="14" />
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
              variant="primary"
              size="sm"
              [attr.aria-label]="'Ver curso ' + displayName()"
              (click)="onViewCohort()"
            >
              Ver curso
            </generic-button>
            @if (!canMutate()) {
              <span class="read-only-indicator">Solo lectura</span>
            }
          </div>
        </footer>
      </article>
    }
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

    /* Configured cohort color: tints the whole card, not only the name mark. */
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

    .cohort-card.has-color .info-chip,
    .cohort-card.has-color .invitation-container {
      background: color-mix(in srgb, var(--cohort-color) 12%, var(--bg-surface-alt));
      border-color: color-mix(in srgb, var(--cohort-color) 35%, var(--border-subtle));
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

    .invitation-box {
      min-height: 2.25rem;
    }

    .invitation-box generic-button {
      min-width: 5.5rem;
      display: inline-flex;
      justify-content: center;
    }

    .card-header {
      align-items: flex-start;
      padding-bottom: 0.75rem;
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

    .color-mark {
      display: inline-block;
      width: 0.75rem;
      height: 0.75rem;
      margin-right: 0.4rem;
      border-radius: 50%;
    }

    .course-base-name {
      margin: 0.15rem 0 0;
      font-size: 0.8rem;
      color: var(--tpi-text-secondary);
    }

    .course-description {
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

    .teaching-team {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
      padding: 0.5rem 0.75rem;
      background: var(--bg-surface-alt);
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
    }

    .team-label {
      font-size: 0.6875rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--tpi-text-secondary);
      font-weight: 600;
    }

    .tutors-chips-group {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      flex-wrap: wrap;
    }

    .tutor-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.15rem 0.5rem;
      background: var(--tpi-bg-card, rgba(255, 255, 255, 0.05));
      border: 1px solid var(--border-subtle);
      border-radius: 9999px;
      font-size: 0.75rem;
      color: var(--tpi-text);
    }

    .tutor-chip.is-current-user {
      background: color-mix(in srgb, var(--tpi-primary) 15%, var(--bg-surface-alt));
      border-color: color-mix(in srgb, var(--tpi-primary) 40%, var(--border-subtle));
      font-weight: 500;
    }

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

    .tutor-role {
      font-size: 0.7rem;
      color: var(--tpi-text-secondary);
    }

    .tags-group {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem;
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
      color: var(--tpi-text-secondary);
      font-weight: 600;
    }

    .duration-hint {
      font-size: 0.75rem;
      color: var(--accent-secondary);
      font-weight: 600;
    }

    .prof-text {
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--text-primary);
    }

    .invitation-container {
      gap: 0.35rem;
      border: 1px dashed var(--border-highlight);
    }

    .invitation-hint,
    .read-only-indicator {
      font-size: 0.7rem;
      color: var(--tpi-text-secondary);
      font-style: italic;
    }

    .invitation-code {
      font-size: 0.875rem;
      font-weight: 700;
      color: var(--accent-gold);
      min-width: 7.5rem;
      text-align: left;
    }

    .card-footer {
      padding-top: 0.75rem;
      border-top: 1px solid var(--border-subtle);
    }

    /* Row / List layout */
    .cohort-card-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 1.25rem;
      padding: 1rem 1.25rem;
      height: auto;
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

    .row-meta {
      display: flex;
      align-items: center;
      gap: 1.25rem;
      flex-wrap: wrap;
    }

    .row-action {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-shrink: 0;
    }

    .period-text {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      font-size: 0.8125rem;
      color: var(--tpi-text-secondary);
    }

    .invitation-inline {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.8125rem;
    }

    @media (max-width: 48rem) {
      .cohort-card-row {
        grid-template-columns: 1fr;
      }

      .row-action {
        justify-content: flex-end;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortCardComponent {
  readonly cohort = input.required<CourseCohortItem>();
  readonly currentUser = input<CurrentUserIdentity | null>(null);
  readonly view = input<ViewMode>('cards');

  readonly viewCohort = output<CourseCohortItem>();
  readonly manageCohort = output<CourseCohortItem>();
  readonly cloneCohort = output<CourseCohortItem>();
  readonly deleteCohort = output<CourseCohortItem>();

  readonly copySuccess = signal(false);

  readonly settings = computed(() => readCohortSettings(this.cohort().settings));
  readonly displayName = computed(() => cohortDisplayName(this.cohort()));
  readonly color = computed(() => this.settings().color);
  readonly shortDescription = computed<string>(() => {
    return (
      this.cohort().shortDescription ??
      this.settings().shortDescription ??
      this.cohort().courseBaseShortDescription ??
      this.settings().description ??
      ''
    );
  });

  readonly statusInfo = computed<StatusConfig>(() => {
    return STATUS_CONFIGS[this.cohort().status] ?? STATUS_CONFIGS.DRAFT;
  });

  readonly isWriteRole = computed<boolean>(() => {
    const role = this.cohort().professorRole;
    return role === CohortRole.Professor || role === CohortRole.Manager;
  });

  readonly canMutate = this.isWriteRole;

  readonly tutorsList = computed<CohortTutorInfo[]>(() =>
    extractTutorsList(this.cohort().settings, this.currentUser()),
  );

  tutorInitial(name: string): string {
    const trimmed = name.trim();
    return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() : 'T';
  }

  readonly durationLabel = computed<string>(() => {
    const start = this.cohort().startDate;
    const end = this.cohort().endDate;
    if (!start || !end) return '';
    const s = new Date(start);
    const e = new Date(end);
    const diffDays = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) return '';
    const weeks = Math.round(diffDays / 7);
    if (weeks >= 4) {
      const months = Math.round(diffDays / 30);
      return `${months} ${months === 1 ? 'mes' : 'meses'} (${weeks} semanas)`;
    }
    return `${weeks} ${weeks === 1 ? 'semana' : 'semanas'} (${diffDays} días)`;
  });

  readonly professorsDisplay = computed<string>(() => {
    const role = this.cohort().professorRole;
    if (role === CohortRole.Manager) return 'Gestor Académico / Titular';
    if (role === CohortRole.Professor) return 'Profesor Titular';
    if (role === CohortRole.ReadOnlyProfessor) return 'Profesor (Solo Lectura)';
    return 'Profesor Asignado';
  });

  readonly formattedStartDate = computed<string>(() => {
    return this.formatDate(this.cohort().startDate);
  });

  readonly formattedEndDate = computed<string>(() => {
    return this.formatDate(this.cohort().endDate);
  });

  onCardEnter(event: Event): void {
    if (event.target === event.currentTarget) {
      this.onViewCohort();
    }
  }

  onViewCohort(): void {
    this.viewCohort.emit(this.cohort());
  }

  onManageCohort(): void {
    if (this.canMutate()) {
      this.manageCohort.emit(this.cohort());
    }
  }

  onCloneCohort(): void {
    if (this.canMutate()) {
      this.cloneCohort.emit(this.cohort());
    }
  }

  onDeleteCohort(): void {
    if (this.canMutate()) {
      this.deleteCohort.emit(this.cohort());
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
