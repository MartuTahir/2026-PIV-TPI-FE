import {
  ChangeDetectionStrategy,
  afterRenderEffect,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericPageLoading,
  GenericText,
  GenericTabs,
  type GenericTabItem,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n/t.pipe';
import {
  isErasedPayloadMarker,
  resolveEvidenceDetailState,
} from '../../evidence-event-detail.state';
import {
  ConfidenceLabel,
  ErasureAuditPayload,
  EvidenceFlag,
  TimelineItem,
} from '../../evidence-panel.models';
import { EvidencePanelService, EVIDENCE_DEFAULT_LIMIT } from '../../evidence-panel.service';
import { EvidenceStudentService } from '../../data-access/evidence-student.service';
import {
  evidenceErrorSlug,
  evidenceErrorStatus,
  resolveEvidencePanelState,
} from '../../evidence-panel.state';

import { EvidenceReviewMarksComponent } from '../evidence-review-marks/evidence-review-marks.component';
import { EvidenceSummaryHeaderComponent } from '../../ui/evidence-summary-header/evidence-summary-header.component';
import { EvidenceTimelineComponent } from '../../ui/evidence-timeline/evidence-timeline.component';
import { EvidenceTelemetryComponent } from './evidence-telemetry.component';
import { evidenceDefaultRange } from '../../data-access/evidence-default-range';
import { EVIDENCE_UUID } from '../../data-access/evidence-telemetry-query';
import { EvidenceDrilldown } from '../../data-access/evidence-drilldown';
import { EvidenceTimelineSnapshot } from '../../data-access/evidence-timeline-snapshot';
import { EvidenceTelemetryRange } from '../../data-access/evidence-telemetry.models';
import { EvidenceGroup, evidenceEventGroup } from '../../evidence-catalog';
import { I18nPort } from '../../../../../../core/i18n';
import { evidenceEventText, evidenceValueText } from '../../evidence-catalog';
import {
  evidenceReviewSignals,
  evidenceReviewSignalTone,
} from '../../data-access/evidence-review-signals';
import { EvidenceReviewSignalsComponent } from '../../ui/evidence-review-signals/evidence-review-signals.component';
import { EvidenceChallengeInfoComponent } from '../evidence-challenge-info/evidence-challenge-info.component';
import { EvidenceAttemptInfoService } from '../../data-access/evidence-attempt-info.service';
import { BackLinkComponent } from '../../../../../../shared/ui/back-link/back-link.component';

/**
 * The teacher evidence panel container (DSH-001, DSH-007). It resolves the panel
 * state from the summary read, offers a retry on transient failures, hosts the
 * summary header and the timeline, and opens the inline detail of one fact
 * (#6437) with its lazy payload read.
 */
@Component({
  selector: 'app-evidence-panel-page',
  providers: [EvidenceTimelineSnapshot, EvidenceAttemptInfoService],
  host: { '[attr.data-shell-panel]': "activeTab() === 'marks' && selectedItem() ? 'right' : null" },
  imports: [
    GenericTabs,
    EvidenceReviewSignalsComponent,
    EvidenceChallengeInfoComponent,
    BackLinkComponent,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericPageLoading,
    GenericText,
    TPipe,
    EvidenceSummaryHeaderComponent,
    EvidenceReviewMarksComponent,
    EvidenceTimelineComponent,
    EvidenceTelemetryComponent,
  ],
  template: `
    @if (!embedded() && cohortId() && studentId() && challengeId()) {
      <app-back-link
        [to]="['/courses', cohortId(), 'grades']"
        [queryParams]="{ studentId: studentId(), challengeId: challengeId() }"
        [label]="'courses.grades.breakdown.backToStudent' | t"
      />
    }
    <generic-page-loading
      [title]="'evidencePanel.loading' | t"
      [level]="2"
      [loading]="state() === 'loading'"
    />
    @switch (state()) {
      @case ('loading') {
        <!-- The page loading above covers the first load. -->
      }
      @case ('forbidden') {
        <generic-callout tone="danger" [title]="'evidencePanel.states.forbidden.title' | t">
          <generic-text [muted]="false">
            {{ 'evidencePanel.states.forbidden.description' | t }}
          </generic-text>
        </generic-callout>
      }
      @case ('disabled') {
        <generic-callout tone="warning" [title]="'evidencePanel.states.disabled.title' | t">
          <generic-text [muted]="false">
            {{ 'evidencePanel.states.disabled.description' | t }}
          </generic-text>
          <generic-button variant="ghost" size="sm" (click)="reload()">
            {{ 'evidencePanel.retry' | t }}
          </generic-button>
        </generic-callout>
      }
      @case ('not-found') {
        <generic-empty-state
          [title]="'evidencePanel.states.notFound.title' | t"
          [description]="'evidencePanel.states.notFound.description' | t"
        />
      }
      @case ('error') {
        <generic-callout tone="danger" [title]="'evidencePanel.states.error.title' | t">
          <generic-text [muted]="false">
            {{ 'evidencePanel.states.error.description' | t }}
          </generic-text>
          <generic-button variant="ghost" size="sm" (click)="reload()">
            {{ 'evidencePanel.retry' | t }}
          </generic-button>
        </generic-callout>
      }
      @case ('empty') {
        <generic-empty-state
          [title]="'evidencePanel.states.empty.title' | t"
          [description]="'evidencePanel.states.empty.description' | t"
        />
      }
      @case ('ready') {
        <div class="evidence-page">
          @if (summary(); as data) {
            <app-evidence-summary-header
              [summary]="data"
              [embedded]="embedded()"
              [studentName]="studentName()"
              [timeRange]="selectedRange()"
              (flagClicked)="onFlagClicked($event)"
            />
            <generic-tabs idPrefix="professor-review" [tabs]="tabs()" [(activeId)]="activeTab" />
            <section
              class="evidence-tab"
              role="tabpanel"
              id="professor-review-panel-summary"
              aria-labelledby="professor-review-tab-summary"
              [hidden]="activeTab() !== 'summary'"
              tabindex="0"
            >
              <header class="tab-intro tpi-sr-only">
                <h2>{{ 'evidencePanel.tabs.summary.title' | t }}</h2>
              </header>
              <div class="summary-dashboard">
                <aside
                  class="summary-review"
                  [attr.aria-label]="'evidencePanel.tabs.overview.title' | t"
                >
                  <h3>{{ 'evidencePanel.tabs.overview.title' | t }}</h3>
                  <dl class="summary-facts">
                    <div>
                      <dt>{{ 'evidencePanel.tabs.overview.sessions' | t }}</dt>
                      <dd>{{ data.sessions.length }}</dd>
                    </div>
                    <div>
                      <dt>{{ 'evidencePanel.tabs.overview.captures' | t }}</dt>
                      <dd>{{ captureCount() }}</dd>
                    </div>
                    <div>
                      <dt>{{ 'evidencePanel.tabs.overview.linked' | t }}</dt>
                      <dd>{{ signals().eventCount }}</dd>
                    </div>
                    <div>
                      <dt>{{ 'evidencePanel.tabs.overview.gaps' | t }}</dt>
                      <dd>{{ unexplainedGapCount() }}</dd>
                    </div>
                  </dl>
                  <generic-callout
                    [tone]="signalTone()"
                    [title]="'evidencePanel.tabs.signalSummary' | t: { count: signals().count }"
                  >
                    {{ 'evidencePanel.tabs.signalScope' | t }}
                  </generic-callout>
                  <div class="tab-actions">
                    <generic-button variant="primary" (click)="openTab('marks')">
                      {{ 'evidencePanel.tabs.openMarks' | t }}
                    </generic-button>
                    <generic-button variant="secondary" (click)="openTab('challenge')">
                      {{ 'evidencePanel.tabs.openChallenge' | t }}
                    </generic-button>
                  </div>
                </aside>
                <app-evidence-telemetry
                  [showReviewSignals]="false"
                  [attemptId]="data.attemptId"
                  [eventMetadata]="eventMetadata()"
                  [fromTs]="telemetryRange().from"
                  [toTs]="telemetryRange().to"
                  [selectedRange]="selectedRange()"
                  (rangeChanged)="onRangeChanged($event)"
                  (recordedTypesChanged)="onRecordedTypesChanged($event)"
                  (referenceSelected)="onTelemetryReference($event)"
                  (recordsSelected)="onChartSelection($event)"
                />
              </div>
            </section>
            <section
              class="evidence-tab"
              role="tabpanel"
              id="professor-review-panel-challenge"
              aria-labelledby="professor-review-tab-challenge"
              [hidden]="activeTab() !== 'challenge'"
              tabindex="0"
            >
              <header class="tab-intro">
                <h2>{{ 'evidencePanel.tabs.challenge.title' | t }}</h2>
                <p>{{ 'evidencePanel.tabs.challenge.description' | t }}</p>
              </header>
              @if (challengeInfoRequested()) {
                <app-evidence-challenge-info [attemptId]="data.attemptId" />
              }
            </section>
          }
          <section
            class="evidence-tab"
            role="tabpanel"
            id="professor-review-panel-marks"
            aria-labelledby="professor-review-tab-marks"
            [hidden]="activeTab() !== 'marks'"
            tabindex="0"
          >
            <header class="tab-intro">
              <h2>{{ 'evidencePanel.tabs.marks.title' | t }}</h2>
              <p>{{ 'evidencePanel.tabs.marks.description' | t }}</p>
            </header>
            <app-evidence-review-signals
              [flags]="summary()?.flags ?? []"
              [metadata]="eventMetadata()"
              (eventSelected)="onTelemetryReference($event)"
            />
            <generic-card class="evidence-page__timeline">
              <section aria-labelledby="evidence-timeline-title">
                <h2 #recordsTitle id="evidence-timeline-title" tabindex="-1">
                  {{ 'evidencePanel.timeline.title' | t }}
                </h2>
                <p class="tab-description">{{ 'evidencePanel.tabs.captureScope' | t }}</p>
                @if (chartSelection()) {
                  <div class="evidence-page__selection" role="status" aria-live="polite">
                    <p>{{ selectionLabel() }}</p>
                    <generic-button variant="ghost" size="sm" (click)="clearChartSelection()">
                      {{ 'evidencePanel.dashboard.clearFilters' | t }}
                    </generic-button>
                  </div>
                }
                <app-evidence-timeline
                  [items]="items()"
                  [gaps]="visibleGaps()"
                  [typeFilter]="typeFilter()"
                  [typeSelections]="typeSelections()"
                  [groupSelections]="groupSelections()"
                  [availableTypes]="recordedTypes()"
                  [timeRange]="chartSelection()?.eventId ? null : selectedRange()"
                  [confidenceFilter]="confidenceFilter()"
                  [loading]="loading()"
                  [hasMore]="hasMore()"
                  [pageFailed]="pageFailed()"
                  [highlightEventId]="highlightEventId()"
                  [selectedItem]="selectedItem()"
                  [detailState]="detailState()"
                  [detailPayload]="detailPayload()"
                  [detailAudit]="detailAudit()"
                  (filtersChanged)="onFiltersChanged($event)"
                  (loadMore)="loadNextPage()"
                  (retryPage)="loadNextPage(true)"
                  (detailRequested)="onDetailRequested($event)"
                  (rowSelected)="onRowSelected()"
                  (detailClosed)="onDetailClosed()"
                  (detailRetry)="onDetailRetry()"
                />
              </section>
            </generic-card>

            @if (intentoId(); as marked) {
              <generic-card class="evidence-page__marks">
                <app-evidence-review-marks
                  [eventMetadata]="eventMetadata()"
                  (eventSelected)="onTelemetryReference($event)"
                  [attemptId]="marked"
                  [selectedFact]="selectedItem()"
                  [candidates]="citationCandidates()"
                  [hasMoreCandidates]="hasMoreCitationCandidates()"
                  [candidatesLoading]="loading()"
                  (moreCandidates)="loadNextPage(true)"
                />
              </generic-card>
            }
          </section>
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
      color: var(--tpi-text);
    }
    .evidence-page {
      display: flex;
      flex-direction: column;
      gap: var(--page-gap);
      width: 100%;
    }
    .evidence-tab:not([hidden]) {
      display: grid;
      gap: var(--page-gap);
      min-width: 0;
    }
    .evidence-tab[hidden] {
      display: none;
    }
    .tab-intro h2 {
      margin: 0;
      font-family: var(--font-ui);
      font-size: var(--fs-h2);
    }
    .tab-intro p,
    .tab-description {
      margin: var(--space-2) 0 0;
      max-width: 70ch;
      color: var(--tpi-text-secondary);
    }
    .tab-actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
    }
    .summary-dashboard {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(18rem, 22rem);
      align-items: stretch;
      gap: var(--space-4);
    }
    .summary-dashboard > app-evidence-telemetry {
      grid-column: 1;
      grid-row: 1;
    }
    .summary-review {
      grid-column: 2;
      display: grid;
      gap: var(--space-4);
      min-width: 0;
      align-content: space-between;
    }
    .summary-review h3 {
      margin: 0;
      font-size: var(--fs-h3);
      font-family: var(--font-ui);
    }
    .summary-facts {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--space-4);
      margin: 0;
    }
    .summary-facts div {
      min-width: 0;
      border-bottom: 1px solid var(--tpi-border);
      padding-bottom: var(--space-3);
    }
    .summary-facts dt {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
    }
    .summary-facts dd {
      margin: var(--space-1) 0 0;
      font-size: var(--fs-h2);
      font-variant-numeric: tabular-nums;
      font-weight: 700;
    }
    .summary-review .tab-actions {
      flex-direction: column;
      align-items: stretch;
    }
    @media (max-width: 60rem) {
      .summary-dashboard {
        grid-template-columns: minmax(0, 1fr);
      }
      .summary-review,
      .summary-dashboard > app-evidence-telemetry {
        grid-column: auto;
        grid-row: auto;
      }
      .summary-review .tab-actions {
        flex-direction: row;
        align-items: center;
      }
    }
    .evidence-back {
      gap: var(--space-2);
      margin-block-end: var(--space-5);
      max-width: 100%;
      white-space: normal;
      text-align: start;
    }
    .evidence-page__timeline {
      min-width: 0;
    }
    .evidence-page__timeline h2 {
      margin: 0 0 0.5rem;
      font-size: var(--fs-h1);
      scroll-margin-block-start: 6rem;
    }
    .evidence-page__timeline h2:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 4px;
    }
    .evidence-page__selection {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding-block: 0.75rem;
      color: var(--tpi-text);
    }
    .evidence-page__selection p {
      margin: 0;
      overflow-wrap: anywhere;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvidencePanelPageComponent {
  /** The attempt id, from the route (`withComponentInputBinding`). */
  readonly intentoId = input<string | undefined>(undefined);
  /**
   * Inside the teacher review of an attempt, which already shows its own header and back link:
   * this panel then hides its page header, the summary title and the back link.
   */
  readonly embedded = input(false);
  readonly cohortId = input<string>();
  readonly studentId = input<string>();
  readonly challengeId = input<string>();
  readonly activeTab = linkedSignal<string | undefined, string>({
    source: this.intentoId,
    computation: () => 'summary',
  });
  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return ['summary', 'challenge', 'marks'].map(id => ({
      id,
      label: this.i18n.t(`evidencePanel.tabs.${id}.title`),
    }));
  });
  readonly signals = computed(() => evidenceReviewSignals(this.summary()?.flags ?? []));
  readonly captureCount = computed(() => {
    const counts = this.summary()?.confidenceCounts;
    return counts ? Object.values(counts).reduce((total, count) => total + count, 0) : 0;
  });
  readonly unexplainedGapCount = computed(
    () => this.summary()?.gaps.filter(gap => gap.status === 'UNEXPLAINED').length ?? 0,
  );
  readonly signalTone = computed(() => evidenceReviewSignalTone(this.signals().count));
  readonly challengeInfoRequested = linkedSignal({
    source: () => ({ id: this.intentoId(), tab: this.activeTab() }),
    computation: (source, previous): boolean =>
      source.tab === 'challenge' || (previous?.source.id === source.id && previous?.value === true),
  });
  private readonly pendingRecordsFocus = signal(false);
  private readonly hostElement = inject<ElementRef<HTMLElement>>(ElementRef);

  openTab(id: string): void {
    if (!['summary', 'challenge', 'marks'].includes(id)) return;
    this.activeTab.set(id);
    this.hostElement.nativeElement
      .querySelector<HTMLElement>(`#professor-review-tab-${id}`)
      ?.focus();
  }

  private readonly service = inject(EvidencePanelService);
  private readonly students = inject(EvidenceStudentService);
  private readonly snapshot = inject(EvidenceTimelineSnapshot);
  private readonly i18n = inject(I18nPort);
  private readonly recordsTitle = viewChild<ElementRef<HTMLElement>>('recordsTitle');
  readonly chartSelection = signal<EvidenceDrilldown | null>(null);
  /** Stream/origin are not in timeline metadata; never infer their predicates locally. */
  private readonly usesRemoteTimeline = computed(() => {
    const selection = this.chartSelection();
    if (!selection) return false;
    return (
      selection.type === 'TUTOR_INTERACTION' ||
      selection.stream != null ||
      selection.origin != null ||
      selection.outcome != null
    );
  });
  readonly selectionLabel = computed(() => {
    const selection = this.chartSelection();
    if (!selection) return '';
    if (selection.eventId) {
      const event = this.snapshot.items().find(item => item.eventId === selection.eventId);
      return this.i18n.t('evidencePanel.linkedEvents.selection', {
        name: event
          ? evidenceEventText(this.i18n, event.type)
          : this.i18n.t('evidencePanel.linkedEvents.title'),
      });
    }
    const parts: string[] = [];
    if (selection.type) parts.push(evidenceEventText(this.i18n, selection.type));
    if (selection.origin) parts.push(evidenceValueText(this.i18n, 'source', selection.origin));
    if (selection.outcome)
      parts.push(this.i18n.t(`evidencePanel.charts.outcomes.${selection.outcome}`));
    if (selection.sessionId) parts.push(this.i18n.t('evidencePanel.dashboard.selectedSession'));
    return this.i18n.t('evidencePanel.dashboard.appliedFilters', {
      filters: parts.length ? parts.join(' · ') : this.i18n.t('evidencePanel.dashboard.allEvents'),
    });
  });

  /** The timeline child, used to scroll to a specific event. */
  private readonly timeline = viewChild(EvidenceTimelineComponent);

  /** The accumulated timeline items. */
  readonly items = signal<readonly TimelineItem[]>([]);

  /** The active filters. */
  readonly typeFilter = signal<string | null>(null);
  readonly typeSelections = signal<readonly string[]>([]);
  readonly groupSelections = signal<readonly EvidenceGroup[]>([]);
  readonly recordedTypes = signal<readonly string[] | null>(null);
  readonly confidenceFilter = signal<ConfidenceLabel | null>(null);

  /** Whether a timeline page is in flight; drives the "Cargando más" affordance. */
  readonly loading = signal(false);

  /** Whether the timeline has more pages to fetch (the last cursor was not null). */
  readonly hasMore = signal(false);

  /** Whether the last page request failed; drives the retry affordance. */
  readonly pageFailed = signal(false);

  /** Filtering is over all hydrated metadata, never just the rendered slice. */
  private readonly visibleLimit = signal(EVIDENCE_DEFAULT_LIMIT);
  private readonly localItems = computed(() => {
    const types = this.typeSelections();
    const groups = this.groupSelections();
    const confidence = this.confidenceFilter();
    const selection = this.chartSelection();
    const range = selection?.eventId ? null : this.selectedRange();
    const from = selection?.fromTs ?? range?.fromTs;
    const to = selection?.toTs ?? range?.toTs;
    const fromTime = from ? Date.parse(from) : -Infinity;
    const toTime = to ? Date.parse(to) : Infinity;
    return this.snapshot.items().filter(item => {
      const time = Date.parse(item.serverTs);
      return (
        (!types.length || types.includes(item.type)) &&
        (!groups.length || groups.includes(evidenceEventGroup(item.type))) &&
        (!confidence || item.confidence === confidence) &&
        time >= fromTime &&
        time < toTime &&
        (!selection?.eventId || item.eventId === selection.eventId) &&
        (!selection?.sessionId || item.sessionId === selection.sessionId)
      );
    });
  });
  readonly citationCandidates = computed(() =>
    this.usesRemoteTimeline() ? this.items() : this.localItems(),
  );
  readonly eventMetadata = computed(() => this.snapshot.items());
  readonly hasMoreCitationCandidates = computed(() =>
    this.usesRemoteTimeline() ? this.hasMore() : !this.snapshot.complete(),
  );

  /** The event id to highlight and scroll to, set when a flag is clicked. */
  readonly highlightEventId = signal<string | null>(null);

  /** The item whose detail drawer is open, or null while the drawer is closed. */
  readonly selectedItem = signal<TimelineItem | null>(null);

  /**
   * The event id being searched. When set, the timeline effect checks after
   * each page append whether the event is now loaded.
   */
  private searchTargetEventId: string | null = null;

  /**
   * The cursor of the next page. `null` before the first page and after the last
   * one, so it cannot tell "not started" from "finished"; {@link exhausted} does.
   */
  private cursor: string | null = null;

  /** Whether the backend returned a null cursor: the timeline is complete. */
  private exhausted = false;

  /**
   * The panel state, resolved from the summary resource. The resource value is
   * only read when it has one: reading `value()` in an error state throws (see
   * `attempt-workspace-page.ts`), which would break the error states themselves.
   */
  readonly state = computed(() => {
    const hasValue = this.service.summaryValue !== undefined;
    return resolveEvidencePanelState({
      attemptIdPresent: Boolean(this.intentoId()),
      summaryStatus: hasValue ? 200 : this.errorStatus(),
      hasSessions: this.sessionCount() > 0,
      errorType: this.errorType(),
    });
  });

  /** The current summary value, or undefined when the resource has no value. */
  readonly summary = computed(() => this.service.summaryValue);
  private readonly studentIdentity = computed(() => {
    const summary = this.summary();
    return this.state() === 'ready' &&
      summary &&
      summary.attemptId === this.intentoId() &&
      summary.studentId &&
      summary.courseCohortId
      ? {
          attemptId: summary.attemptId,
          studentId: summary.studentId,
          cohortId: summary.courseCohortId,
        }
      : undefined;
  });
  private readonly studentResource = this.students.nameResource(this.studentIdentity);
  readonly studentName = computed(() =>
    this.studentIdentity() && this.studentResource.hasValue() ? this.studentResource.value() : null,
  );
  /** Historical windows end at closure, not at an empty current-time window. */
  readonly telemetryRange = computed(() => {
    return evidenceDefaultRange(this.summary()?.sessions ?? [], Date.now());
  });
  readonly selectedRange = linkedSignal<EvidenceTelemetryRange | null>(() => {
    this.intentoId();
    return null;
  });
  readonly visibleGaps = computed(() => {
    if (
      this.chartSelection() ||
      this.typeSelections().length ||
      (this.groupSelections().length && !this.groupSelections().includes('quality'))
    )
      return [];
    const range = this.selectedRange();
    return (this.summary()?.gaps ?? []).filter(
      gap =>
        !range ||
        (gap.fromAt &&
          gap.toAt &&
          Date.parse(gap.fromAt) < Date.parse(range.toTs) &&
          Date.parse(gap.toAt) >= Date.parse(range.fromTs)),
    );
  });

  private readonly errorStatus = computed(() => evidenceErrorStatus(this.service.summaryError));

  private readonly errorType = computed(() => evidenceErrorSlug(this.service.summaryError));

  private readonly sessionCount = computed(() => {
    const value = this.summary();
    return value ? value.sessions.length : 0;
  });

  /**
   * The detail state of the open fact, resolved from the lazy payload read. The
   * payload getter is safe on error, so the denied / not-found / disabled /
   * error states themselves are reachable instead of throwing.
   */
  readonly detailState = computed(() => {
    const payload = this.service.payloadValue;
    return resolveEvidenceDetailState({
      hasValue: payload !== undefined,
      isErasedMarker: isErasedPayloadMarker(payload),
      errorSlug: evidenceErrorSlug(this.service.payloadError),
      errorStatus: evidenceErrorStatus(this.service.payloadError),
    });
  });

  /** The payload of the open fact, or undefined while it is loading or failed. */
  readonly detailPayload = computed(() => this.service.payloadValue);

  /** The permitted erasure audit of the open fact, or null when absent or failed. */
  readonly detailAudit = computed<ErasureAuditPayload | null>(
    () => this.service.auditValue ?? null,
  );

  constructor() {
    afterRenderEffect(() => {
      if (!this.pendingRecordsFocus() || this.activeTab() !== 'marks') return;
      const title = this.recordsTitle()?.nativeElement;
      if (!title) return;
      title.focus();
      title.scrollIntoView?.({ block: 'start', behavior: 'instant' });
      this.pendingRecordsFocus.set(false);
    });
    effect(() => {
      const attemptId = this.intentoId();
      // Reset the timeline and close the detail whenever the attempt changes:
      // without this, a route change from one attempt to another would keep the
      // previous attempt's items, cursor and open detail.
      untracked(() => {
        this.chartSelection.set(null);
        this.typeFilter.set(null);
        this.typeSelections.set([]);
        this.groupSelections.set([]);
        this.recordedTypes.set(null);
        this.confidenceFilter.set(null);
        this.resetTimeline();
        this.resetDetail();
        this.snapshot.select(undefined);
        this.service.clearTimelineQuery();
      });
      this.service.select(attemptId);
    });
    // Hydrate once after the authorized summary. Filter/range changes do not
    // participate in the metadata request and cannot restart its cursor chain.
    effect(() => {
      const id = this.intentoId();
      const ready = this.state() === 'ready' && this.summary()?.attemptId === id;
      untracked(() => this.snapshot.select(ready ? id : undefined));
    });
    effect(() => {
      if (this.usesRemoteTimeline()) return;
      const items = this.localItems();
      const limit = this.visibleLimit();
      const loading = this.snapshot.loading();
      const failed = Boolean(this.snapshot.error()) || this.snapshot.cursorError();
      const complete = this.snapshot.complete();
      untracked(() => {
        this.timeline()?.savePosition();
        this.items.set(items.slice(0, limit));
        this.loading.set(loading);
        this.pageFailed.set(failed);
        this.hasMore.set(items.length > limit || !complete);
        this.revealSearchTarget(items, complete);
      });
    });
    // Watch for timeline page responses. When a page arrives, append its items
    // and update the cursor. This effect runs in the constructor's injection
    // context, so it is safe to call `effect()` here.
    effect(() => {
      if (!this.usesRemoteTimeline()) return;
      const page = this.service.timelinePageValue;
      const error = this.service.timelinePageError;
      if (error && this.loading()) {
        this.loading.set(false);
        this.pageFailed.set(true);
        return;
      }
      if (!page || !this.loading()) {
        return;
      }
      this.timeline()?.savePosition();
      this.items.update(current => [...current, ...page.items]);
      this.cursor = page.nextCursor;
      this.exhausted = this.cursor === null;
      this.hasMore.set(!this.exhausted);
      this.loading.set(false);
      // If searching for a specific event, check if it is now loaded. Once it is,
      // the child's highlight effect scrolls to it when the appended items reach
      // its input; only the page fetch continues here.
      if (this.searchTargetEventId) {
        const found = this.items().some(item => item.eventId === this.searchTargetEventId);
        if (found) {
          this.searchTargetEventId = null;
        } else if (!this.exhausted) {
          this.loadNextPage();
        } else {
          this.searchTargetEventId = null;
        }
      }
    });
  }

  /**
   * Reloads the summary and resets the timeline.
   */
  reload(): void {
    this.chartSelection.set(null);
    this.resetTimeline();
    this.resetDetail();
    this.service.clearTimelineQuery();
    this.snapshot.select(undefined);
    this.service.reload();
  }

  /**
   * Applies local filters without restarting metadata hydration or payload reads.
   * @param filters the new filters
   */
  onFiltersChanged(filters: {
    type: string | null;
    confidence: ConfidenceLabel | null;
    types?: readonly string[];
    groups?: readonly EvidenceGroup[];
  }): void {
    this.chartSelection.set(null);
    this.service.clearTimelineQuery();
    this.resetDetail();
    this.clearFlagHighlight();
    this.typeFilter.set(filters.type);
    this.typeSelections.set(filters.types ?? (filters.type ? [filters.type] : []));
    this.groupSelections.set(filters.groups ?? []);
    this.confidenceFilter.set(filters.confidence);
    this.resetTimeline();
    this.loadFirstPage();
  }

  /**
   * Loads the next page of the timeline and appends it.
   *
   * Local rows reveal another cached slice; hydration advances independently.
   * Remote chart queries retain cursor pagination. Only an explicit retry may
   * restart a failed read; scrolling or changing filters must not retry it.
   */
  loadNextPage(retry = false): void {
    const id = this.intentoId();
    if (!this.usesRemoteTimeline()) {
      if (!id) return;
      if (retry) this.snapshot.retry();
      this.visibleLimit.update(limit => limit + EVIDENCE_DEFAULT_LIMIT);
      return;
    }
    if (!id || this.loading() || this.exhausted || (this.pageFailed() && !retry)) {
      return;
    }
    this.loading.set(true);
    this.pageFailed.set(false);
    this.service.setTimelineQuery({
      ...this.selectedRange(),
      ...this.chartSelection(),
      cursor: this.cursor,
      limit: EVIDENCE_DEFAULT_LIMIT,
      type: this.typeFilter(),
      ...(this.typeSelections().length ? { types: this.typeSelections() } : {}),
      confidence: this.confidenceFilter(),
    });
  }

  /** Keep options stable across filtered pages; only a new range-wide projection can replace them. */
  onRecordedTypesChanged(types: readonly string[] | null): void {
    this.recordedTypes.set(types);
    if (!types) return;
    const groups = this.groupSelections().filter(group =>
      types.some(type => evidenceEventGroup(type) === group),
    );
    const selectedTypes = this.typeSelections().filter(type => types.includes(type));
    if (
      groups.length !== this.groupSelections().length ||
      selectedTypes.length !== this.typeSelections().length
    ) {
      this.onFiltersChanged({
        groups,
        types: selectedTypes,
        type: selectedTypes.length === 1 ? selectedTypes[0] : null,
        confidence: this.confidenceFilter(),
      });
    }
  }

  onRangeChanged(range: EvidenceTelemetryRange): void {
    this.selectedRange.set(range);
    this.chartSelection.set(null);
    this.service.clearTimelineQuery();
    this.resetDetail();
    this.resetTimeline();
    this.clearFlagHighlight();
    this.loadFirstPage();
  }

  /**
   * Resets presentation and the remote chart cursor, never the metadata cache.
   * Callers that leave a remote selection cancel its query separately.
   */
  private resetTimeline(): void {
    this.items.set([]);
    this.cursor = null;
    this.exhausted = false;
    this.loading.set(false);
    this.hasMore.set(false);
    this.pageFailed.set(false);
    this.searchTargetEventId = null;
    this.visibleLimit.set(EVIDENCE_DEFAULT_LIMIT);
  }

  /** Reveal a referenced row even when it lies beyond the current local slice. */
  private revealSearchTarget(items: readonly TimelineItem[], complete: boolean): void {
    if (!this.searchTargetEventId) return;
    const index = items.findIndex(item => item.eventId === this.searchTargetEventId);
    if (index >= 0) {
      this.visibleLimit.update(limit => Math.max(limit, index + 1));
      this.searchTargetEventId = null;
    } else if (complete) {
      this.searchTargetEventId = null;
    }
  }

  /**
   * Closes the detail drawer and discards its selection, dropping any in-flight
   * payload read when it resolves. The timeline state is not touched.
   */
  private resetDetail(): void {
    this.selectedItem.set(null);
    this.service.clearDetailEvent();
  }

  /** Loads the first page of the current query, unless it is already started. */
  private loadFirstPage(): void {
    if (!this.usesRemoteTimeline()) return;
    if (this.exhausted || this.loading() || this.items().length > 0) {
      return;
    }
    this.loadNextPage();
  }

  /**
   * Opens the detail of the requested fact (#6437): the inline panel renders and the
   * service starts the lazy payload read of exactly that event. Nothing is read
   * before this call, so opening the page or paging the timeline never
   * pre-downloads payloads.
   * @param item the timeline item whose detail was requested
   */
  onDetailRequested(item: TimelineItem): void {
    const attemptId = this.intentoId();
    if (!attemptId) {
      return;
    }
    this.selectedItem.set(item);
    if (item.recordKind === 'TUTOR_INTERACTION') {
      this.service.selectDetailEvent(attemptId, item.eventId, true);
    } else {
      this.service.selectDetailEvent(attemptId, item.eventId);
    }
  }

  /**
   * Closes the inline detail and discards its selection. The timeline keeps its
   * items, cursor, filters and highlight untouched.
   */
  onDetailClosed(): void {
    this.resetDetail();
  }

  /**
   * Retries the failed detail read only; the timeline is not re-fetched.
   */
  onDetailRetry(): void {
    this.service.reloadDetail();
  }

  /**
   * Handles a flag click: highlights and scrolls to the first evidence event of
   * the flag. If the event is already loaded, the timeline highlights it
   * immediately; otherwise a search fetches pages until the event is found or
   * the timeline is exhausted.
   * @param flag the flag that was clicked
   */
  onFlagClicked(flag: EvidenceFlag): void {
    this.activeTab.set('marks');
    this.pendingRecordsFocus.set(true);
    const targetEventId = flag.evidenceEventIds[0];
    if (!targetEventId) {
      return;
    }
    // Toggling the active flag off clears its mark, so the signal highlight is
    // never a state the user cannot leave.
    if (this.highlightEventId() === targetEventId) {
      this.clearFlagHighlight();
      return;
    }
    if (
      this.chartSelection() ||
      this.typeSelections().length ||
      this.groupSelections().length ||
      this.typeFilter() ||
      this.confidenceFilter()
    ) {
      this.chartSelection.set(null);
      this.service.clearTimelineQuery();
      this.typeFilter.set(null);
      this.typeSelections.set([]);
      this.groupSelections.set([]);
      this.confidenceFilter.set(null);
      this.resetDetail();
      this.resetTimeline();
      this.timeline()?.showExternalSelection();
    }
    this.highlightEventId.set(targetEventId);
    // The event is not loaded yet; start a search. The constructor's effect
    // watches for page responses and continues the search after each append;
    // the timeline highlights the event once it reaches its input.
    if (this.items().findIndex(item => item.eventId === targetEventId) === -1) {
      this.searchTargetEventId = targetEventId;
      this.revealSearchTarget(this.localItems(), this.snapshot.complete());
    }
  }

  /** References only select timeline context; payload remains an explicit, authorized action. */
  onTelemetryReference(eventId: string): void {
    if (!EVIDENCE_UUID.test(eventId)) return;
    // Exact references must remain reachable even outside the selected chart range.
    this.onChartSelection({ type: null, eventId });
  }

  /** A selection replaces the query before paging: never filter only the currently loaded rows. */
  onChartSelection(selection: EvidenceDrilldown): void {
    this.activeTab.set('marks');
    this.service.clearTimelineQuery();
    this.resetDetail();
    this.resetTimeline();
    this.clearFlagHighlight();
    this.chartSelection.set(selection);
    this.typeFilter.set(selection.type);
    this.typeSelections.set(selection.type ? [selection.type] : []);
    this.groupSelections.set(selection.type ? [evidenceEventGroup(selection.type)] : []);
    this.confidenceFilter.set(null);
    this.timeline()?.showExternalSelection();
    this.highlightEventId.set(selection.eventId ?? null);
    this.loadFirstPage();
    this.pendingRecordsFocus.set(true);
  }

  clearChartSelection(): void {
    this.chartSelection.set(null);
    this.service.clearTimelineQuery();
    this.typeFilter.set(null);
    this.typeSelections.set([]);
    this.groupSelections.set([]);
    this.confidenceFilter.set(null);
    this.resetDetail();
    this.resetTimeline();
    this.clearFlagHighlight();
    this.timeline()?.showExternalSelection();
    this.loadFirstPage();
    this.recordsTitle()?.nativeElement.focus();
  }

  /**
   * Handles the professor picking a row in the list: the signal highlight is a
   * transient mark, so navigating on their own clears it.
   */
  onRowSelected(): void {
    this.clearFlagHighlight();
  }

  /**
   * Drops the signal highlight. It is a transient "look here" mark, not a state:
   * it goes away as soon as the professor navigates on their own, so the last
   * flag clicked never stays marked on the chart forever.
   */
  private clearFlagHighlight(): void {
    this.highlightEventId.set(null);
    this.searchTargetEventId = null;
  }
}
