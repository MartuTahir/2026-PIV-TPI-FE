import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { ConfidenceLabel, TimelineItem } from '../../evidence-panel.models';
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
          <app-evidence-summary-header [summary]="data" />
        }
        <app-evidence-timeline
          [items]="items()"
          [typeFilter]="typeFilter()"
          [confidenceFilter]="confidenceFilter()"
          [loading]="loading()"
          [hasMore]="hasMore()"
          [pageFailed]="pageFailed()"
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
    const resource = this.service.summary;
    return resolveEvidencePanelState({
      attemptIdPresent: Boolean(this.intentoId()),
      summaryStatus: resource.hasValue() ? 200 : this.errorStatus(),
      hasSessions: this.sessionCount() > 0,
      errorType: this.errorType(),
    });
  });

  /** The current summary value, or undefined when the resource has no value. */
  readonly summary = computed(() =>
    this.service.summary.hasValue() ? this.service.summary.value() : undefined,
  );

  private readonly errorStatus = computed(() => {
    const error = this.service.summary.error() as { status?: number } | undefined;
    return error?.status;
  });

  private readonly errorType = computed(() => {
    const error = this.service.summary.error() as { type?: string } | undefined;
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
    const generation = this.generation;
    this.loading.set(true);
    this.pageFailed.set(false);
    this.service
      .readTimelinePage(id, {
        cursor: this.cursor,
        limit: EVIDENCE_DEFAULT_LIMIT,
        type: this.typeFilter(),
        confidence: this.confidenceFilter(),
      })
      .subscribe({
        next: page => {
          if (generation !== this.generation) {
            return; // A newer query replaced this one; drop the stale page.
          }
          this.items.update(current => [...current, ...page.items]);
          // Only a null cursor ends the scroll: a short page is not the end (CON-500 read-time filter).
          this.cursor = page.nextCursor;
          this.exhausted = this.cursor === null;
          this.hasMore.set(!this.exhausted);
          this.loading.set(false);
        },
        error: () => {
          if (generation !== this.generation) {
            return;
          }
          // Keep the items already loaded and offer a retry, instead of blanking
          // the timeline or looping on the failure.
          this.loading.set(false);
          this.pageFailed.set(true);
        },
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
}
