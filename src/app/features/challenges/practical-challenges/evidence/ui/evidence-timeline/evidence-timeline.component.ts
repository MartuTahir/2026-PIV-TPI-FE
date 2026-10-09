import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { ConfidenceLabel, TimelineItem } from '../../evidence-panel.models';
import { ConfidenceLabelComponent } from '../confidence-label/confidence-label.component';
import { EvidenceEntryDetailActionComponent } from '../evidence-entry-detail-action/evidence-entry-detail-action.component';

/** One rendered row of the timeline. */
interface TimelineRow {
  readonly kind: 'item';
  readonly item: TimelineItem;
}

/**
 * The event types of the assessment catalog, offered as filters.
 *
 * Mirrors the backend catalog: the client types of `AssessmentClientEventCatalog`
 * (CON-100 to CON-110), the server session types of `SessionEventTypes` and the
 * server types the timeline summary derivation handles. A type outside the
 * catalog is accepted by the read (the filter is an exact match), but offering
 * one that no producer writes would only return an empty page.
 */
export const TIMELINE_TYPE_FILTERS: readonly string[] = [
  // Client types (AssessmentClientEventCatalog, CON-100 to CON-110).
  'CLIENT_LOGOUT',
  'HEARTBEAT',
  'ENV_REPORTED',
  'FILE_CHANGED',
  'FILE_SNAPSHOT',
  'PTY_COMMAND',
  'PTY_OUTPUT',
  'RUN_STARTED',
  'RUN_FINISHED',
  'EGRESS_BLOCKED',
  'REDACTION_APPLIED',
  'BUFFER_RESUMED',
  'CAPTURE_INTERRUPTED',
  'CAPTURE_RESUMED',
  'EDITOR_COPY',
  'EDITOR_PASTE',
  // Server session types (SessionEventTypes, CON-100).
  'SESSION_STARTED',
  'SESSION_SUPERSEDED',
  'SESSION_REVOKED',
  'SESSION_ENDED',
  'SESSION_STATE_CHANGED',
  'SESSION_CONSENT_RECORDED',
  // Server evidence types written by the git proxy and the tutor.
  'GIT_PUSH_ACCEPTED',
  'GIT_PUSH_REJECTED',
  'AI_REQUEST',
  'AI_RESPONSE',
  'ATTEMPT_FROZEN',
  'BATCH_REJECTED',
];

/** The confidence filters (CON-500). */
export const TIMELINE_CONFIDENCE_FILTERS: readonly ConfidenceLabel[] = [
  'ATTESTED',
  'CORROBORATED',
  'CLIENT_REPORTED',
];

/** Fixed row height, in pixels, for the virtual scroll viewport. */
const ROW_HEIGHT_PX = 88;

/**
 * How many rows before the end the next page is requested. It gives the request
 * time to land before the user reaches the last loaded row, so the scroll does
 * not stall, while avoiding a request on every scroll tick.
 */
const PREFETCH_THRESHOLD_ROWS = 10;

/**
 * Virtualised, keyboard-navigable timeline (DSH-003, DSH-009, DSH-010, #6578). It
 * renders only the visible window, so a 20.000-event session stays responsive,
 * loads pages as the user approaches the end without dropping or duplicating
 * items, and keeps the focus and the active filters while it appends.
 */
@Component({
  selector: 'app-evidence-timeline',
  imports: [
    ScrollingModule,
    ConfidenceLabelComponent,
    EvidenceEntryDetailActionComponent,
    GenericButton,
    GenericCallout,
    GenericSpinner,
  ],
  template: `
    <div class="timeline__filters">
      <label>
        Tipo
        <select [value]="typeFilter() ?? ''" (change)="onTypeChange($event)">
          <option value="">Todos</option>
          @for (type of typeFilters; track type) {
            <option [value]="type">{{ type }}</option>
          }
        </select>
      </label>
      <label>
        Confianza
        <select [value]="confidenceFilter() ?? ''" (change)="onConfidenceChange($event)">
          <option value="">Todas</option>
          @for (confidence of confidenceFilters; track confidence) {
            <option [value]="confidence">{{ confidence }}</option>
          }
        </select>
      </label>
      <span class="timeline__count" role="status" aria-live="polite">
        {{ loadedMessage() }}
      </span>
    </div>

    <cdk-virtual-scroll-viewport
      #viewport
      [itemSize]="rowHeight"
      class="timeline__viewport"
      (scrolledIndexChange)="onScrolledIndex($event)"
    >
      <article
        *cdkVirtualFor="let row of rows(); trackBy: trackRow"
        class="timeline__row"
        [class.timeline__row--highlighted]="isRowHighlighted(row.item.eventId)"
        [attr.aria-current]="isRowHighlighted(row.item.eventId) ? 'true' : null"
        [attr.tabindex]="0"
        [attr.aria-label]="rowLabel(row)"
      >
        <div class="timeline__meta">
          <span class="timeline__time">{{ row.item.serverTs }}</span>
          <span class="timeline__type">{{ row.item.type }}</span>
        </div>
        <p class="timeline__summary">{{ row.item.summary }}</p>
        <div class="timeline__labels">
          <app-confidence-label
            [label]="row.item.confidence"
            [explanation]="row.item.confidenceExplanation"
          />
          @if (hasClockSkew(row.item)) {
            <span class="timeline__skew">Hora del equipo: {{ row.item.clientTs }}</span>
          }
          @if (row.item.flagCodes.length > 0) {
            <span class="timeline__flag">{{ row.item.flagCodes.length }} señal(es)</span>
          }
          @if (row.item.payloadErased) {
            <span class="timeline__payload timeline__payload--erased">Contenido borrado</span>
          } @else if (row.item.payloadAvailable) {
            <span class="timeline__payload">Contenido disponible</span>
          }
          <app-evidence-entry-detail-action
            class="timeline__detail"
            [available]="row.item.payloadAvailable && !row.item.payloadErased"
            (detailRequested)="detailRequested.emit(row.item)"
          />
        </div>
      </article>
    </cdk-virtual-scroll-viewport>

    <div class="timeline__pager">
      @if (pageFailed()) {
        <generic-callout tone="red" title="No se pudo cargar más">
          Se perdió la conexión al pedir más eventos. Podés reintentar sin perder lo ya cargado.
        </generic-callout>
        <generic-button variant="ghost" size="sm" (click)="retryPage.emit()">
          Reintentar
        </generic-button>
      } @else if (loading()) {
        <generic-spinner size="sm" label="Cargando más eventos" />
      } @else if (hasMore()) {
        <generic-button variant="ghost" size="sm" (click)="loadMore.emit()">
          Cargar más eventos
        </generic-button>
      } @else if (items().length > 0) {
        <p class="timeline__end" role="status">No hay más eventos para mostrar.</p>
      }
    </div>
  `,
  styles: `
    .timeline__filters {
      display: flex;
      gap: 0.75rem;
      align-items: center;
      flex-wrap: wrap;
      margin-bottom: 0.5rem;
    }
    .timeline__count {
      color: var(--tpi-text-secondary, #4b5563);
      font-size: 0.8125rem;
    }
    .timeline__viewport {
      height: 28rem;
      border: 1px solid var(--tpi-border, #e5e7eb);
      border-radius: var(--tpi-radius-md, 0.375rem);
    }
    .timeline__row {
      height: 88px;
      box-sizing: border-box;
      padding: 0.375rem 0.75rem;
      border-bottom: 1px solid var(--tpi-border, #e5e7eb);
      background: var(--tpi-surface, #ffffff);
    }
    .timeline__row:focus-visible {
      outline: 2px solid var(--accent, #2563eb);
      outline-offset: -2px;
    }
    .timeline__row--highlighted {
      background: color-mix(in srgb, var(--tpi-primary, #2563eb) 12%, var(--tpi-surface, #ffffff));
      box-shadow: inset 3px 0 0 var(--tpi-primary, #2563eb);
    }
    .timeline__meta {
      display: flex;
      gap: 0.5rem;
      font-size: 0.75rem;
      color: var(--tpi-text-secondary, #4b5563);
    }
    .timeline__summary {
      margin: 0.125rem 0;
    }
    .timeline__labels {
      display: flex;
      gap: 0.5rem;
      align-items: center;
    }
    .timeline__detail {
      margin-left: auto;
    }
    .timeline__skew,
    .timeline__flag {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary, #4b5563);
    }
    .timeline__payload {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary, #4b5563);
    }
    .timeline__payload--erased {
      font-style: italic;
    }
    .timeline__pager {
      display: flex;
      gap: 0.5rem;
      align-items: center;
      justify-content: center;
      margin-top: 0.5rem;
      min-height: 2rem;
    }
    .timeline__end {
      margin: 0;
      color: var(--tpi-text-secondary, #4b5563);
      font-size: 0.8125rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvidenceTimelineComponent {
  /** The accumulated items of the timeline. */
  readonly items = input.required<readonly TimelineItem[]>();

  /** The active type filter. */
  readonly typeFilter = input<string | null>(null);

  /** The active confidence filter. */
  readonly confidenceFilter = input<ConfidenceLabel | null>(null);

  /** Whether a page is in flight. */
  readonly loading = input(false);

  /** Whether there are more pages to fetch. */
  readonly hasMore = input(false);

  /** Whether the last page request failed. */
  readonly pageFailed = input(false);

  /**
   * The event id to highlight and scroll to. The container sets it when a flag
   * is clicked (#6443); an effect below applies the highlight and scrolls once
   * the matching item is present in the loaded items.
   */
  readonly highlightEventId = input<string | null>(null);

  /** Emitted when a filter changes; the container resets the cursor. */
  readonly filtersChanged = output<{ type: string | null; confidence: ConfidenceLabel | null }>();

  /** Emitted when the user asks for the next page (scroll or button). */
  readonly loadMore = output<void>();

  /** Emitted when the user retries a failed page. */
  readonly retryPage = output<void>();

  /**
   * Emitted when the professor asks for the detail of a fact (#6437).
   *
   * The container currently ignores it: the payload contract belongs to the
   * author of #6437 and is not defined yet. See
   * {@link EvidenceEntryDetailActionComponent} for the wiring steps.
   */
  readonly detailRequested = output<TimelineItem>();

  /** The type families offered as filters. */
  readonly typeFilters = TIMELINE_TYPE_FILTERS;

  /** The confidence labels offered as filters. */
  readonly confidenceFilters = TIMELINE_CONFIDENCE_FILTERS;

  /** Fixed row height for the viewport. */
  readonly rowHeight = ROW_HEIGHT_PX;

  /** The rows to render, one per item. */
  readonly rows = computed<TimelineRow[]>(() => this.items().map(item => ({ kind: 'item', item })));

  /** The loaded-count message, distinct while a page is loading or when finished. */
  readonly loadedMessage = computed(() => {
    const count = this.items().length;
    if (this.loading()) {
      return `Cargando más eventos (${count} cargados)`;
    }
    return this.hasMore()
      ? `Mostrando ${count} eventos cargados`
      : `${count} eventos cargados, historia completa`;
  });

  /**
   * Tracks a row by its event id, never by index: with 20.000 items, index
   * tracking breaks the focus and the virtual scroll (DSH-010).
   * @param _index the row index, unused
   * @param row the row
   * @returns the track key
   */
  trackRow = (_index: number, row: TimelineRow): string => row.item.eventId;

  /**
   * The accessible label of a row.
   * @param row the row
   * @returns the label
   */
  rowLabel(row: TimelineRow): string {
    return `${row.item.type} ${row.item.summary}`;
  }

  /**
   * Whether the item carries a CLOCK_SKEW flag (DSH-008).
   * @param item the item
   * @returns true when the skew must be shown
   */
  hasClockSkew(item: TimelineItem): boolean {
    return item.flagCodes.includes('CLOCK_SKEW');
  }

  /**
   * Whether the given event id is the row selected by a flag (#6443). Backed by
   * the `highlightEventId` signal, so it stays reactive in the template.
   * @param eventId the event id of the row
   * @returns true when the row must be highlighted
   */
  isRowHighlighted(eventId: string): boolean {
    return eventId === this.highlightEventId();
  }

  /** The virtual scroll viewport, used to scroll to a specific event. */
  readonly viewport = viewChild<CdkVirtualScrollViewport>('viewport');

  /**
   * The index to restore after a page append. When a new page is loaded, the
   * visible position is saved here and restored after the items are appended,
   * so the user does not lose their place in the timeline.
   */
  private restoreIndex: number | null = null;

  constructor() {
    // Restore the visible position after a page append. The parent sets items
    // via the input; this effect watches for changes and scrolls back to the
    // saved position so the user does not lose their place.
    effect(() => {
      const items = this.items();
      if (this.restoreIndex !== null && items.length > 0) {
        requestAnimationFrame(() => {
          this.viewport()?.scrollToIndex(this.restoreIndex!, 'auto');
          this.restoreIndex = null;
        });
      }
    });
    // Highlight and scroll to a flag's evidence event (#6443). The items input
    // arrives one change-detection after the container writes its signal, so
    // the index is resolved against the freshly-received items and the scroll
    // is deferred one frame, mirroring the restore effect above.
    effect(() => {
      const target = this.highlightEventId();
      const items = this.items();
      if (!target || items.length === 0) {
        return;
      }
      const index = items.findIndex(item => item.eventId === target);
      if (index === -1) {
        return;
      }
      const viewport = this.viewport();
      requestAnimationFrame(() => {
        viewport?.scrollToIndex(index, 'smooth');
      });
    });
  }

  /**
   * Requests the next page when the visible window approaches the end. The
   * container ignores the call while a page is in flight or the timeline is
   * exhausted, so repeated scroll events are harmless.
   * @param index the first visible row index
   */
  onScrolledIndex(index: number): void {
    const remaining = this.items().length - index;
    if (this.hasMore() && !this.loading() && remaining <= PREFETCH_THRESHOLD_ROWS) {
      this.loadMore.emit();
    }
  }

  /**
   * Saves the current visible position so it can be restored after a page
   * append. Called by the parent before updating items.
   */
  savePosition(): void {
    const viewport = this.viewport();
    if (viewport) {
      const offset = viewport.getOffsetToRenderedContentStart() ?? 0;
      this.restoreIndex = offset > 0 ? viewport.getRenderedRange().start : null;
    }
  }

  /**
   * Applies a type filter change.
   * @param event the change event
   */
  onTypeChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.filtersChanged.emit({ type: value || null, confidence: this.confidenceFilter() });
  }

  /**
   * Applies a confidence filter change.
   * @param event the change event
   */
  onConfidenceChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as ConfidenceLabel | '';
    this.filtersChanged.emit({ type: this.typeFilter(), confidence: value || null });
  }
}
