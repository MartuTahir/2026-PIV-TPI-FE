import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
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
          (filtersChanged)="onFiltersChanged($event)"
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

  private cursor: string | null = null;

  /**
   * Whether the timeline is already fully loaded. It stops the load effect from
   * re-requesting pages once the backend returned a null cursor, so a `ready`
   * attempt with no events does not loop.
   */
  private loaded = false;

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
    // Load the first page once the summary is ready, guarded by the cursor: a
    // `ready` attempt with no events must NOT re-trigger the load forever.
    effect(() => {
      if (this.state() === 'ready' && this.cursor === null && !this.loaded) {
        this.loadNextPage();
      }
    });
  }

  /**
   * Reloads the summary and resets the timeline.
   */
  reload(): void {
    this.items.set([]);
    this.cursor = null;
    this.loaded = false;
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
    this.items.set([]);
    this.cursor = null;
    this.loaded = false;
    this.loadNextPage();
  }

  /**
   * Loads the next page of the timeline and appends it. A page is only requested
   * while a cursor is available, so a finished timeline stops asking the backend.
   */
  loadNextPage(): void {
    const id = this.intentoId();
    if (!id || this.loaded) {
      return;
    }
    this.loaded = true;
    this.service
      .readTimelinePage(id, {
        cursor: this.cursor,
        limit: EVIDENCE_DEFAULT_LIMIT,
        type: this.typeFilter(),
        confidence: this.confidenceFilter(),
      })
      .subscribe(page => {
        this.items.update(current => [...current, ...page.items]);
        // Only a null cursor ends the scroll: a short page is not the end (CON-500 read-time filter).
        this.cursor = page.nextCursor;
        // A page without a next cursor means the timeline is complete; further
        // loads are only possible after a filter change or a reload resets it.
        this.loaded = this.cursor === null;
      });
  }
}
