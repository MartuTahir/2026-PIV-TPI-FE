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

import { take } from 'rxjs';

import { ArcadeTone, GenericBadge, GenericButton, GenericSpinner } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ChatReportsService } from '../../data-access/chat-reports.service';
import type {
  ProfessorReportQueueItem,
  ReportContextMessage,
  ReportReasonCategory,
} from '../../data-access/chat-reports.models';
import { ResolvedPersonNameComponent } from '../resolved-person-name/resolved-person-name.component';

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
 * with AI diagnostic badges, adjacent context visor, and professor resolution action.
 */
@Component({
  selector: 'app-report-card',
  standalone: true,
  imports: [
    DatePipe,
    GenericBadge,
    GenericButton,
    GenericSpinner,
    TPipe,
    ResolvedPersonNameComponent,
  ],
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
            <h3 class="report-card-author-name">
              @if (effectiveAuthorId()) {
                <app-resolved-person-name
                  [userId]="effectiveAuthorId()!"
                  [fallback]="report().authorName || ('chat.moderationQueue.defaultAuthor' | t)"
                />
              } @else {
                {{ report().authorName || ('chat.moderationQueue.defaultAuthor' | t) }}
              }
            </h3>
            <span class="report-card-reporter-note">
              {{ 'chat.moderationQueue.reportedBy' | t }}:
              <strong>
                @if (report().reporterId) {
                  <app-resolved-person-name
                    [userId]="report().reporterId"
                    [fallback]="
                      report().reporterName || ('chat.moderationQueue.defaultReporter' | t)
                    "
                  />
                } @else {
                  {{ report().reporterName || ('chat.moderationQueue.defaultReporter' | t) }}
                }
              </strong>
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
            @if (isLoadingDetail()) {
              <span class="report-card-loading-msg">
                {{ 'chat.moderationQueue.loadingReports' | t }}
              </span>
            } @else {
              "{{ displayContent() }}"
            }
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
            @if (isLoadingDetail()) {
              <generic-spinner size="sm" [label]="'chat.moderationQueue.loadingReports' | t" />
            } @else if (contextList().length === 0) {
              <p class="report-card-context-empty">
                {{ 'chat.moderationQueue.emptyContext' | t }}
              </p>
            } @else {
              @for (ctx of contextList(); track ctx.position) {
                <div class="report-card-context-item">
                  <span class="report-card-context-sender">
                    @if (ctx.authorId) {
                      <app-resolved-person-name
                        [userId]="ctx.authorId"
                        [fallback]="ctx.senderName"
                      />
                      :
                    } @else {
                      [{{ ctx.position }}] {{ ctx.senderName }}:
                    }
                  </span>
                  <p class="report-card-context-text">{{ ctx.text }}</p>
                </div>
              }
            }
          </div>
        }
      </section>

      <!-- Action Button for Teacher Resolution -->
      <footer class="report-card-actions">
        <generic-button variant="primary" size="sm" type="button" (click)="onResolve()">
          {{ 'chat.moderationQueue.actionResolve' | t }}
        </generic-button>
      </footer>
    </article>
  `,
  styleUrl: './report-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportCardComponent {
  private readonly reportsService = inject(ChatReportsService);
  private readonly i18n = inject(I18nPort);

  /** The report item to display. */
  readonly report = input.required<ProfessorReportQueueItem>();

  /** Associated course UUID used to fetch detail. */
  readonly courseId = input<string | null>(null);

  /** Emits when the professor clicks "Resolver reporte". */
  readonly resolve = output<ProfessorReportQueueItem>();

  /** Emits for backwards compatibility with legacy callers. */
  readonly accept = output<ProfessorReportQueueItem>();
  readonly reject = output<ProfessorReportQueueItem>();

  /** Full message content retrieved from detailed incident endpoint. */
  readonly detailedContent = signal<string | null>(null);

  /** Origin message author ID retrieved from detailed incident endpoint. */
  readonly originAuthorId = signal<string | null>(null);

  /** Surrounding message context retrieved from detailed incident endpoint. */
  readonly detailedContext = signal<ReportContextMessage[] | null>(null);

  /** Whether the detailed incident endpoint is currently loading. */
  readonly isLoadingDetail = signal<boolean>(false);

  /** Whether the adjacent context visor is currently expanded. */
  readonly isContextExpanded = signal<boolean>(false);

  /** Effective course ID derived from input or report item. */
  readonly effectiveCourseId = computed(() => this.courseId() ?? this.report().courseId ?? null);

  /** Effective author ID for public profile resolution. */
  readonly effectiveAuthorId = computed(
    () => this.originAuthorId() ?? this.report().authorId ?? null,
  );

  /** Displayed message content (prefers loaded detail over summary placeholder). */
  readonly displayContent = computed(() => this.detailedContent() ?? this.report().reportedContent);

  /** Displayed adjacent context list. */
  readonly contextList = computed(() => this.detailedContext() ?? this.report().context);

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

  /**
   * Fetches full incident message and surrounding context from backend.
   * Must only be called on explicit user action (toggleContext or modal open)
   * to avoid N+1 audit rows per rendered card (BR-02).
   */
  fetchIncidentDetail(courseId: string, incidentId: string): void {
    this.isLoadingDetail.set(true);
    this.reportsService.getIncidentDetail(courseId, incidentId).subscribe({
      next: detail => {
        this.isLoadingDetail.set(false);
        if (detail.originMessage?.content) {
          this.detailedContent.set(detail.originMessage.content);
        }
        if (detail.originMessage?.authorId) {
          this.originAuthorId.set(detail.originMessage.authorId);
        }
        const ctx: ReportContextMessage[] = [];
        let pos = -(detail.previousContext?.length ?? 0);
        for (const m of detail.previousContext ?? []) {
          ctx.push({
            position: pos++,
            senderName: this.roleLabel(m.authorRole),
            text: m.content,
            authorId: m.authorId,
          });
        }
        for (const m of detail.nextContext ?? []) {
          ctx.push({
            position: ++pos,
            senderName: this.roleLabel(m.authorRole),
            text: m.content,
            authorId: m.authorId,
          });
        }
        this.detailedContext.set(ctx);
      },
      error: () => {
        this.isLoadingDetail.set(false);
      },
    });
  }

  /** Toggles the adjacent context visor visibility. */
  toggleContext(): void {
    const next = !this.isContextExpanded();
    this.isContextExpanded.set(next);
    if (next && !this.detailedContent() && !this.isLoadingDetail()) {
      const cid = this.effectiveCourseId();
      const rid = this.report().reportId;
      if (cid && rid) {
        this.fetchIncidentDetail(cid, rid);
      }
    }
  }

  private buildEnrichedReport(): ProfessorReportQueueItem {
    return {
      ...this.report(),
      authorId: this.effectiveAuthorId() ?? this.report().authorId,
      reportedContent: this.displayContent(),
      context: this.contextList(),
    };
  }

  /**
   * Handler for resolve button.
   * If the incident detail has not been fetched yet, loads it first (to populate
   * reportedContent in the modal) and emits only after the response arrives.
   * This is the only moment in BR-02 auditing that is legitimate: the professor
   * explicitly intends to review and resolve the incident.
   */
  onResolve(): void {
    const cid = this.effectiveCourseId();
    const rid = this.report().reportId;

    if (!this.detailedContent() && !this.isLoadingDetail() && cid && rid) {
      this.isLoadingDetail.set(true);
      this.reportsService
        .getIncidentDetail(cid, rid)
        .pipe(take(1))
        .subscribe({
          next: detail => {
            this.isLoadingDetail.set(false);
            if (detail.originMessage?.content) {
              this.detailedContent.set(detail.originMessage.content);
            }
            if (detail.originMessage?.authorId) {
              this.originAuthorId.set(detail.originMessage.authorId);
            }
            if (!this.detailedContext()) {
              const ctx: ReportContextMessage[] = [];
              let pos = -(detail.previousContext?.length ?? 0);
              for (const m of detail.previousContext ?? []) {
                ctx.push({
                  position: pos++,
                  senderName: this.roleLabel(m.authorRole),
                  text: m.content,
                  authorId: m.authorId,
                });
              }
              for (const m of detail.nextContext ?? []) {
                ctx.push({
                  position: ++pos,
                  senderName: this.roleLabel(m.authorRole),
                  text: m.content,
                  authorId: m.authorId,
                });
              }
              this.detailedContext.set(ctx);
            }
            const enriched = this.buildEnrichedReport();
            this.resolve.emit(enriched);
            this.accept.emit(enriched);
          },
          error: () => {
            this.isLoadingDetail.set(false);
            // Emit with best-available data rather than blocking the professor.
            const enriched = this.buildEnrichedReport();
            this.resolve.emit(enriched);
            this.accept.emit(enriched);
          },
        });
    } else {
      const item = this.buildEnrichedReport();
      this.resolve.emit(item);
      this.accept.emit(item);
    }
  }

  /** Handler for legacy accept button / test call. */
  onAccept(): void {
    this.onResolve();
  }

  /** Handler for legacy reject button / test call. */
  onReject(): void {
    const item = this.buildEnrichedReport();
    this.reject.emit(item);
    this.resolve.emit(item);
  }

  /**
   * Maps a backend authorRole value to a translated display label.
   * RetainedMessageView does not carry user names, so the role is used as
   * a fallback label — translated to avoid raw enum strings in the UI.
   */
  private roleLabel(authorRole: string): string {
    const normalized = (authorRole ?? '').toUpperCase();
    if (normalized === 'PROFESSOR' || normalized === 'TEACHER') {
      return this.i18n.t('chat.moderationQueue.roleProfessor');
    }
    return this.i18n.t('chat.moderationQueue.roleStudent');
  }
}
