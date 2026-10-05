import { ScrollingModule } from '@angular/cdk/scrolling';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { ConfidenceLabel, TimelineItem } from '../../evidence-panel.models';
import { ConfidenceLabelComponent } from '../confidence-label/confidence-label.component';

/** One rendered row of the timeline. */
interface TimelineRow {
  readonly kind: 'item';
  readonly item: TimelineItem;
}

/** The event type families of CON-100 to CON-111, offered as filters. */
export const TIMELINE_TYPE_FILTERS: readonly string[] = [
  'FILE_CHANGED',
  'FILE_SNAPSHOT',
  'PTY_COMMAND',
  'PTY_OUTPUT',
  'RUN_STARTED',
  'RUN_FINISHED',
  'GIT_PUSH_ACCEPTED',
  'GIT_PUSH_REJECTED',
  'SESSION_STARTED',
  'SESSION_ENDED',
  'HEARTBEAT',
  'AI_RESPONSE',
];

/** The confidence filters (CON-500). */
export const TIMELINE_CONFIDENCE_FILTERS: readonly ConfidenceLabel[] = [
  'ATTESTED',
  'CORROBORATED',
  'CLIENT_REPORTED',
];

/** Fixed row height, in pixels, for the virtual scroll viewport. */
const ROW_HEIGHT_PX = 72;

/**
 * Virtualised, keyboard-navigable timeline (DSH-003, DSH-009, DSH-010). It renders
 * only the visible window, so a 20.000-event session stays responsive, and it
 * filters by type and confidence without downloading the whole history.
 */
@Component({
  selector: 'app-evidence-timeline',
  imports: [ScrollingModule, ConfidenceLabelComponent],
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
        Mostrando {{ items().length }} eventos cargados
      </span>
    </div>

    <cdk-virtual-scroll-viewport [itemSize]="rowHeight" class="timeline__viewport">
      <article
        *cdkVirtualFor="let row of rows(); trackBy: trackRow"
        class="timeline__row"
        [attr.tabindex]="0"
        [attr.aria-label]="rowLabel(row)"
      >
        <div class="timeline__meta">
          <span class="timeline__time">{{ row.item.serverTs }}</span>
          <span class="timeline__type">{{ row.item.type }}</span>
        </div>
        <p class="timeline__summary">{{ row.item.summary }}</p>
        <div class="timeline__labels">
          <app-confidence-label [label]="row.item.confidence" />
          @if (hasClockSkew(row.item)) {
            <span class="timeline__skew">Hora del equipo: {{ row.item.clientTs }}</span>
          }
          @if (row.item.flagCodes.length > 0) {
            <span class="timeline__flag">{{ row.item.flagCodes.length }} señal(es)</span>
          }
        </div>
      </article>
    </cdk-virtual-scroll-viewport>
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
      height: 72px;
      box-sizing: border-box;
      padding: 0.375rem 0.75rem;
      border-bottom: 1px solid var(--tpi-border, #e5e7eb);
      background: var(--tpi-surface, #ffffff);
    }
    .timeline__row:focus-visible {
      outline: 2px solid var(--accent, #2563eb);
      outline-offset: -2px;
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
    .timeline__skew,
    .timeline__flag {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary, #4b5563);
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

  /** Emitted when a filter changes; the container resets the cursor. */
  readonly filtersChanged = output<{ type: string | null; confidence: ConfidenceLabel | null }>();

  /** The type families offered as filters. */
  readonly typeFilters = TIMELINE_TYPE_FILTERS;

  /** The confidence labels offered as filters. */
  readonly confidenceFilters = TIMELINE_CONFIDENCE_FILTERS;

  /** Fixed row height for the viewport. */
  readonly rowHeight = ROW_HEIGHT_PX;

  /** The rows to render, one per item. */
  readonly rows = computed<TimelineRow[]>(() => this.items().map(item => ({ kind: 'item', item })));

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
