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
import type { AppealQueueItem } from '../../data-access/appeals.models';

/**
 * Presentational card component rendering a single moderation appeal item
 * with expandable adjacent message context and verdict action buttons (T05).
 */
@Component({
  selector: 'app-appeal-card',
  standalone: true,
  imports: [DatePipe, GenericBadge, GenericButton, TPipe],
  template: `
    <article class="appeal-card" role="article" [attr.aria-label]="cardAriaLabel()">
      <!-- Card Header: Student details, legajo and timestamp -->
      <header class="appeal-card-header">
        <div class="appeal-card-student-info">
          <span class="appeal-card-avatar" aria-hidden="true">
            {{ studentInitials() }}
          </span>
          <div>
            <span class="appeal-card-section-label">
              {{ 'chat.moderationQueue.author' | t }}
            </span>
            <h3 class="appeal-card-student-name">{{ appeal().studentName }}</h3>
            <span class="appeal-card-legajo">
              {{ 'chat.moderationQueue.studentLegajo' | t: { legajo: appeal().studentLegajo } }}
            </span>
          </div>
        </div>

        <div class="appeal-card-meta">
          <time class="appeal-card-date" [attr.datetime]="appeal().createdAt">
            {{ appeal().createdAt | date: 'dd/MM/yyyy HH:mm' }}
          </time>
          <div class="appeal-card-badges">
            <generic-badge tone="secondary" appearance="outline" size="sm">
              {{ appeal().detectedCategory }}
            </generic-badge>
            <generic-badge [tone]="severityTone()" appearance="soft" size="sm">
              {{ severityLabel() }}
            </generic-badge>
          </div>
        </div>
      </header>

      <!-- Main Content: Blocked message & student justification -->
      <div class="appeal-card-content">
        <!-- Blocked Message Box -->
        <div class="appeal-card-blocked-section">
          <span class="appeal-card-section-label">
            <span
              class="appeal-card-status-indicator appeal-card-indicator-danger"
              aria-hidden="true"
            ></span>
            {{ 'chat.moderationQueue.reportedMessage' | t }}
          </span>
          <blockquote class="appeal-card-blocked-message">
            "{{ appeal().blockedContent }}"
          </blockquote>
        </div>

        <!-- Student Appeal Reason -->
        <div class="appeal-card-descargo-section">
          <span class="appeal-card-section-label">
            <span
              class="appeal-card-status-indicator appeal-card-indicator-info"
              aria-hidden="true"
            ></span>
            {{ 'chat.moderationQueue.studentDescargo' | t }}
          </span>
          <p class="appeal-card-descargo-text">
            {{ appeal().appealReason }}
          </p>
        </div>
      </div>

      <!-- Adjacent Context Collapsible Visor (RF-CHT-14) -->
      <section
        class="appeal-card-context"
        [attr.aria-label]="'chat.moderationQueue.adjacentContext' | t"
      >
        <div class="appeal-card-context-toggle-row">
          <generic-button
            variant="ghost"
            size="sm"
            type="button"
            [attr.aria-expanded]="isContextExpanded()"
            [attr.aria-controls]="'context-visor-' + appeal().appealId"
            (click)="toggleContext()"
          >
            {{
              isContextExpanded()
                ? ('chat.moderationQueue.hideAppealContext' | t)
                : ('chat.moderationQueue.showAppealContext' | t)
            }}
          </generic-button>
        </div>

        @if (isContextExpanded()) {
          <div
            [id]="'context-visor-' + appeal().appealId"
            class="appeal-card-context-body"
            role="region"
            [attr.aria-label]="'chat.moderationQueue.adjacentContext' | t"
          >
            <!-- Previous Message -->
            <div class="appeal-card-timeline-item">
              <span class="appeal-card-timeline-badge">
                {{ 'chat.moderationQueue.prevMessage' | t }}
              </span>
              @if (appeal().previousMessage) {
                <p class="appeal-card-adjacent-text">
                  {{ appeal().previousMessage }}
                </p>
              } @else {
                <p class="appeal-card-adjacent-text appeal-card-adjacent-text-empty">
                  {{ 'chat.moderationQueue.startOfConversation' | t }}
                </p>
              }
            </div>

            <!-- Blocked Message in Sequence -->
            <div class="appeal-card-timeline-item appeal-card-timeline-item-active">
              <span class="appeal-card-timeline-badge appeal-card-timeline-badge-blocked">
                {{ 'chat.moderationQueue.blockedMessageLabel' | t }}
              </span>
              <p class="appeal-card-adjacent-text appeal-card-adjacent-text-blocked">
                {{ appeal().blockedContent }}
              </p>
            </div>

            <!-- Next Message -->
            <div class="appeal-card-timeline-item">
              <span class="appeal-card-timeline-badge">
                {{ 'chat.moderationQueue.nextMessage' | t }}
              </span>
              @if (appeal().nextMessage) {
                <p class="appeal-card-adjacent-text">
                  {{ appeal().nextMessage }}
                </p>
              } @else {
                <p class="appeal-card-adjacent-text appeal-card-adjacent-text-empty">
                  {{ 'chat.moderationQueue.endOfConversation' | t }}
                </p>
              }
            </div>
          </div>
        }
      </section>

      <!-- Action Footer: Aceptar / Rechazar -->
      <footer class="appeal-card-actions">
        <generic-button variant="success" size="md" type="button" (click)="onAccept()">
          {{ 'chat.moderationQueue.actionAllow' | t }}
        </generic-button>

        <generic-button variant="danger" size="md" type="button" (click)="onReject()">
          {{ 'chat.moderationQueue.actionKeepBlocked' | t }}
        </generic-button>
      </footer>
    </article>
  `,
  styleUrl: './appeal-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppealCardComponent {
  private readonly i18n = inject(I18nPort);

  /** The appeal queue item to display. */
  readonly appeal = input.required<AppealQueueItem>();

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

  /** Localized label for severity badge. */
  readonly severityLabel = computed(() => {
    const sev = (this.appeal().severity ?? '').toUpperCase();
    if (sev === 'HIGH') {
      return this.i18n.t('chat.moderationQueue.severityHigh');
    }
    if (sev === 'MEDIUM') {
      return this.i18n.t('chat.moderationQueue.severityMedium');
    }
    return this.i18n.t('chat.moderationQueue.severityLow');
  });

  /** Accessible label for the entire article. */
  readonly cardAriaLabel = computed(() => {
    const app = this.appeal();
    return this.i18n.t('chat.moderationQueue.appealCardAriaLabel', {
      student: app.studentName,
      legajo: app.studentLegajo,
      category: app.detectedCategory,
    });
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
