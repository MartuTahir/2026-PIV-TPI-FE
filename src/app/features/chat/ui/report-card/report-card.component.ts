import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { ArcadeTone, GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import type {
  ProfessorReportQueueItem,
  ReportReasonCategory,
} from '../../data-access/chat-reports.models';

const REASON_LABELS: Record<ReportReasonCategory, string> = {
  HARASSMENT: 'Acoso o intimidación',
  INAPPROPRIATE_CONTENT: 'Contenido inapropiado',
  HATE_SPEECH: 'Discurso de odio',
  SPAM: 'Spam o publicidad',
  VIOLENCE: 'Violencia o amenazas',
  OTHER: 'Otro motivo',
};

/**
 * Presentational card component rendering a single reported chat message incident
 * with AI diagnostic badges, adjacent context visor, and professor verdict actions.
 */
@Component({
  selector: 'app-report-card',
  standalone: true,
  imports: [DatePipe, GenericBadge, GenericButton],
  template: `
    <article class="report-card" role="article" [attr.aria-label]="cardAriaLabel()">
      <!-- Header: Author, reporter and incident metadata -->
      <header class="report-card__header">
        <div class="report-card__user-info">
          <span class="report-card__avatar" aria-hidden="true">
            {{ authorInitials() }}
          </span>
          <div>
            <span class="report-card__section-label">Autor del mensaje</span>
            <h3 class="report-card__author-name">{{ report().authorName }}</h3>
            <span class="report-card__reporter-note">
              Denunciado por:
              <strong>{{ report().reporterName }}</strong>
            </span>
          </div>
        </div>

        <div class="report-card__meta">
          <time class="report-card__date" [attr.datetime]="report().reportedAt">
            {{ report().reportedAt | date: 'dd/MM/yyyy HH:mm' }}
          </time>
          <div class="report-card__badges">
            <generic-badge tone="secondary" appearance="outline" size="sm">
              {{ reasonLabel() }}
            </generic-badge>

            @if (report().llmEvaluation; as llm) {
              <generic-badge [tone]="decisionTone()" appearance="solid" size="sm">
                IA: {{ llm.decision }}
              </generic-badge>
              <generic-badge [tone]="severityTone()" appearance="outline" size="sm">
                {{ severityLabel() }}
              </generic-badge>
            }
          </div>
        </div>
      </header>

      <!-- Main Content: Reported message & reporter motive -->
      <div class="report-card__content">
        <!-- Reported Message Body -->
        <div class="report-card__reported-section">
          <span class="report-card__section-label">
            <span
              class="report-card__status-indicator report-card__status-indicator--danger"
              aria-hidden="true"
            ></span>
            Mensaje denunciado
          </span>
          <blockquote class="report-card__reported-message">
            "{{ report().reportedContent }}"
          </blockquote>
        </div>

        <!-- Reporter Reason / Comment -->
        <div class="report-card__reason-section">
          <span class="report-card__section-label">
            <span
              class="report-card__status-indicator report-card__status-indicator--warning"
              aria-hidden="true"
            ></span>
            Motivo del reporte
          </span>
          <p class="report-card__reason-text">
            {{ report().reasonComment || reasonLabel() }}
          </p>
        </div>
      </div>

      <!-- Adjacent Context Visor (-2, -1 messages) -->
      <section class="report-card__context" aria-label="Contexto previo del canal">
        <div class="report-card__context-toggle-row">
          <generic-button
            variant="ghost"
            size="sm"
            type="button"
            [attr.aria-expanded]="isContextExpanded()"
            [attr.aria-controls]="'context-visor-' + report().reportId"
            (click)="toggleContext()"
          >
            {{
              isContextExpanded()
                ? '▲ Ocultar contexto previo'
                : '▼ Ver contexto previo (-2 mensajes)'
            }}
          </generic-button>
        </div>

        @if (isContextExpanded()) {
          <div
            [id]="'context-visor-' + report().reportId"
            class="report-card__context-body"
            role="region"
            aria-label="Mensajes previos en el canal"
          >
            @if (report().context.length === 0) {
              <p class="report-card__context-empty">
                No hay mensajes previos registrados en el contexto inmediato.
              </p>
            } @else {
              @for (ctx of report().context; track ctx.position) {
                <div class="report-card__context-item">
                  <span class="report-card__context-sender">
                    [{{ ctx.position }}] {{ ctx.senderName }}:
                  </span>
                  <p class="report-card__context-text">{{ ctx.text }}</p>
                </div>
              }
            }
          </div>
        }
      </section>

      <!-- Action Buttons for Teacher Verdict -->
      <footer class="report-card__actions">
        <generic-button variant="danger" size="sm" type="button" (click)="onAccept()">
          Confirmar sanción
        </generic-button>
        <generic-button variant="secondary" size="sm" type="button" (click)="onReject()">
          Desestimar denuncia
        </generic-button>
      </footer>
    </article>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }

    .report-card {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      padding: 1.25rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-control);
      background: var(--tpi-surface);
      text-align: left;
      transition:
        border-color 0.2s ease,
        box-shadow 0.2s ease;
    }

    .report-card:hover {
      border-color: var(--tpi-primary);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
    }

    .report-card__header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding-bottom: 0.85rem;
      border-bottom: 1px solid var(--tpi-border);
    }

    .report-card__user-info {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .report-card__avatar {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2.5rem;
      height: 2.5rem;
      border-radius: 9999px;
      background: var(--tpi-primary);
      color: var(--tpi-surface);
      font-weight: 600;
      font-size: var(--fs-caption);
    }

    .report-card__author-name {
      margin: 0;
      font-size: var(--fs-body);
      font-weight: 600;
      color: var(--tpi-text);
    }

    .report-card__reporter-note {
      font-size: var(--fs-caption);
      color: var(--tpi-text-secondary);
    }

    .report-card__meta {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 0.35rem;
    }

    .report-card__date {
      font-size: var(--fs-caption);
      color: var(--tpi-text-secondary);
    }

    .report-card__badges {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .report-card__content {
      display: grid;
      gap: 1rem;
    }

    .report-card__section-label {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-bottom: 0.35rem;
      font-size: var(--fs-caption);
      font-weight: 600;
      color: var(--tpi-text-secondary);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .report-card__status-indicator {
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 9999px;
    }

    .report-card__status-indicator--danger {
      background: var(--tpi-danger);
    }

    .report-card__status-indicator--warning {
      background: var(--tpi-warning);
    }

    .report-card__reported-section {
      padding: 0.75rem 1rem;
      border-left: 3px solid var(--tpi-danger);
      border-radius: 0 var(--radius-control) var(--radius-control) 0;
      background: var(--tpi-surface);
    }

    .report-card__reported-message {
      margin: 0;
      font-size: var(--fs-body);
      line-height: 1.5;
      color: var(--tpi-text);
      font-style: italic;
    }

    .report-card__reason-section {
      padding: 0.75rem 1rem;
      border-left: 3px solid var(--tpi-warning);
      border-radius: 0 var(--radius-control) var(--radius-control) 0;
      background: var(--tpi-surface);
    }

    .report-card__reason-text {
      margin: 0;
      font-size: var(--fs-body);
      line-height: 1.5;
      color: var(--tpi-text);
    }

    .report-card__context {
      margin-top: 0.5rem;
    }

    .report-card__context-toggle-row {
      display: flex;
      justify-content: flex-start;
    }

    .report-card__context-body {
      display: grid;
      gap: 0.5rem;
      margin-top: 0.5rem;
      padding: 0.75rem 1rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-control);
      background: var(--tpi-surface);
    }

    .report-card__context-empty {
      margin: 0;
      font-size: var(--fs-caption);
      color: var(--tpi-text-secondary);
      font-style: italic;
    }

    .report-card__context-item {
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
      padding-bottom: 0.4rem;
      border-bottom: 1px dashed var(--tpi-border);
    }

    .report-card__context-item:last-child {
      border-bottom: none;
      padding-bottom: 0;
    }

    .report-card__context-sender {
      font-size: var(--fs-caption);
      font-weight: 600;
      color: var(--tpi-text-secondary);
    }

    .report-card__context-text {
      margin: 0;
      font-size: var(--fs-body);
      color: var(--tpi-text);
    }

    .report-card__actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 0.75rem;
      margin-top: 0.5rem;
      padding-top: 0.85rem;
      border-top: 1px solid var(--tpi-border);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportCardComponent {
  /** The report item to display. */
  readonly report = input.required<ProfessorReportQueueItem>();

  /** Emits when the professor clicks "Confirmar sanción" (ACCEPTED). */
  readonly accept = output<ProfessorReportQueueItem>();

  /** Emits when the professor clicks "Desestimar denuncia" (REJECTED). */
  readonly reject = output<ProfessorReportQueueItem>();

  /** Whether the adjacent context visor is currently expanded. */
  readonly isContextExpanded = signal<boolean>(false);

  /** Initials computed from the author name for avatar badge. */
  readonly authorInitials = computed(() => {
    try {
      const name = this.report().authorName ?? '';
      const parts = name.trim().split(/\s+/);
      if (parts.length >= 2) {
        return (parts[0][0] + parts[1][0]).toUpperCase();
      }
      return name.slice(0, 2).toUpperCase() || 'AU';
    } catch {
      return 'AU';
    }
  });

  /** Human-readable label for report reason category. */
  readonly reasonLabel = computed(() => {
    try {
      const category = this.report().reasonCategory;
      return REASON_LABELS[category] ?? category;
    } catch {
      return '';
    }
  });

  /** Visual tone for severity badge. */
  readonly severityTone = computed<ArcadeTone>(() => {
    try {
      const sev = (this.report().llmEvaluation?.severity ?? '').toUpperCase();
      if (sev === 'HIGH') {
        return 'red';
      }
      if (sev === 'MEDIUM') {
        return 'gold';
      }
      return 'cyan';
    } catch {
      return 'cyan';
    }
  });

  /** Localized label for severity badge. */
  readonly severityLabel = computed(() => {
    try {
      const sev = (this.report().llmEvaluation?.severity ?? '').toUpperCase();
      if (sev === 'HIGH') {
        return 'Severidad Alta';
      }
      if (sev === 'MEDIUM') {
        return 'Severidad Media';
      }
      return 'Severidad Baja';
    } catch {
      return 'Severidad Baja';
    }
  });

  /** Visual tone for LLM decision badge. */
  readonly decisionTone = computed<ArcadeTone>(() => {
    try {
      const dec = (this.report().llmEvaluation?.decision ?? '').toUpperCase();
      if (dec === 'BLOCK') {
        return 'red';
      }
      if (dec === 'ALLOW') {
        return 'green';
      }
      return 'gold';
    } catch {
      return 'gold';
    }
  });

  /** Accessible label for the card article. */
  readonly cardAriaLabel = computed(() => {
    try {
      const item = this.report();
      return `Reporte sobre mensaje de ${item.authorName}, denunciado por ${item.reporterName}, motivo ${this.reasonLabel()}`;
    } catch {
      return '';
    }
  });

  /** Toggles the adjacent context visor visibility. */
  toggleContext(): void {
    this.isContextExpanded.update(v => !v);
  }

  /** Handler for accept button. */
  onAccept(): void {
    this.accept.emit(this.report());
  }

  /** Handler for reject button. */
  onReject(): void {
    this.reject.emit(this.report());
  }
}
