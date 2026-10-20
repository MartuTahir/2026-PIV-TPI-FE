import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericSpinner,
  GenericTabs,
} from '@2026-p4-fe/ui';
import type { GenericTabItem } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { AppealsService } from '../../data-access/appeals.service';
import type { AppealQueueItem, AppealResolutionResult } from '../../data-access/appeals.models';
import { ChatReportsService } from '../../data-access/chat-reports.service';
import type {
  ProfessorReportQueueItem,
  ResolveReportResult,
} from '../../data-access/chat-reports.models';
import { AppealCardComponent } from '../../ui/appeal-card/appeal-card.component';
import { AppealResolutionModalComponent } from '../../ui/appeal-resolution-modal/appeal-resolution-modal.component';
import { ReportCardComponent } from '../../ui/report-card/report-card.component';
import { ReportResolutionModalComponent } from '../../ui/report-resolution-modal/report-resolution-modal.component';

const TAB_APPEALS = 'appeals';
const TAB_REPORTS = 'reports';
type ModerationTab = typeof TAB_APPEALS | typeof TAB_REPORTS;

/**
 * Smart container component displaying the teacher's pending moderation appeals queue
 * and reported messages queue with tabs, adjacent context and resolution controls (HU 4/7, HU 5/3).
 */
@Component({
  selector: 'app-professor-appeals-inbox',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericSpinner,
    GenericTabs,
    TPipe,
    AppealCardComponent,
    AppealResolutionModalComponent,
    ReportCardComponent,
    ReportResolutionModalComponent,
  ],
  template: `
    <section
      class="appeals-inbox"
      [class.appeals-inbox-compact]="compact()"
      aria-labelledby="inbox-title"
    >
      <!-- Section Header -->
      <header class="appeals-inbox-header">
        <div>
          <h2 id="inbox-title" class="appeals-inbox-title">
            {{ 'chat.moderationQueue.title' | t }}
          </h2>
          @if (!compact()) {
            <p class="appeals-inbox-subtitle">
              {{ 'chat.moderationQueue.subtitle' | t }}
            </p>
          }
        </div>

        @if (showsCourseField()) {
          <!-- Course Selector / Filter bar -->
          <div class="appeals-inbox-course-bar">
            <div class="appeals-inbox-course-input-row">
              <generic-input
                id="course-id-input"
                [label]="'chat.moderationQueue.courseLabel' | t"
                [placeholder]="'chat.moderationQueue.coursePlaceholder' | t"
                [value]="activeCourseId() ?? ''"
                (valueChange)="onCourseIdChange($event)"
              />
              <generic-button
                variant="secondary"
                size="sm"
                type="button"
                (click)="refreshCurrent()"
              >
                {{ 'chat.moderationQueue.refresh' | t }}
              </generic-button>
            </div>
          </div>
        }
      </header>

      <!-- RBAC Security Check (BR-01) -->
      @if (!isAuthorized()) {
        <div class="appeals-inbox-state-container">
          <generic-callout tone="danger" [title]="'chat.moderationQueue.accessDeniedTitle' | t">
            <p>
              {{ 'chat.moderationQueue.accessDeniedMessage' | t }}
            </p>
          </generic-callout>
        </div>
      } @else if (!activeCourseId()) {
        <!-- Prompt to enter a course ID if not present in route -->
        <div class="appeals-inbox-state-container">
          <generic-empty-state
            [title]="'chat.moderationQueue.selectCourseTitle' | t"
            [description]="'chat.moderationQueue.selectCourseDescription' | t"
          />
        </div>
      } @else {
        <!-- Moderation Tabs (Appeals vs Reports) -->
        <generic-tabs
          idPrefix="moderation-inbox"
          [tabs]="tabItems()"
          [activeId]="activeTab()"
          (tabChange)="onTabChange($event)"
        />

        @if (activeTab() === 'appeals') {
          <!-- Tab 1: AI Block Appeals -->
          @if (appealsResource.isLoading()) {
            <div class="appeals-inbox-state-container">
              <generic-spinner [label]="'chat.moderationQueue.loadingAppeals' | t" />
            </div>
          } @else if (appealsResource.error()) {
            <div class="appeals-inbox-state-container">
              <generic-callout tone="red" [title]="'chat.moderationQueue.errorAppealsTitle' | t">
                <p>
                  {{ 'chat.moderationQueue.errorAppealsDescription' | t }}
                </p>
                @if (appealErrorDetail(); as detail) {
                  <p>{{ detail }}</p>
                }
                <div class="appeals-inbox-retry-row">
                  <generic-button
                    variant="ghost"
                    size="sm"
                    type="button"
                    (click)="refreshAppeals()"
                  >
                    {{ 'chat.moderationQueue.retry' | t }}
                  </generic-button>
                </div>
              </generic-callout>
            </div>
          } @else if (pendingAppeals().length === 0) {
            <div class="appeals-inbox-state-container">
              <generic-empty-state
                [title]="'chat.moderationQueue.emptyAppealsTitle' | t"
                [description]="'chat.moderationQueue.emptyAppealsDescription' | t"
              />
            </div>
          } @else {
            <div class="appeals-inbox-stats-bar">
              <span class="appeals-inbox-badge-count">
                <strong>{{ pendingAppeals().length }}</strong>
                {{
                  pendingAppeals().length === 1
                    ? ('chat.moderationQueue.pendingAppealSingular' | t)
                    : ('chat.moderationQueue.pendingAppealPlural' | t)
                }}
              </span>
            </div>

            <ul class="appeals-inbox-list" role="list">
              @for (item of pendingAppeals(); track item.appealId) {
                <li class="appeals-inbox-item">
                  <app-appeal-card
                    [appeal]="item"
                    (accept)="onAcceptAppeal(item)"
                    (reject)="onRejectAppeal(item)"
                  />
                </li>
              }
            </ul>
          }
        } @else {
          <!-- Tab 2: User Reported Messages -->
          @if (reportsResource.isLoading()) {
            <div class="appeals-inbox-state-container">
              <generic-spinner [label]="'chat.moderationQueue.loadingReports' | t" />
            </div>
          } @else if (reportsResource.error()) {
            <div class="appeals-inbox-state-container">
              <generic-callout tone="red" [title]="'chat.moderationQueue.errorReportsTitle' | t">
                <p>
                  {{ 'chat.moderationQueue.errorReportsDescription' | t }}
                </p>
                @if (reportErrorDetail(); as detail) {
                  <p>{{ detail }}</p>
                }
                <div class="appeals-inbox-retry-row">
                  <generic-button
                    variant="ghost"
                    size="sm"
                    type="button"
                    (click)="refreshReports()"
                  >
                    {{ 'chat.moderationQueue.retry' | t }}
                  </generic-button>
                </div>
              </generic-callout>
            </div>
          } @else if (pendingReports().length === 0) {
            <div class="appeals-inbox-state-container">
              <generic-empty-state
                [title]="'chat.moderationQueue.emptyReportsTitle' | t"
                [description]="'chat.moderationQueue.emptyReportsDescription' | t"
              />
            </div>
          } @else {
            <div class="appeals-inbox-stats-bar">
              <span class="appeals-inbox-badge-count">
                <strong>{{ pendingReports().length }}</strong>
                {{
                  pendingReports().length === 1
                    ? ('chat.moderationQueue.pendingReportSingular' | t)
                    : ('chat.moderationQueue.pendingReportPlural' | t)
                }}
              </span>
            </div>

            <ul class="appeals-inbox-list" role="list">
              @for (item of pendingReports(); track item.reportId) {
                <li class="appeals-inbox-item">
                  <app-report-card
                    [report]="item"
                    (accept)="onAcceptReport(item)"
                    (reject)="onRejectReport(item)"
                  />
                </li>
              }
            </ul>
          }
        }
      }

      <!-- Appeal Resolution Modal (T06) -->
      @if (selectedAppeal(); as appealItem) {
        <app-appeal-resolution-modal
          [(open)]="isResolutionModalOpen"
          [appeal]="appealItem"
          [action]="selectedAction()"
          (resolved)="onAppealResolved($event)"
          (cancelled)="onResolutionModalCancelled()"
        />
      }

      <!-- Report Resolution Modal (HU 5/3) -->
      @if (selectedReport(); as reportItem) {
        <app-report-resolution-modal
          [(open)]="isReportResolutionModalOpen"
          [report]="reportItem"
          [action]="selectedReportAction()"
          (resolved)="onReportResolved($event)"
          (cancelled)="onReportModalCancelled()"
        />
      }
    </section>
  `,
  styleUrl: './professor-appeals-inbox.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfessorAppealsInboxComponent {
  private readonly appealsService = inject(AppealsService);
  private readonly reportsService = inject(ChatReportsService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(I18nPort);

  /** Optional input when embedding component with predefined course. */
  readonly courseIdInput = input<string | null>(null);

  /** Fits the floating chat panel: shorter header. */
  readonly compact = input(false);

  /** Active tab: 'appeals' or 'reports'. */
  readonly activeTab = signal<ModerationTab>(TAB_APPEALS);

  /** The manual course field is the only way to pick a course when none is bound. */
  readonly showsCourseField = computed(() => !this.compact() || !this.courseIdInput());

  /** Internal signal tracking the currently selected course UUID. */
  private readonly selectedCourseId = signal<string | null>(null);

  /** Resolved course identifier from input, route param or internal selection. */
  readonly activeCourseId = computed(() => {
    if (this.courseIdInput()) {
      return this.courseIdInput();
    }
    if (this.selectedCourseId()) {
      return this.selectedCourseId();
    }
    const paramId = this.route.snapshot.paramMap.get('courseId');
    if (paramId) {
      return paramId;
    }
    const queryId = this.route.snapshot.queryParamMap.get('courseId');
    return queryId ?? null;
  });

  /** RBAC Authority check enforcing BR-01: requires PROFESSOR or ADMIN. */
  readonly isAuthorized = computed(() => {
    const roles = this.tokenStore.roles();
    return roles.includes('PROFESSOR') || roles.includes('ADMIN');
  });

  /** Declarative reactive resource fetching appeals via httpResource. */
  readonly appealsResource = this.appealsService.getAppealsResource(this.activeCourseId);

  /** Declarative reactive resource fetching reported messages via httpResource. */
  readonly reportsResource = this.reportsService.getReportsResource(this.activeCourseId);

  /** Filtered list of pending appeals. */
  readonly pendingAppeals = computed(() => {
    if (this.appealsResource.error()) return [];
    const value = this.appealsResource.value();
    return Array.isArray(value) ? value : [];
  });

  /** Filtered list of pending reports. */
  readonly pendingReports = computed(() => {
    if (this.reportsResource.error()) return [];
    const value = this.reportsResource.value();
    return Array.isArray(value) ? value : [];
  });

  /** Tab items configuration for GenericTabs. */
  readonly tabItems = computed<GenericTabItem[]>(() => {
    const appealsCount = this.pendingAppeals().length;
    const reportsCount = this.pendingReports().length;

    return [
      {
        id: TAB_APPEALS,
        label: this.i18n.t('chat.moderationQueue.tabAppeals'),
        count: appealsCount > 0 ? appealsCount : undefined,
      },
      {
        id: TAB_REPORTS,
        label: this.i18n.t('chat.moderationQueue.tabReports'),
        count: reportsCount > 0 ? reportsCount : undefined,
      },
    ];
  });

  /** Status the server returned when the appeals queue could not be loaded. */
  readonly appealErrorDetail = computed(() => {
    const error = this.appealsResource.error();
    if (!error) return '';
    if (error instanceof HttpErrorResponse) {
      const body = typeof error.error === 'string' ? error.error : error.message;
      return `${error.status} ${body}`.trim();
    }
    return error instanceof Error ? error.message : '';
  });

  /** Status the server returned when the reports queue could not be loaded. */
  readonly reportErrorDetail = computed(() => {
    const error = this.reportsResource.error();
    if (!error) return '';
    if (error instanceof HttpErrorResponse) {
      const body = typeof error.error === 'string' ? error.error : error.message;
      return `${error.status} ${body}`.trim();
    }
    return error instanceof Error ? error.message : '';
  });

  /** Controls visibility of the appeal resolution modal (T06). */
  readonly isResolutionModalOpen = signal<boolean>(false);

  /** Currently selected appeal item to be resolved in the modal. */
  readonly selectedAppeal = signal<AppealQueueItem | null>(null);

  /** Currently selected verdict action for the appeal modal. */
  readonly selectedAction = signal<'ACCEPTED' | 'REJECTED' | null>(null);

  /** Controls visibility of the report resolution modal (HU 5/3). */
  readonly isReportResolutionModalOpen = signal<boolean>(false);

  /** Currently selected report item to be resolved in the modal. */
  readonly selectedReport = signal<ProfessorReportQueueItem | null>(null);

  /** Currently selected verdict action for the report modal. */
  readonly selectedReportAction = signal<'ACCEPTED' | 'REJECTED' | null>(null);

  /** Updates the active tab selection. */
  onTabChange(tab: GenericTabItem | string): void {
    const id = typeof tab === 'string' ? tab : tab.id;
    if (id === TAB_APPEALS || id === TAB_REPORTS) {
      this.activeTab.set(id);
    }
  }

  /** Updates the selected course id from user input. */
  onCourseIdChange(value: string): void {
    this.selectedCourseId.set(value.trim() || null);
  }

  /** Reloads both moderation resources. */
  refreshCurrent(): void {
    if (this.activeTab() === TAB_APPEALS) {
      this.refreshAppeals();
    } else {
      this.refreshReports();
    }
  }

  /** Reloads the appeals queue resource. */
  refreshAppeals(): void {
    this.appealsResource.reload();
  }

  /** Reloads the reports queue resource. */
  refreshReports(): void {
    this.reportsResource.reload();
  }

  /** Action triggered when teacher selects "Aceptar (Habilitar)" on an appeal. */
  onAcceptAppeal(appeal: AppealQueueItem): void {
    this.selectedAppeal.set(appeal);
    this.selectedAction.set('ACCEPTED');
    this.isResolutionModalOpen.set(true);
  }

  /** Action triggered when teacher selects "Rechazar (Mantener bloqueo)" on an appeal. */
  onRejectAppeal(appeal: AppealQueueItem): void {
    this.selectedAppeal.set(appeal);
    this.selectedAction.set('REJECTED');
    this.isResolutionModalOpen.set(true);
  }

  /** Callback when appeal is successfully resolved. */
  onAppealResolved(_result: AppealResolutionResult): void {
    this.selectedAppeal.set(null);
    this.selectedAction.set(null);
    this.refreshAppeals();
  }

  /** Callback when appeal modal is cancelled or closed. */
  onResolutionModalCancelled(): void {
    this.selectedAppeal.set(null);
    this.selectedAction.set(null);
  }

  /** Action triggered when teacher clicks "Confirmar sanción" on a report. */
  onAcceptReport(report: ProfessorReportQueueItem): void {
    this.selectedReport.set(report);
    this.selectedReportAction.set('ACCEPTED');
    this.isReportResolutionModalOpen.set(true);
  }

  /** Action triggered when teacher clicks "Desestimar denuncia" on a report. */
  onRejectReport(report: ProfessorReportQueueItem): void {
    this.selectedReport.set(report);
    this.selectedReportAction.set('REJECTED');
    this.isReportResolutionModalOpen.set(true);
  }

  /** Callback when report is successfully resolved. */
  onReportResolved(_result: ResolveReportResult): void {
    this.selectedReport.set(null);
    this.selectedReportAction.set(null);
    this.refreshReports();
  }

  /** Callback when report modal is cancelled or closed. */
  onReportModalCancelled(): void {
    this.selectedReport.set(null);
    this.selectedReportAction.set(null);
  }
}
