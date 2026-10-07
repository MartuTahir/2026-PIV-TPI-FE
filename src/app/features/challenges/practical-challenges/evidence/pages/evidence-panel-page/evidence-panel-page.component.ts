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

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { ConfidenceLabel, EvidenceFlag, TimelineItem } from '../../evidence-panel.models';
import { EvidencePanelService, EVIDENCE_DEFAULT_LIMIT } from '../../evidence-panel.service';
import { resolveEvidencePanelState } from '../../evidence-panel.state';
import { EvidenceSummaryHeaderComponent } from '../../ui/evidence-summary-header/evidence-summary-header.component';
import { EvidenceTimelineComponent } from '../../ui/evidence-timeline/evidence-timeline.component';

/**
 * The teacher evidence panel container (DSH-001, DSH-007). It resolves the panel
 * state from the summary read, offers a retry on transient failures, and hosts the
 * summary header and the timeline.
 */
@Component({
  selector: 'app-evidence-panel-page',
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    EvidenceSummaryHeaderComponent,
    EvidenceTimelineComponent,
  ],
  template: `
    @switch (state()) {
      @case ('loading') {
        <generic-spinner label="Cargando evidencia" />
      }
      @case ('forbidden') {
        <generic-callout tone="red" title="Sin acceso">
          No tenés acceso a la evidencia de este intento.
        </generic-callout>
      }
      @case ('disabled') {
        <generic-callout tone="gold" title="Entorno deshabilitado">
          El entorno de evaluación está deshabilitado para este intento. Es temporal: podés
          reintentar.
          <generic-button variant="ghost" size="sm" (click)="reload()">Reintentar</generic-button>
        </generic-callout>
      }
      @case ('not-found') {
        <generic-empty-state
          title="Intento no encontrado"
          description="No existe la evidencia de este intento."
        />
      }
      @case ('error') {
        <generic-callout tone="red" title="No se pudo cargar la evidencia">
          Hubo un problema al leer la evidencia.
          <generic-button variant="ghost" size="sm" (click)="reload()">Reintentar</generic-button>
        </generic-callout>
      }
      @case ('empty') {
        <generic-empty-state
          title="Sin evidencia"
          description="Este intento todavía no tiene datos de entorno para revisar."
        />
      }
      @case ('ready') {
        @if (summary(); as data) {
          <app-evidence-summary-header [summary]="data" (flagClicked)="onFlagClicked($event)" />
        }
        <app-evidence-timeline
          [items]="items()"
          [typeFilter]="typeFilter()"
          [confidenceFilter]="confidenceFilter()"
          [loading]="loading()"
          [hasMore]="hasMore()"
          [pageFailed]="pageFailed()"
          [highlightEventId]="highlightEventId()"
          (filtersChanged)="onFiltersChanged($event)"
          (loadMore)="loadNextPage()"
          (retryPage)="loadNextPage()"
        />
      }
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

  /**
   * The cursor of the next page. `null` before the first page and after the last
   * one, so it cannot tell "not started" from "finished"; {@link exhausted} does.
   */
  private cursor: string | null = null;

  /** Whether the backend returned a null cursor: the timeline is complete. */
  private exhausted = false;

  /**
   * Generation of the current query (attempt + filters). A response whose
   * generation no longer matches is discarded, so a slow page from a previous
   * filter never pollutes the new one.
   */
  private generation = 0;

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
  readonly summary = computed(() => this.service.summaryValue?.data);

  private readonly errorStatus = computed(() => {
    const error = this.service.summaryError as { status?: number } | undefined;
    return error?.status;
  });

  private readonly errorType = computed(() => {
    const error = this.service.summaryError as { type?: string } | undefined;
    return error?.type;
  });

  private readonly sessionCount = computed(() => {
    const value = this.summary();
    return value ? value.sessions.length : 0;
  });

  constructor() {
    effect(() => {
      this.service.select(this.intentoId());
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
      if (!page || !this.loading()) {
        return;
      }
      this.timeline()?.savePosition();
      this.items.update(current => [...current, ...page.data.items]);
      this.cursor = page.data.nextCursor;
      this.exhausted = this.cursor === null;
      this.hasMore.set(!this.exhausted);
      this.loading.set(false);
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
   * Resets the timeline state and starts a new query generation, so any page still
   * in flight for the previous query is discarded on arrival.
   */
  private resetTimeline(): void {
    this.generation++;
    this.items.set([]);
    this.cursor = null;
    this.exhausted = false;
    this.loading.set(false);
    this.hasMore.set(false);
    this.pageFailed.set(false);
  }

  /** Loads the first page of the current query, unless it is already started. */
  private loadFirstPage(): void {
    if (this.exhausted || this.loading() || this.items().length > 0) {
      return;
    }
    this.loadNextPage();
  }

  /**
   * Handles a flag click: scrolls the timeline to the first evidence event of
   * the flag. If the event is not yet loaded, pages are fetched until it is
   * found or the timeline is exhausted.
   * @param flag the flag that was clicked
   */
  onFlagClicked(flag: EvidenceFlag): void {
    const targetEventId = flag.evidenceEventIds[0];
    if (!targetEventId) {
      return;
    }
    this.highlightEventId.set(targetEventId);
    this.scrollToEvent(targetEventId);
  }

  /**
   * Scrolls to the event with the given id. If the event is not in the loaded
   * items, pages are fetched until it is found or the timeline is exhausted.
   * @param eventId the event id to scroll to
   */
  private scrollToEvent(eventId: string): void {
    const index = this.items().findIndex(item => item.eventId === eventId);
    if (index !== -1) {
      this.timeline()?.scrollToEvent(eventId);
      return;
    }
    // The event is not loaded yet; fetch pages until found or exhausted.
    this.fetchUntilEvent(eventId, 0);
  }

  /**
   * Fetches pages until the target event is found or the timeline is exhausted.
   * A page limit prevents infinite loops if the event does not exist.
   * @param eventId the event id to find
   * @param pagesFetched the number of pages already fetched in this search
   */
  private fetchUntilEvent(eventId: string, pagesFetched: number): void {
    const MAX_PAGES = 100;
    if (pagesFetched >= MAX_PAGES || this.exhausted || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.service.setTimelineQuery({
      cursor: this.cursor,
      limit: EVIDENCE_DEFAULT_LIMIT,
      type: this.typeFilter(),
      confidence: this.confidenceFilter(),
    });
    // The constructor's effect watches for the page response. When it arrives,
    // we check if the target event is in it. If not, we fetch the next page.
    const page = this.service.timelinePageValue;
    if (page) {
      const found = page.data.items.some(item => item.eventId === eventId);
      if (found) {
        this.timeline()?.scrollToEvent(eventId);
      } else if (!this.exhausted) {
        this.fetchUntilEvent(eventId, pagesFetched + 1);
      }
    }
  }
}
