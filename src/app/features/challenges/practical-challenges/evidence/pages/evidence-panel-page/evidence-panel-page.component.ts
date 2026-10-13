import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericSpinner,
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

/**
 * The teacher evidence panel container (DSH-001, DSH-007). It resolves the panel
 * state from the summary read, offers a retry on transient failures, hosts the
 * summary header and the timeline, and opens the inline detail of one fact
 * (#6437) with its lazy payload read.
 */
@Component({
  selector: 'app-evidence-panel-page',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericSpinner,
    TPipe,
    EvidenceSummaryHeaderComponent,
    EvidenceTimelineComponent,
  ],
  template: `
    @switch (state()) {
      @case ('loading') {
        <generic-spinner [label]="'evidencePanel.loading' | t" />
      }
      @case ('forbidden') {
        <generic-callout tone="red" [title]="'evidencePanel.states.forbidden.title' | t">
          {{ 'evidencePanel.states.forbidden.description' | t }}
        </generic-callout>
      }
      @case ('disabled') {
        <generic-callout tone="gold" [title]="'evidencePanel.states.disabled.title' | t">
          {{ 'evidencePanel.states.disabled.description' | t }}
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
        <generic-callout tone="red" [title]="'evidencePanel.states.error.title' | t">
          {{ 'evidencePanel.states.error.description' | t }}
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
              [confidenceFilter]="confidenceFilter()"
              (flagClicked)="onFlagClicked($event)"
              (confidenceFilterChanged)="
                onFiltersChanged({ type: typeFilter(), confidence: $event })
              "
            />
          }
          <generic-card class="evidence-page__timeline">
            <section aria-labelledby="evidence-timeline-title">
              <h2 id="evidence-timeline-title">{{ 'evidencePanel.timeline.title' | t }}</h2>
              <app-evidence-timeline
                [items]="items()"
                [gaps]="summary()?.gaps ?? []"
                [typeFilter]="typeFilter()"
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
                (retryPage)="loadNextPage()"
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
    .evidence-page {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
      width: min(100%, 78rem);
      margin-inline: auto;
    }
    .evidence-page__timeline {
      min-width: 0;
    }
    .evidence-page__timeline h2 {
      margin: 0 0 1rem;
      font-size: 1.125rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvidencePanelPageComponent {
  /** The attempt id, from the route (`withComponentInputBinding`). */
  readonly intentoId = input<string | undefined>(undefined);

  private readonly service = inject(EvidencePanelService);

  /** The timeline child, used to scroll to a specific event. */
  private readonly timeline = viewChild(EvidenceTimelineComponent);

  /** The accumulated timeline items. */
  readonly items = signal<readonly TimelineItem[]>([]);

  /** The active filters. */
  readonly typeFilter = signal<string | null>(null);
  readonly confidenceFilter = signal<ConfidenceLabel | null>(null);

  /** Whether a timeline page is in flight; drives the "Cargando más" affordance. */
  readonly loading = signal(false);

  /** Whether the timeline has more pages to fetch (the last cursor was not null). */
  readonly hasMore = signal(false);

  /** Whether the last page request failed; drives the retry affordance. */
  readonly pageFailed = signal(false);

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
        this.resetTimeline();
        this.resetDetail();
      });
      this.service.select(attemptId);
    });
    // Load the first page once the summary is ready. `untracked` keeps the load
    // out of the effect's dependency set, so the signals it writes (loading,
    // cursor, items) never re-trigger it; a `ready` attempt with no events thus
    // loads exactly one page and stops.
    effect(() => {
      if (this.state() === 'ready') {
        untracked(() => this.loadFirstPage());
      }
    });
    // Watch for timeline page responses. When a page arrives, append its items
    // and update the cursor. This effect runs in the constructor's injection
    // context, so it is safe to call `effect()` here.
    effect(() => {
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
    this.resetTimeline();
    this.service.reload();
  }

  /**
   * Applies a filter change: it resets the cursor and the accumulated pages, so a
   * new filter never mixes with a stale cursor.
   * @param filters the new filters
   */
  onFiltersChanged(filters: { type: string | null; confidence: ConfidenceLabel | null }): void {
    this.typeFilter.set(filters.type);
    this.confidenceFilter.set(filters.confidence);
    this.resetTimeline();
    this.loadFirstPage();
  }

  /**
   * Loads the next page of the timeline and appends it.
   *
   * Safe to call from the scroll handler, the "Cargar más" button and the retry
   * action: it ignores the call while a page is in flight, once the timeline is
   * exhausted, and after a failed page (until the caller retries).
   */
  loadNextPage(): void {
    const id = this.intentoId();
    if (!id || this.loading() || this.exhausted) {
      return;
    }
    this.loading.set(true);
    this.pageFailed.set(false);
    this.service.setTimelineQuery({
      cursor: this.cursor,
      limit: EVIDENCE_DEFAULT_LIMIT,
      type: this.typeFilter(),
      confidence: this.confidenceFilter(),
    });
  }

  /**
   * Resets the timeline state and starts a new query. A stale page from the
   * previous query cannot pollute the new one: `httpResource` clears the value
   * stream whenever the request (cursor or filters) changes, so the append
   * effect below only ever sees the page of the current request.
   */
  private resetTimeline(): void {
    this.items.set([]);
    this.cursor = null;
    this.exhausted = false;
    this.loading.set(false);
    this.hasMore.set(false);
    this.pageFailed.set(false);
    this.searchTargetEventId = null;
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
    if (this.exhausted || this.loading() || this.items().length > 0) {
      return;
    }
    this.loadNextPage();
  }

  /**
   * Opens the detail of the requested fact (#6437): the drawer renders and the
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
    this.service.selectDetailEvent(attemptId, item.eventId);
  }

  /**
   * Closes the detail drawer and discards its selection. The timeline keeps its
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
    this.highlightEventId.set(targetEventId);
    // The event is not loaded yet; start a search. The constructor's effect
    // watches for page responses and continues the search after each append;
    // the timeline highlights the event once it reaches its input.
    if (this.items().findIndex(item => item.eventId === targetEventId) === -1) {
      this.searchTargetEventId = targetEventId;
      this.loadNextPage();
    }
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
