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
import { EvidencePanelInput, resolveEvidencePanelState } from '../../evidence-panel.state';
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
   * The panel state, resolved from the summary resource and the accumulated items.
   */
  readonly state = computed(() => {
    const resource = this.service.summary;
    const error = resource.error() as { status?: number; type?: string } | undefined;
    return resolveEvidencePanelState(this.panelInput(resource.hasValue(), resource.value(), error));
  });

  /** The current summary value, or undefined. */
  readonly summary = computed(() =>
    this.service.summary.hasValue() ? this.service.summary.value() : undefined,
  );

  constructor() {
    effect(() => {
      const id = this.intentoId();
      this.service.select(id);
    });
    // Load the first page whenever the summary becomes ready for this attempt.
    effect(() => {
      if (this.state() === 'ready' && this.items().length === 0) {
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
    this.loadNextPage();
  }

  /**
   * Loads the next page of the timeline and appends it.
   */
  loadNextPage(): void {
    const id = this.intentoId();
    if (!id) {
      return;
    }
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
      });
  }

  private panelInput(
    hasValue: boolean,
    data: { sessions?: readonly unknown[] } | undefined,
    error: { status?: number; type?: string } | undefined,
  ): EvidencePanelInput {
    return {
      attemptIdPresent: Boolean(this.intentoId()),
      summaryStatus: hasValue ? 200 : error?.status,
      summaryPresent: hasValue && Boolean(data),
      hasSessions: (data?.sessions?.length ?? 0) > 0,
      hasEvents: this.items().length > 0,
      errorType: error?.type,
    };
  }
}
