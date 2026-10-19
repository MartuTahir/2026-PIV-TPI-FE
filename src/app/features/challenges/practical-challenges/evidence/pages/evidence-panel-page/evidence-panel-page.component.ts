import {
  ChangeDetectionStrategy,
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
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericIcon,
  GenericPageLoading,
  GenericText,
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
import {
  evidenceErrorSlug,
  evidenceErrorStatus,
  resolveEvidencePanelState,
} from '../../evidence-panel.state';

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

/**
 * The teacher evidence panel container (DSH-001, DSH-007). It resolves the panel
 * state from the summary read, offers a retry on transient failures, hosts the
 * summary header and the timeline, and opens the inline detail of one fact
 * (#6437) with its lazy payload read.
 */
@Component({
  selector: 'app-evidence-panel-page',
  providers: [EvidenceTimelineSnapshot],
  host: { '[attr.data-shell-panel]': "selectedItem() ? 'right' : null" },
  imports: [
    GenericButton,
    GenericButtonStyle,
    RouterLink,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericIcon,
    GenericPageLoading,
    GenericText,
    TPipe,
    EvidenceSummaryHeaderComponent,
    EvidenceTimelineComponent,
    EvidenceTelemetryComponent,
  ],
  template: `
    @if (cohortId() && studentId() && challengeId()) {
      <a
        genericButton
        variant="ghost"
        size="sm"
        class="evidence-back"
        [routerLink]="['/courses', cohortId(), 'grades']"
        [queryParams]="{ studentId: studentId(), challengeId: challengeId() }"
      >
        <generic-icon name="arrow-left" [size]="16" aria-hidden="true" />
        <span>{{ 'courses.grades.breakdown.backToStudent' | t }}</span>
      </a>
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
              [timeRange]="selectedRange()"
              (flagClicked)="onFlagClicked($event)"
            />
            <app-evidence-telemetry
              [attemptId]="data.attemptId"
              [fromTs]="telemetryRange().from"
              [toTs]="telemetryRange().to"
              [selectedRange]="selectedRange()"
              (rangeChanged)="onRangeChanged($event)"
              (recordedTypesChanged)="onRecordedTypesChanged($event)"
              (referenceSelected)="onTelemetryReference($event)"
              (recordsSelected)="onChartSelection($event)"
            />
          }
          <generic-card class="evidence-page__timeline">
            <section aria-labelledby="evidence-timeline-title">
              <h2 #recordsTitle id="evidence-timeline-title" tabindex="-1">
                {{ 'evidencePanel.timeline.title' | t }}
              </h2>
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
  readonly cohortId = input<string>();
  readonly studentId = input<string>();
  readonly challengeId = input<string>();

  private readonly service = inject(EvidencePanelService);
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
    const parts: string[] = [];
    if (selection.type) parts.push(evidenceEventText(this.i18n, selection.type));
    if (selection.origin) parts.push(evidenceValueText(this.i18n, 'source', selection.origin));
    if (selection.outcome)
      parts.push(this.i18n.t(`evidencePanel.charts.outcomes.${selection.outcome}`));
    if (selection.eventId) parts.push(this.i18n.t('evidencePanel.dashboard.sourceRecord'));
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
    if (
      this.typeFilter() ||
      this.typeSelections().length ||
      this.groupSelections().length ||
      this.confidenceFilter() ||
      this.chartSelection()
    ) {
      this.chartSelection.set(null);
      this.service.clearTimelineQuery();
      this.typeFilter.set(null);
      this.typeSelections.set([]);
      this.groupSelections.set([]);
      this.confidenceFilter.set(null);
      this.resetTimeline();
    }
    this.highlightEventId.set(eventId);
    this.timeline()?.showExternalSelection();
    if (!this.items().some(item => item.eventId === eventId)) {
      this.searchTargetEventId = eventId;
      this.revealSearchTarget(this.localItems(), this.snapshot.complete());
    }
  }

  /** A selection replaces the query before paging: never filter only the currently loaded rows. */
  onChartSelection(selection: EvidenceDrilldown): void {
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
    this.recordsTitle()?.nativeElement.focus();
    this.recordsTitle()?.nativeElement.scrollIntoView({ block: 'start', behavior: 'instant' });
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
