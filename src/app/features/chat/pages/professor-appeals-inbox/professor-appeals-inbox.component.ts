import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericEmptyState,
  GenericInput,
  GenericSpinner,
  GenericTabs,
} from '@2026-p4-fe/ui';
import type { GenericTabItem } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { I18nPort } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { AppealsService } from '../../data-access/appeals.service';
import type { AppealQueueItem, AppealResolutionResult } from '../../data-access/appeals.models';
import { isPlaceholderPersonName } from '../../data-access/person-name';
import { ChatReportsService } from '../../data-access/chat-reports.service';
import type {
  ProfessorReportQueueItem,
  ResolveReportResult,
} from '../../data-access/chat-reports.models';
import { AppealCardComponent } from '../../ui/appeal-card/appeal-card.component';
import {
  AppealResolutionFormComponent,
  type AppealVerdict,
} from '../../ui/appeal-resolution-form/appeal-resolution-form.component';
import { ReportCardComponent } from '../../ui/report-card/report-card.component';
import { ReportResolutionModalComponent } from '../../ui/report-resolution-modal/report-resolution-modal.component';
import { ResolvedPersonNameComponent } from '../../ui/resolved-person-name/resolved-person-name.component';

export const TAB_APPEALS = 'appeals';
export const TAB_REPORTS = 'reports';
export const TAB_HISTORY = 'history';
export type ModerationInboxTab =
  typeof TAB_APPEALS | typeof TAB_REPORTS | typeof TAB_HISTORY | 'pending';

/** Appeal whose verdict form is open, and the verdict picked for it. */
interface OpenVerdict {
  readonly appeal: AppealQueueItem;
  readonly action: AppealVerdict;
  /** Button that asked for the form, where the focus goes back when it closes. */
  readonly trigger?: HTMLElement | null;
}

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
    GenericConfirmModal,
    GenericEmptyState,
    GenericInput,
    GenericSpinner,
    GenericTabs,
    TPipe,
    AppealCardComponent,
    AppealResolutionFormComponent,
    ReportCardComponent,
    ReportResolutionModalComponent,
    ResolvedPersonNameComponent,
  ],
  template: `
    <section
      class="appeals-inbox"
      [class.appeals-inbox-compact]="compact()"
      aria-labelledby="inbox-title"
    >
      <!-- Section Header -->
      @if (compact()) {
        <h2 id="inbox-title" class="appeals-inbox-sr-only">
          {{ 'chat.moderationQueue.title' | t }}
        </h2>
      }
      @if (!compact() || showsCourseField()) {
        <header class="appeals-inbox-header">
          @if (!compact()) {
            <div>
              <h2 id="inbox-title" class="appeals-inbox-title">
                {{ 'chat.moderationQueue.title' | t }}
              </h2>
              <p class="appeals-inbox-subtitle">
                {{ 'chat.moderationQueue.subtitle' | t }}
              </p>
            </div>
          }
          @if (showsCourseField()) {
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
      }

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
        <!-- Moderation Tabs -->
        <generic-tabs
          idPrefix="moderation-inbox"
          [tabs]="tabItems()"
          [activeId]="activeTab()"
          (tabChange)="onTabChange($event)"
        />

        <div
          class="appeals-panel"
          role="tabpanel"
          [id]="panelIdFor(activeTab())"
          [attr.aria-labelledby]="tabIdFor(activeTab())"
        >
          @if (activeTab() === 'pending' || activeTab() === 'appeals') {
            <!-- Tab 1: AI Block Appeals -->
            @if (appealsResource.isLoading()) {
              <div class="appeals-inbox-state-container">
                <generic-spinner [label]="'chat.moderationQueue.loadingAppeals' | t" />
              </div>
            } @else if (appealsResource.error()) {
              <div class="appeals-inbox-state-container">
                <generic-callout
                  tone="danger"
                  [title]="'chat.moderationQueue.errorAppealsTitle' | t"
                >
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
                      [activeAction]="openActionFor(item)"
                      (accept)="onAcceptAppeal(item)"
                      (reject)="onRejectAppeal(item)"
                    >
                      @if (openActionFor(item); as action) {
                        <app-appeal-resolution-form
                          [appeal]="item"
                          [action]="action"
                          (resolved)="onAppealResolved($event)"
                          (cancelled)="onResolutionCancelled()"
                          (dirtyChange)="draftDirty.set($event)"
                        />
                      }
                    </app-appeal-card>
                  </li>
                }
              </ul>
            }
          } @else if (activeTab() === 'reports') {
            <!-- Tab 2: User Reported Messages -->
            @if (reportsResource.isLoading()) {
              <div class="appeals-inbox-state-container">
                <generic-spinner [label]="'chat.moderationQueue.loadingReports' | t" />
              </div>
            } @else if (reportsResource.error()) {
              <div class="appeals-inbox-state-container">
                <generic-callout
                  tone="danger"
                  [title]="'chat.moderationQueue.errorReportsTitle' | t"
                >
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
                      [courseId]="activeCourseId()"
                      (resolve)="onOpenResolveReportModal($event)"
                      (accept)="onAcceptReport(item)"
                      (reject)="onRejectReport(item)"
                    />
                  </li>
                }
              </ul>
            }
          } @else {
            <!-- Tab 3: Closed Appeals History -->
            @if (historyAppeals().length === 0) {
              <div class="appeals-inbox-state-container">
                <generic-empty-state
                  [title]="'chat.moderationQueue.emptyHistoryTitle' | t"
                  [description]="'chat.moderationQueue.emptyHistoryDescription' | t"
                />
              </div>
            } @else {
              <ul class="appeals-inbox-list" role="list">
                @for (item of historyAppeals(); track item.appealId) {
                  <li class="appeals-inbox-item">
                    <article
                      class="history-row"
                      [class.history-row-pass]="item.status === 'ACCEPTED'"
                      [class.history-row-block]="item.status === 'REJECTED'"
                    >
                      <header class="history-row-header">
                        <h3 class="history-row-name">
                          @if (placeholderName(item.studentName)) {
                            <app-resolved-person-name
                              [userId]="item.studentId"
                              [fallback]="item.studentName"
                            />
                          } @else {
                            {{ item.studentName }}
                          }
                        </h3>
                        <span
                          class="history-row-status"
                          [class.history-row-status-pass]="item.status === 'ACCEPTED'"
                          [class.history-row-status-block]="item.status === 'REJECTED'"
                        >
                          {{
                            item.status === 'ACCEPTED'
                              ? ('chat.moderationQueue.historyPassed' | t)
                              : ('chat.moderationQueue.historyBlocked' | t)
                          }}
                        </span>
                      </header>
                      @if (item.resolutionComment) {
                        <p class="history-row-comment">{{ item.resolutionComment }}</p>
                      }
                    </article>
                  </li>
                }
              </ul>
            }
          }
        </div>
      }

      <!-- Unsaved-changes guard: opening another verdict would discard the written rationale. -->
      <generic-confirm-modal
        [(open)]="discardOpen"
        destructive
        [title]="'chat.appealResolution.discardTitle' | t"
        [message]="'chat.appealResolution.discardMessage' | t"
        [confirmLabel]="'chat.appealResolution.discardConfirm' | t"
        [cancelLabel]="'chat.appealResolution.discardCancel' | t"
        (confirmed)="discardAndOpen()"
        (cancelled)="keepWriting()"
      />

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
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly route = inject(ActivatedRoute);
  private readonly tabs = viewChild(GenericTabs);
  private readonly injector = inject(Injector);
  private readonly pendingStatus = signal('PENDING');
  private readonly acceptedStatus = signal('ACCEPTED');
  private readonly rejectedStatus = signal('REJECTED');

  /** Optional input when embedding component with predefined course. */
  readonly courseIdInput = input<string | null>(null);

  /** Fits the floating chat panel: shorter header. */
  readonly compact = input(false);

  /** Active tab: 'appeals', 'reports' or 'history'. */
  readonly activeTab = signal<ModerationInboxTab>(TAB_APPEALS);
  readonly tab = this.activeTab;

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

  /** Verdicts from this session, so the comment is visible before the queue reloads. */
  private readonly localClosures = signal<readonly AppealQueueItem[]>([]);

  /** Whether the history tab was opened. Its two queues are not requested before that. */
  private readonly historyOpened = signal(false);
  private readonly historyCourseId = computed(() =>
    this.historyOpened() ? this.activeCourseId() : null,
  );

  /** Declarative reactive resource fetching appeals via httpResource. */
  readonly pendingResource = this.appealsService.getAppealsResource(
    this.activeCourseId,
    this.pendingStatus,
  );
  readonly appealsResource = this.pendingResource;
  readonly acceptedResource = this.appealsService.getAppealsResource(
    this.historyCourseId,
    this.acceptedStatus,
  );
  readonly rejectedResource = this.appealsService.getAppealsResource(
    this.historyCourseId,
    this.rejectedStatus,
  );

  /** Declarative reactive resource fetching reported messages via httpResource. */
  readonly reportsResource = this.reportsService.getReportsResource(this.activeCourseId);

  /** Filtered list of pending appeals. */
  readonly pendingAppeals = computed(() =>
    this.itemsOf(this.pendingResource).filter(item => item.status === 'PENDING' || !item.status),
  );

  /** Closed appeals, newest first, with the comment written in this session if the queue omits it. */
  readonly historyAppeals = computed(() => {
    const byId = new Map<string, AppealQueueItem>();
    for (const item of [
      ...this.itemsOf(this.acceptedResource),
      ...this.itemsOf(this.rejectedResource),
    ]) {
      if (item.status === 'ACCEPTED' || item.status === 'REJECTED') {
        byId.set(item.appealId, item);
      }
    }
    for (const item of this.localClosures()) {
      const saved = byId.get(item.appealId);
      const savedComment = saved?.resolutionComment?.trim();
      let resolutionComment = item.resolutionComment;
      if (savedComment) resolutionComment = savedComment;
      byId.set(item.appealId, {
        ...(saved ?? item),
        status: item.status,
        resolutionComment,
        resolvedAt: saved?.resolvedAt ?? item.resolvedAt,
      });
    }
    return [...byId.values()].sort((left, right) =>
      (right.resolvedAt ?? right.createdAt).localeCompare(left.resolvedAt ?? left.createdAt),
    );
  });

  /** Filtered list of pending reports. */
  readonly pendingReports = computed(() => {
    if (this.reportsResource.error()) return [];
    const value = this.reportsResource.value();
    return Array.isArray(value) ? value : [];
  });

  readonly shownCount = computed(() => {
    if (this.activeTab() === TAB_REPORTS) return this.pendingReports().length;
    return this.activeTab() === TAB_APPEALS || this.activeTab() === 'pending'
      ? this.pendingAppeals().length
      : this.historyAppeals().length;
  });

  readonly activeLoading = computed(() => {
    if (this.activeTab() === TAB_REPORTS) return this.reportsResource.isLoading();
    return this.activeTab() === TAB_APPEALS || this.activeTab() === 'pending'
      ? this.appealsResource.isLoading()
      : this.acceptedResource.isLoading() || this.rejectedResource.isLoading();
  });

  readonly activeError = computed(() => {
    if (this.activeTab() === TAB_REPORTS) return this.reportsResource.error();
    return this.activeTab() === TAB_APPEALS || this.activeTab() === 'pending'
      ? this.appealsResource.error()
      : (this.acceptedResource.error() ?? this.rejectedResource.error());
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
      {
        id: TAB_HISTORY,
        label: this.i18n.t('chat.moderationQueue.tabHistory'),
      },
    ];
  });

  /** Status the server returned when the appeals queue could not be loaded. */
  readonly appealErrorDetail = computed(() => {
    const error = this.activeError();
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

  /** Verdict form open inside a card (T06). Only one is open at a time. */
  readonly openVerdict = signal<OpenVerdict | null>(null);

  /** Whether the open form already has a rationale written. */
  readonly draftDirty = signal(false);

  /** Verdict asked for while another card had a rationale written; waits for the guard. */
  readonly queuedVerdict = signal<OpenVerdict | null>(null);
  readonly discardOpen = signal(false);

  /** Button that opened the form, where the focus goes back when it closes. */
  private returnFocusTo: HTMLElement | null = null;

  /** Controls visibility of the report resolution modal (HU 5/3). */
  readonly isReportResolutionModalOpen = signal<boolean>(false);

  /** Currently selected report item to be resolved in the modal. */
  readonly selectedReport = signal<ProfessorReportQueueItem | null>(null);

  /** Currently selected verdict action for the report modal. */
  readonly selectedReportAction = signal<'ACCEPTED' | 'REJECTED' | null>(null);

  /** Updates the active tab selection. */
  onTabChange(tab: GenericTabItem | string): void {
    const id = typeof tab === 'string' ? tab : tab.id;
    const targetId = id === 'pending' ? TAB_APPEALS : id;
    if (targetId === TAB_APPEALS || targetId === TAB_REPORTS || targetId === TAB_HISTORY) {
      if (targetId === TAB_HISTORY) {
        this.historyOpened.set(true);
      }
      this.activeTab.set(targetId);
    }
  }

  /** Updates the selected course id from user input. */
  onCourseIdChange(value: string): void {
    this.selectedCourseId.set(value.trim() || null);
  }

  /** Reloads both moderation resources. */
  refreshCurrent(): void {
    if (this.activeTab() === TAB_APPEALS || this.activeTab() === 'pending') {
      this.refreshAppeals();
    } else if (this.activeTab() === TAB_REPORTS) {
      this.refreshReports();
    }
  }

  /** Reloads the pending queue and, once the history was opened, the closed history. */
  refreshAppeals(): void {
    this.pendingResource.reload();
    if (this.historyOpened()) {
      this.acceptedResource.reload();
      this.rejectedResource.reload();
    }
  }

  /** Reloads the reports queue resource. */
  refreshReports(): void {
    this.reportsResource.reload();
  }

  panelIdFor(tabId: string): string {
    return this.tabs()?.panelId(tabId) ?? `appeals-inbox-panel-${tabId}`;
  }

  tabIdFor(tabId: string): string {
    return this.tabs()?.tabId(tabId) ?? `appeals-inbox-tab-${tabId}`;
  }

  placeholderName(name: string): boolean {
    return isPlaceholderPersonName(name);
  }

  /** Verdict whose form is open inside this card, or null. */
  openActionFor(item: AppealQueueItem): AppealVerdict | null {
    const open = this.openVerdict();
    return open?.appeal.appealId === item.appealId ? open.action : null;
  }

  /** "Dejar pasar": opens the verdict form inside the card with ACCEPTED. */
  onAcceptAppeal(appeal: AppealQueueItem): void {
    this.requestVerdict({ appeal, action: 'ACCEPTED' });
  }

  /** "Bloquear": opens the verdict form inside the card with REJECTED. */
  onRejectAppeal(appeal: AppealQueueItem): void {
    this.requestVerdict({ appeal, action: 'REJECTED' });
  }

  /** Confirmed in the guard: drops the written rationale and opens the requested form. */
  discardAndOpen(): void {
    const next = this.queuedVerdict();
    this.queuedVerdict.set(null);
    if (next) this.openForm(next);
  }

  /** Cancelled in the guard: the open form and its rationale stay as they were. */
  keepWriting(): void {
    this.queuedVerdict.set(null);
  }

  /** The teacher closed the form without sending it. */
  onResolutionCancelled(): void {
    this.closeForm();
  }

  /**
   * Somebody resolved this appeal first, or an earlier click of this teacher did and its answer was
   * lost. The card on screen is stale: the form closes, the queue is read again and the teacher is told.
   */
  onAppealAlreadyResolved(): void {
    this.closeForm();
    this.refreshAppeals();
    this.toast.warning(this.i18n.t('chat.appealResolution.errorAlreadyResolved'));
  }

  /**
   * The request got no answer in time. The verdict may have been stored, so the queue is read again:
   * if it was, the card leaves by itself. The form stays open with its rationale so it can be sent again.
   */
  onAppealNoAnswer(): void {
    this.refreshAppeals();
  }

  /** Callback when appeal is successfully resolved. */
  onAppealResolved(result: AppealResolutionResult): void {
    const appeal = this.openVerdict()?.appeal;
    if (appeal) {
      const closed: AppealQueueItem = {
        ...appeal,
        status: result.status,
        resolutionComment: result.resolutionComment ?? '',
        resolvedAt: result.resolvedAt,
      };
      this.localClosures.update(list => [
        closed,
        ...list.filter(item => item.appealId !== closed.appealId),
      ]);
    }
    this.openVerdict.set(null);
    this.draftDirty.set(false);
    this.returnFocusTo = null;
    // The verdict leaves the pending queue and joins one closed queue. The session list
    // already shows it, so only those two are asked again, and the other one is left alone.
    this.pendingResource.reload();
    if (this.historyOpened()) {
      (result.status === 'ACCEPTED' ? this.acceptedResource : this.rejectedResource).reload();
    }
    this.historyOpened.set(true);
    this.activeTab.set(TAB_HISTORY);
  }

  private itemsOf(
    resource: HttpResourceRef<AppealQueueItem[] | undefined>,
  ): readonly AppealQueueItem[] {
    if (resource.error()) return [];
    const value = resource.value();
    return Array.isArray(value) ? value : [];
  }

  /**
   * Opens a verdict form. Switching the verdict of the open card keeps its rationale; opening
   * another card while a rationale is written asks first, so it is not lost by accident.
   */
  private requestVerdict(verdict: OpenVerdict): void {
    const active = document.activeElement;
    const next = { ...verdict, trigger: active instanceof HTMLElement ? active : null };
    const open = this.openVerdict();
    if (open && open.appeal.appealId !== next.appeal.appealId && this.draftDirty()) {
      this.queuedVerdict.set(next);
      this.discardOpen.set(true);
      return;
    }
    this.openForm(next);
  }

  private openForm(next: OpenVerdict): void {
    const switchingCard = this.openVerdict()?.appeal.appealId !== next.appeal.appealId;
    if (switchingCard) {
      this.draftDirty.set(false);
      this.returnFocusTo = next.trigger ?? null;
    }
    this.openVerdict.set(next);
  }

  private closeForm(): void {
    const target = this.returnFocusTo;
    this.openVerdict.set(null);
    this.draftDirty.set(false);
    this.returnFocusTo = null;
    if (target) {
      afterNextRender(() => target.focus(), { injector: this.injector });
    }
  }

  /** Action triggered when teacher resolves a report (HU 5/3). */
  onOpenResolveReportModal(report: ProfessorReportQueueItem): void {
    this.selectedReport.set(report);
    this.selectedReportAction.set('ACCEPTED');
    this.isReportResolutionModalOpen.set(true);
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
