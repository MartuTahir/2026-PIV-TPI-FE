import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { ArcadeTone, GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type {
  ProfessorReportQueueItem,
  ReportReasonCategory,
} from '../../data-access/chat-reports.models';

const REASON_I18N_KEYS: Record<ReportReasonCategory, string> = {
  HARASSMENT: 'chat.report.reasons.harassment',
  INAPPROPRIATE_CONTENT: 'chat.report.reasons.inappropriateContent',
  HATE_SPEECH: 'chat.report.reasons.hateSpeech',
  SPAM: 'chat.report.reasons.spam',
  VIOLENCE: 'chat.report.reasons.violence',
  OTHER: 'chat.report.reasons.other',
};

/**
 * Presentational card component rendering a single reported chat message incident
 * with AI diagnostic badges, adjacent context visor, and professor verdict actions.
 */
@Component({
  selector: 'app-report-card',
  standalone: true,
  imports: [DatePipe, GenericBadge, GenericButton, TPipe],
  template: `
    <article class="report-card" role="article" [attr.aria-label]="cardAriaLabel()">
      <!-- Header: Author, reporter and incident metadata -->
      <header class="report-card-header">
        <div class="report-card-user-info">
          <span class="report-card-avatar" aria-hidden="true">
            {{ authorInitials() }}
          </span>
          <div>
            <span class="report-card-section-label">
              {{ 'chat.moderationQueue.author' | t }}
            </span>
            <h3 class="report-card-author-name">{{ report().authorName }}</h3>
            <span class="report-card-reporter-note">
              {{ 'chat.moderationQueue.reportedBy' | t }}:
              <strong>{{ report().reporterName }}</strong>
            </span>
          </div>
        </div>

        <div class="report-card-meta">
          <time class="report-card-date" [attr.datetime]="report().reportedAt">
            {{ report().reportedAt | date: 'dd/MM/yyyy HH:mm' }}
          </time>
          <div class="report-card-badges">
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
      <div class="report-card-content">
        <!-- Reported Message Body -->
        <div class="report-card-reported-section">
          <span class="report-card-section-label">
            <span
              class="report-card-status-indicator report-card-indicator-danger"
              aria-hidden="true"
            ></span>
            {{ 'chat.moderationQueue.reportedMessage' | t }}
          </span>
          <blockquote class="report-card-reported-message">
            "{{ report().reportedContent }}"
          </blockquote>
        </div>

        <!-- Reporter Reason / Comment -->
        <div class="report-card-reason-section">
          <span class="report-card-section-label">
            <span
              class="report-card-status-indicator report-card-indicator-warning"
              aria-hidden="true"
            ></span>
            {{ 'chat.moderationQueue.reason' | t }}
          </span>
          <p class="report-card-reason-text">
            {{ report().reasonComment || reasonLabel() }}
          </p>
        </div>
      </div>

      <!-- Adjacent Context Visor (-2, -1 messages) -->
      <section
        class="report-card-context"
        [attr.aria-label]="'chat.moderationQueue.adjacentContext' | t"
      >
        <div class="report-card-context-toggle-row">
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
                ? ('chat.moderationQueue.hideContext' | t)
                : ('chat.moderationQueue.showContext' | t)
            }}
          </generic-button>
        </div>

        @if (isContextExpanded()) {
          <div
            [id]="'context-visor-' + report().reportId"
            class="report-card-context-body"
            role="region"
            [attr.aria-label]="'chat.moderationQueue.adjacentContext' | t"
          >
            @if (report().context.length === 0) {
              <p class="report-card-context-empty">
                {{ 'chat.moderationQueue.emptyContext' | t }}
              </p>
            } @else {
              @for (ctx of report().context; track ctx.position) {
                <div class="report-card-context-item">
                  <span class="report-card-context-sender">
                    [{{ ctx.position }}] {{ ctx.senderName }}:
                  </span>
                  <p class="report-card-context-text">{{ ctx.text }}</p>
                </div>
              }
            }
          </div>
        }
      </section>

      <!-- Action Buttons for Teacher Verdict -->
      <footer class="report-card-actions">
        <generic-button variant="danger" size="sm" type="button" (click)="onAccept()">
          {{ 'chat.moderationQueue.actionBlock' | t }}
        </generic-button>
        <generic-button variant="secondary" size="sm" type="button" (click)="onReject()">
          {{ 'chat.moderationQueue.actionDismiss' | t }}
        </generic-button>
      </footer>
    </article>
  `,
  styleUrl: './report-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportCardComponent {
  private readonly i18n = inject(I18nPort);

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
    const name = this.report().authorName ?? '';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase() || 'AU';
  });

  /** Human-readable localized label for report reason category. */
  readonly reasonLabel = computed(() => {
    const category = this.report().reasonCategory;
    const key = REASON_I18N_KEYS[category];
    return key ? this.i18n.t(key) : category;
  });

  /** Visual tone for severity badge. */
  readonly severityTone = computed<ArcadeTone>(() => {
    const sev = (this.report().llmEvaluation?.severity ?? '').toUpperCase();
    if (sev === 'HIGH') {
      return 'red';
    }
    if (sev === 'MEDIUM') {
      return 'gold';
    }
    return 'cyan';
  });

  /** Localized label for severity badge. */
  readonly severityLabel = computed(() => {
    const sev = (this.report().llmEvaluation?.severity ?? '').toUpperCase();
    if (sev === 'HIGH') {
      return this.i18n.t('chat.moderationQueue.severityHigh');
    }
    if (sev === 'MEDIUM') {
      return this.i18n.t('chat.moderationQueue.severityMedium');
    }
    return this.i18n.t('chat.moderationQueue.severityLow');
  });

  /** Visual tone for LLM decision badge. */
  readonly decisionTone = computed<ArcadeTone>(() => {
    const dec = (this.report().llmEvaluation?.decision ?? '').toUpperCase();
    if (dec === 'BLOCK') {
      return 'red';
    }
    if (dec === 'ALLOW') {
      return 'green';
    }
    return 'gold';
  });

  /** Accessible label for the card article. */
  readonly cardAriaLabel = computed(() => {
    const item = this.report();
    return this.i18n.t('chat.moderationQueue.cardAriaLabel', {
      author: item.authorName,
      reporter: item.reporterName,
      reason: this.reasonLabel(),
    });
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
