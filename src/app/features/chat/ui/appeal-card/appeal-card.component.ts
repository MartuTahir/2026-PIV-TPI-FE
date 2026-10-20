import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { ArcadeTone, GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import type { AppealQueueItem } from '../../data-access/appeals.models';
import { isPlaceholderPersonName } from '../../data-access/person-name';
import { ResolvedPersonNameComponent } from '../resolved-person-name/resolved-person-name.component';

const CATEGORY_LABELS: Readonly<Record<string, string>> = {
  OFFENSIVE: 'Lenguaje ofensivo',
  HARASSMENT: 'Acoso',
  THREAT: 'Amenaza',
  SEXUAL: 'Contenido sexual',
  VIOLENCE: 'Violencia',
  SELF_HARM: 'Autolesión',
  OTHER: 'Otra',
};

/**
 * Presentational card component rendering a single moderation appeal item
 * with expandable adjacent message context and verdict action buttons (T05).
 */
@Component({
  selector: 'app-appeal-card',
  standalone: true,
  imports: [DatePipe, GenericBadge, GenericButton, ResolvedPersonNameComponent],
  template: `
    <article class="appeal-card" role="article" [attr.aria-label]="cardAriaLabel()">
      <!-- Card Header: Student details, legajo and timestamp -->
      <header class="appeal-card__header">
        <div class="appeal-card__student-info">
          <span class="appeal-card__avatar" aria-hidden="true">
            {{ studentInitials() }}
          </span>
          <h3 class="appeal-card__student-name">
            @if (placeholderName()) {
              <app-resolved-person-name
                [userId]="appeal().studentId"
                [fallback]="appeal().studentName"
              />
            } @else {
              {{ appeal().studentName }}
            }
          </h3>
        </div>
        <div class="appeal-card__meta">
          @if (categoryText(); as category) {
            <generic-badge tone="secondary" appearance="outline" size="sm">
              {{ category }}
            </generic-badge>
          }
          @if (severityLabel(); as severity) {
            <generic-badge [tone]="severityTone()" appearance="soft" size="sm">
              {{ severity }}
            </generic-badge>
          }
          <time class="appeal-card__date" [attr.datetime]="appeal().createdAt">
            {{ appeal().createdAt | date: 'dd/MM HH:mm' }}
          </time>
        </div>
      </header>

      <!-- Main Content: Blocked message & student justification -->
      <div class="appeal-card__content">
        <!-- Blocked Message Box -->
        <div class="appeal-card__blocked-section">
          <span class="appeal-card__section-label">
            <span
              class="appeal-card__status-indicator appeal-card__status-indicator--danger"
              aria-hidden="true"
            ></span>
            Mensaje
          </span>
          <blockquote class="appeal-card__blocked-message">
            "{{ appeal().blockedContent }}"
          </blockquote>
        </div>

        <!-- Student Appeal Reason -->
        <div class="appeal-card__descargo-section">
          <span class="appeal-card__section-label">
            <span
              class="appeal-card__status-indicator appeal-card__status-indicator--info"
              aria-hidden="true"
            ></span>
            Descargo del Estudiante
          </span>
          <p class="appeal-card__descargo-text">
            {{ appeal().appealReason }}
          </p>
        </div>
      </div>

      <!-- Adjacent Context Collapsible Visor (RF-CHT-14) -->
      <section class="appeal-card__context" aria-label="Contexto adyacente de la conversación">
        <div class="appeal-card__context-toggle-row">
          <generic-button
            variant="ghost"
            size="sm"
            type="button"
            [attr.aria-expanded]="isContextExpanded()"
            [attr.aria-controls]="'context-visor-' + appeal().appealId"
            (click)="toggleContext()"
          >
            {{ isContextExpanded() ? 'Ocultar contexto' : 'Ver contexto de la conversación' }}
          </generic-button>
        </div>

        @if (isContextExpanded()) {
          <div
            [id]="'context-visor-' + appeal().appealId"
            class="appeal-card__context-body"
            role="region"
            aria-label="Mensajes adyacentes de la sala"
          >
            <!-- Previous Message -->
            <div class="appeal-card__timeline-item">
              <span class="appeal-card__timeline-badge">Mensaje anterior:</span>
              @if (appeal().previousMessage) {
                <p class="appeal-card__adjacent-text">
                  {{ appeal().previousMessage }}
                </p>
              } @else {
                <p class="appeal-card__adjacent-text appeal-card__adjacent-text--empty">
                  (Inicio de la conversación / Sin mensaje anterior)
                </p>
              }
            </div>

            <!-- Blocked Message in Sequence -->
            <div class="appeal-card__timeline-item appeal-card__timeline-item--active">
              <span class="appeal-card__timeline-badge appeal-card__timeline-badge--blocked">
                Mensaje bloqueado:
              </span>
              <p class="appeal-card__adjacent-text appeal-card__adjacent-text--blocked">
                {{ appeal().blockedContent }}
              </p>
            </div>

            <!-- Next Message -->
            <div class="appeal-card__timeline-item">
              <span class="appeal-card__timeline-badge">Mensaje posterior:</span>
              @if (appeal().nextMessage) {
                <p class="appeal-card__adjacent-text">
                  {{ appeal().nextMessage }}
                </p>
              } @else {
                <p class="appeal-card__adjacent-text appeal-card__adjacent-text--empty">
                  (Fin de la conversación / Sin mensaje posterior)
                </p>
              }
            </div>
          </div>
        }
      </section>

      <!-- Action Footer: Aceptar / Rechazar -->
      <footer class="appeal-card__actions">
        <generic-button
          variant="success"
          size="md"
          type="button"
          [ariaExpanded]="activeAction() === 'ACCEPTED'"
          (click)="onAccept()"
        >
          Dejar pasar
        </generic-button>

        <generic-button
          variant="danger"
          size="md"
          type="button"
          [ariaExpanded]="activeAction() === 'REJECTED'"
          (click)="onReject()"
        >
          Bloquear
        </generic-button>
      </footer>

      <!-- Verdict form, opened in place by the page when a verdict is picked (T06). -->
      <ng-content />
    </article>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
      margin-bottom: 1.25rem;
    }

    .appeal-card {
      box-sizing: border-box;
      min-width: 0;
      max-width: 100%;
      padding: 0.75rem 0.85rem;
      overflow-wrap: anywhere;
      border: 1px solid var(--border-subtle, var(--tpi-border));
      border-radius: var(--radius-card, 0.5rem);
      background: var(--bg-surface, var(--tpi-surface));
      color: var(--text-primary, var(--tpi-text));
      text-align: start;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
      transition:
        border-color 0.2s ease,
        box-shadow 0.2s ease;
    }

    .appeal-card:hover {
      border-color: var(--tpi-border-hover, #4b5563);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
    }

    .appeal-card__header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      padding-bottom: 0.5rem;
      border-bottom: 1px solid var(--tpi-border, #374151);
    }

    .appeal-card__student-info {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .appeal-card__avatar {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2.5rem;
      height: 2.5rem;
      border-radius: 9999px;
      background: var(--tpi-primary, #6366f1);
      color: #ffffff;
      font-weight: 600;
      font-size: 0.875rem;
    }

    .appeal-card__student-name {
      margin: 0;
      font-size: 1.05rem;
      font-weight: 600;
      color: var(--tpi-text, #ffffff);
    }

    .appeal-card__legajo {
      font-size: 0.8rem;
      color: var(--tpi-text-secondary, #9ca3af);
    }

    .appeal-card__meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 0.35rem;
    }

    .appeal-card__date {
      font-size: 0.8rem;
      color: var(--tpi-text-secondary, #9ca3af);
    }

    .appeal-card__badges {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      align-items: center;
      gap: 0.5rem;
    }

    .appeal-card__content {
      display: grid;
      gap: 0.65rem;
      margin-top: 0.65rem;
    }

    .appeal-card__section-label {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-bottom: 0.35rem;
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--tpi-text-secondary, #d1d5db);
      text-transform: uppercase;
      letter-spacing: 0.025em;
    }

    .appeal-card__status-indicator {
      display: inline-block;
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 9999px;
    }

    .appeal-card__status-indicator--danger {
      background: var(--tpi-danger, #ef4444);
    }

    .appeal-card__status-indicator--info {
      background: var(--tpi-cyan, #06b6d4);
    }

    .appeal-card__blocked-message {
      margin: 0;
      padding: 0.85rem 1rem;
      border-left: 4px solid var(--tpi-danger, #ef4444);
      border-radius: 0 var(--radius-control, 0.375rem) var(--radius-control, 0.375rem) 0;
      background: rgba(239, 68, 68, 0.08);
      color: #fca5a5;
      font-size: 0.95rem;
      font-style: italic;
    }

    .appeal-card__descargo-text {
      margin: 0;
      padding: 0.85rem 1rem;
      border-left: 4px solid var(--tpi-cyan, #06b6d4);
      border-radius: 0 var(--radius-control, 0.375rem) var(--radius-control, 0.375rem) 0;
      background: rgba(6, 182, 212, 0.08);
      color: var(--tpi-text, #f3f4f6);
      font-size: 0.95rem;
    }

    .appeal-card__context {
      margin-top: 1.25rem;
      padding-top: 0.75rem;
      border-top: 1px dashed var(--tpi-border, #374151);
    }

    .appeal-card__context-toggle-row {
      display: flex;
      justify-content: center;
    }

    .appeal-card__context-body {
      display: grid;
      gap: 0.75rem;
      margin-top: 0.75rem;
      padding: 1rem;
      border: 1px solid var(--tpi-border, #374151);
      border-radius: var(--radius-control, 0.375rem);
      background: rgba(17, 24, 39, 0.6);
    }

    .appeal-card__timeline-item {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .appeal-card__timeline-item--active {
      padding: 0.5rem;
      border-radius: var(--radius-control, 0.25rem);
      background: rgba(239, 68, 68, 0.12);
      border: 1px solid rgba(239, 68, 68, 0.3);
    }

    .appeal-card__timeline-badge {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--tpi-text-secondary, #9ca3af);
    }

    .appeal-card__timeline-badge--blocked {
      color: var(--tpi-danger, #f87171);
    }

    .appeal-card__adjacent-text {
      margin: 0;
      font-size: 0.875rem;
      color: var(--tpi-text, #e5e7eb);
    }

    .appeal-card__adjacent-text--empty {
      color: var(--tpi-text-secondary, #6b7280);
      font-style: italic;
    }

    .appeal-card__adjacent-text--blocked {
      color: #fecaca;
      font-weight: 500;
    }

    .appeal-card__actions {
      display: flex;
      flex-wrap: wrap;
      align-items: stretch;
      gap: 0.5rem;
      margin-top: 0.75rem;
      padding-top: 0.75rem;
      border-top: 1px solid var(--tpi-border, #374151);
    }

    .appeal-card__actions > * {
      flex: 1 1 8rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppealCardComponent {
  /** The appeal queue item to display. */
  readonly appeal = input.required<AppealQueueItem>();

  /** Verdict whose form is open inside this card, or null when none is. */
  readonly activeAction = input<'ACCEPTED' | 'REJECTED' | null>(null);

  /** Emits when the professor clicks "Aceptar (Habilitar)". */
  readonly accept = output<AppealQueueItem>();

  /** Emits when the professor clicks "Rechazar (Mantener bloqueo)". */
  readonly reject = output<AppealQueueItem>();

  /** Whether the adjacent context visor is currently expanded. */
  readonly isContextExpanded = signal<boolean>(false);

  /** Initials computed from the student name for avatar badge. */
  readonly studentInitials = computed(() => {
    const name = this.appeal().studentName ?? '';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase() || 'AL';
  });

  /** Visual tone for severity badge. */
  readonly severityTone = computed<ArcadeTone>(() => {
    const sev = (this.appeal().severity ?? '').toUpperCase();
    if (sev === 'HIGH') {
      return 'danger';
    }
    if (sev === 'MEDIUM') {
      return 'gold';
    }
    return 'primary';
  });

  readonly placeholderName = computed(() => isPlaceholderPersonName(this.appeal().studentName));

  /** Category the moderation service reported. GENERAL is a placeholder, not a verdict. */
  readonly categoryText = computed(() => {
    const code = (this.appeal().detectedCategory ?? '').trim().toUpperCase();
    if (!code || code === 'GENERAL') return null;
    return CATEGORY_LABELS[code] ?? this.appeal().detectedCategory.trim();
  });

  /** Localized label for severity badge. Hidden when the category was not reported. */
  readonly severityLabel = computed(() => {
    if (!this.categoryText()) return '';
    const sev = (this.appeal().severity ?? '').toUpperCase();
    if (sev === 'HIGH') return 'Alta';
    if (sev === 'LOW') return 'Baja';
    if (sev === 'MEDIUM') return 'Media';
    return '';
  });

  /** Accessible label for the entire article. */
  readonly cardAriaLabel = computed(() => {
    return `Apelación de ${this.appeal().studentName}`;
  });

  /** Toggles the adjacent context visibility. */
  toggleContext(): void {
    this.isContextExpanded.update(v => !v);
  }

  /** Handler for accept button. */
  onAccept(): void {
    this.accept.emit(this.appeal());
  }

  /** Handler for reject button. */
  onReject(): void {
    this.reject.emit(this.appeal());
  }
}
