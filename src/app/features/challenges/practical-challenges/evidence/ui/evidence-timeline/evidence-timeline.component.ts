import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { ConfidenceLabel, EvidenceGap, TimelineItem } from '../../evidence-panel.models';
import { formatEvidenceTimestamp } from '../../evidence-timestamps';
import { ConfidenceLabelComponent } from '../confidence-label/confidence-label.component';
import {
  EvidenceDetailActionState,
  EvidenceEntryDetailActionComponent,
} from '../evidence-entry-detail-action/evidence-entry-detail-action.component';
import { EvidenceGapBlockComponent } from '../evidence-gap-block/evidence-gap-block.component';

/** One rendered row of the timeline: an event, or an explicit gap block (DSH-003). */
type TimelineRow =
  | { readonly kind: 'item'; readonly item: TimelineItem }
  | { readonly kind: 'gap'; readonly gap: EvidenceGap };

/**
 * Resolves the temporal anchor of a gap, if the wire reports one. A
 * HEARTBEAT_GAP carries it in `fromAt`/`toAt`; a SEQ_GAP reports both as null,
 * so it has no anchor to interleave and is rendered after the events.
 * @param gap the gap
 * @returns the epoch millis of the anchor, or null when the gap has none
 */
const gapTimeAnchor = (gap: EvidenceGap): number | null => {
  const at = gap.toAt ?? gap.fromAt;
  if (at === null) {
    return null;
  }
  const parsed = Date.parse(at);
  return Number.isNaN(parsed) ? null : parsed;
};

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

/** Translation key suffixes for confidence filter options. */
const CONFIDENCE_TRANSLATION_KEYS: Readonly<Record<ConfidenceLabel, string>> = {
  ATTESTED: 'attested',
  CORROBORATED: 'corroborated',
  CLIENT_REPORTED: 'clientReported',
};

/** Row height at the regular layout: meta, a two-line summary and one labels line. */
const ROW_HEIGHT_PX = 96;

/** Taller rows on narrow screens, where the labels wrap to a second line. */
const NARROW_ROW_HEIGHT_PX = 176;

/** Viewport width at or below which the rows switch to the tall layout. */
const NARROW_QUERY = '(max-width: 480px)';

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
 * items, and keeps the focus and the active filters while it appends. The gaps of
 * the attempt are interleaved as explicit blocks (DSH-003).
 */
@Component({
  selector: 'app-evidence-timeline',
  imports: [
    ScrollingModule,
    ConfidenceLabelComponent,
    EvidenceEntryDetailActionComponent,
    EvidenceGapBlockComponent,
    GenericButton,
    GenericCallout,
    GenericSpinner,
    TPipe,
  ],
  template: `
    <div class="timeline__filters">
      <label>
        {{ 'evidencePanel.timeline.filters.type' | t }}
        <select [value]="typeFilter() ?? ''" (change)="onTypeChange($event)">
          <option value="">{{ 'evidencePanel.timeline.filters.allTypes' | t }}</option>
          @for (type of typeFilters; track type) {
            <option [value]="type">{{ type }}</option>
          }
        </select>
      </label>
      <label>
        {{ 'evidencePanel.timeline.filters.confidence' | t }}
        <select [value]="confidenceFilter() ?? ''" (change)="onConfidenceChange($event)">
          <option value="">{{ 'evidencePanel.timeline.filters.allConfidences' | t }}</option>
          @for (confidence of confidenceFilters; track confidence) {
            <option [value]="confidence">{{ confidenceText(confidence) }}</option>
          }
        </select>
      </label>
      <span class="timeline__count" role="status" aria-live="polite">
        {{ loadedMessage() }}
      </span>
    </div>

    <cdk-virtual-scroll-viewport
      #viewport
      [itemSize]="rowHeight()"
      [style.--timeline-row-height]="rowHeight() + 'px'"
      class="timeline__viewport"
      (scrolledIndexChange)="onScrolledIndex($event)"
    >
      <article
        *cdkVirtualFor="let row of rows(); trackBy: trackRow"
        class="timeline__row"
        [class.timeline__row--gap]="row.kind === 'gap'"
        [class.timeline__row--highlighted]="
          row.kind === 'item' && isRowHighlighted(row.item.eventId)
        "
        [attr.aria-current]="
          row.kind === 'item' && isRowHighlighted(row.item.eventId) ? 'true' : null
        "
        [attr.tabindex]="0"
        [attr.aria-label]="rowLabel(row)"
      >
        @if (row.kind === 'gap') {
          <div class="timeline__block">
            <app-evidence-gap-block [gap]="row.gap" />
          </div>
        } @else {
          <div class="timeline__meta">
            <span class="timeline__time">{{ timestamp(row.item.serverTs) }}</span>
            <span class="timeline__type">{{ row.item.type }}</span>
          </div>
          <p class="timeline__summary">{{ row.item.summary }}</p>
          <div class="timeline__labels">
            <app-confidence-label
              [compact]="true"
              [label]="row.item.confidence"
              [explanation]="row.item.confidenceExplanation"
            />
            @if (hasClockSkew(row.item)) {
              <span class="timeline__skew">{{ clockSkewLabel(row.item.clientTs) }}</span>
            }
            @if (row.item.flagCodes.length > 0) {
              <span class="timeline__flag">{{ flagCountLabel(row.item.flagCodes.length) }}</span>
            }
            @if (row.item.payloadErased) {
              <span class="timeline__payload timeline__payload--erased">
                {{ 'evidencePanel.timeline.payloadErased' | t }}
              </span>
            } @else if (row.item.payloadAvailable) {
              <span class="timeline__payload">
                {{ 'evidencePanel.timeline.payloadAvailable' | t }}
              </span>
            }
            <app-evidence-entry-detail-action
              class="timeline__detail"
              [state]="detailActionState(row.item)"
              (detailRequested)="detailRequested.emit(row.item)"
            />
          </div>
        }
      </article>
    </cdk-virtual-scroll-viewport>

    <div class="timeline__pager">
      @if (pageFailed()) {
        <generic-callout tone="red" [title]="'evidencePanel.timeline.paging.failedTitle' | t">
          {{ 'evidencePanel.timeline.paging.failedDescription' | t }}
        </generic-callout>
        <generic-button variant="ghost" size="sm" (click)="retryPage.emit()">
          {{ 'evidencePanel.retry' | t }}
        </generic-button>
      } @else if (loading()) {
        <generic-spinner size="sm" [label]="'evidencePanel.timeline.paging.loading' | t" />
      } @else if (hasMore()) {
        <generic-button variant="ghost" size="sm" (click)="loadMore.emit()">
          {{ 'evidencePanel.timeline.paging.loadMore' | t }}
        </generic-button>
      } @else if (items().length > 0) {
        <p class="timeline__end" role="status">{{ 'evidencePanel.timeline.paging.end' | t }}</p>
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
      height: 60vh;
      min-height: 20rem;
      max-height: 44rem;
      border: 1px solid var(--tpi-border, #e5e7eb);
      border-radius: var(--tpi-radius-md, 0.375rem);
      /* The timeline scrolls itself: reaching its end must never drag the page along. */
      overscroll-behavior: contain;
    }
    .timeline__row {
      height: var(--timeline-row-height, 96px);
      box-sizing: border-box;
      padding: 0.375rem 0.75rem;
      border-bottom: 1px solid var(--tpi-border, #e5e7eb);
      background: var(--tpi-surface, #ffffff);
      /* A guard: miscalculated content clips inside its row, it never bleeds
         over the next one. */
      overflow: hidden;
    }
    .timeline__row:focus-visible {
      outline: 2px solid var(--accent, #2563eb);
      outline-offset: -2px;
    }
    .timeline__row--highlighted {
      background: color-mix(in srgb, var(--tpi-primary, #2563eb) 12%, var(--tpi-surface, #ffffff));
      box-shadow: inset 3px 0 0 var(--tpi-primary, #2563eb);
    }
    .timeline__row--gap {
      display: flex;
      align-items: center;
      border-bottom-style: dashed;
      background: color-mix(in srgb, var(--tpi-surface, #ffffff) 55%, transparent);
    }
    .timeline__block {
      width: 100%;
    }
    .timeline__meta {
      display: flex;
      gap: 0.5rem;
      font-size: 0.75rem;
      color: var(--tpi-text-secondary, #4b5563);
    }
    .timeline__summary {
      margin: 0.125rem 0;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      /* A file path or command can be one unbreakable token: let it break, or it
         would stretch the virtual scroll wrapper's shrink-to-fit width. */
      overflow-wrap: anywhere;
    }
    .timeline__labels {
      display: flex;
      gap: 0.5rem;
      align-items: center;
      min-width: 0;
      flex-wrap: wrap;
      row-gap: 0.25rem;
    }
    .timeline__detail {
      margin-left: auto;
    }
    .timeline__skew,
    .timeline__flag,
    .timeline__payload {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary, #4b5563);
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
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
  private readonly i18n = inject(I18nPort);

  /** The accumulated items of the timeline. */
  readonly items = input.required<readonly TimelineItem[]>();

  /** The gaps of the attempt, interleaved between the events (DSH-003). */
  readonly gaps = input<readonly EvidenceGap[]>([]);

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
   * Emitted when the professor asks for the detail of a fact (#6437). The
   * container opens the detail drawer and reads the payload on demand; the item
   * carries everything the drawer needs to identify the fact.
   */
  readonly detailRequested = output<TimelineItem>();

  /** The type families offered as filters. */
  readonly typeFilters = TIMELINE_TYPE_FILTERS;

  /** The confidence labels offered as filters. */
  readonly confidenceFilters = TIMELINE_CONFIDENCE_FILTERS;

  private readonly destroyRef = inject(DestroyRef);

  /** Whether the viewport is narrow enough for the wrapping, taller rows. */
  private readonly narrow = signal(false);

  /** Height of one row; the virtual scroll item size and the CSS share it. */
  readonly rowHeight = computed(() => (this.narrow() ? NARROW_ROW_HEIGHT_PX : ROW_HEIGHT_PX));

  /**
   * The rows to render: one per event, with the time-anchored gaps interleaved
   * where their window falls. A HEARTBEAT_GAP reports `fromAt`/`toAt`, so it is
   * anchored between the events around the silence. A SEQ_GAP reports both as
   * null on the current wire, so no event can anchor it: its block is appended
   * after the events instead (DSH-003 requires the block; the read does not
   * expose the per-item sequence number that would interleave it).
   */
  readonly rows = computed<TimelineRow[]>(() => {
    const items = this.items();
    const anchored = this.gaps()
      .flatMap(gap => {
        const anchor = gapTimeAnchor(gap);
        return anchor === null ? [] : [{ anchor, row: { kind: 'gap', gap } as const }];
      })
      .sort((a, b) => a.anchor - b.anchor);
    const rows: TimelineRow[] = [];
    let cursor = 0;
    for (const item of items) {
      const itemAt = Date.parse(item.serverTs);
      while (cursor < anchored.length && anchored[cursor].anchor <= itemAt) {
        rows.push(anchored[cursor].row);
        cursor += 1;
      }
      rows.push({ kind: 'item', item });
    }
    for (; cursor < anchored.length; cursor += 1) {
      rows.push(anchored[cursor].row);
    }
    for (const gap of this.gaps()) {
      if (gapTimeAnchor(gap) === null) {
        rows.push({ kind: 'gap', gap });
      }
    }
    return rows;
  });

  /** The loaded-count message, distinct while a page is loading or when finished. */
  readonly loadedMessage = computed(() => {
    this.i18n.lang();
    const count = this.items().length;
    const quantity = count === 1 ? 'One' : 'Many';
    if (this.loading()) {
      return this.i18n.t(`evidencePanel.timeline.loaded.loading${quantity}`, { count });
    }
    return this.hasMore()
      ? this.i18n.t(`evidencePanel.timeline.loaded.more${quantity}`, { count })
      : this.i18n.t(`evidencePanel.timeline.loaded.complete${quantity}`, { count });
  });

  /**
   * Tracks a row by its own key, never by index: with 20.000 items, index
   * tracking breaks the focus and the virtual scroll (DSH-010). Events are keyed
   * by their event id; a gap is keyed by its kind, range, window and status so
   * two silences of the same session never collide.
   * @param _index the row index, unused
   * @param row the row
   * @returns the track key
   */
  trackRow = (_index: number, row: TimelineRow): string =>
    row.kind === 'item'
      ? row.item.eventId
      : `gap-${row.gap.kind}-${row.gap.from}-${row.gap.to}-${row.gap.fromAt ?? ''}-${row.gap.toAt ?? ''}-${row.gap.status}`;

  /**
   * The accessible label of a row.
   * @param row the row
   * @returns the label
   */
  rowLabel(row: TimelineRow): string {
    if (row.kind === 'gap') {
      const gap = row.gap;
      this.i18n.lang();
      return gap.kind === 'HEARTBEAT_GAP'
        ? this.i18n.t('evidencePanel.gaps.row.silence', {
            from: this.timestamp(gap.fromAt),
            to: this.timestamp(gap.toAt),
            status: gap.status,
          })
        : this.i18n.t('evidencePanel.gaps.row.sequence', {
            from: gap.from,
            to: gap.to,
            status: gap.status,
          });
    }
    return `${row.item.type} ${row.item.summary}`;
  }

  /**
   * One backend instant, formatted for display with the active language locale.
   * @param value ISO-8601 instant, or null/blank when the wire carried none
   * @returns the formatted instant, or `?`
   */
  timestamp(value: string | null | undefined): string {
    return formatEvidenceTimestamp(value, this.i18n.locale());
  }

  /** Localized confidence label shown in the filter option. */
  confidenceText(label: ConfidenceLabel): string {
    return this.i18n.t(`evidencePanel.confidence.labels.${CONFIDENCE_TRANSLATION_KEYS[label]}`);
  }

  /** Localized clock-skew annotation, with the client instant in local time. */
  clockSkewLabel(timestamp: string | null): string {
    return this.i18n.t('evidencePanel.timeline.clockSkew', {
      timestamp: this.timestamp(timestamp),
    });
  }

  /** Localized count of flags attached to an event. */
  flagCountLabel(count: number): string {
    const key = count === 1 ? 'flagCountOne' : 'flagCountMany';
    return this.i18n.t(`evidencePanel.timeline.${key}`, { count });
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
   * The detail affordance state of an item. An erased event stays openable so
   * the professor can read its erasure notice; an event without payload data is
   * disabled; everything else is available.
   * @param item the item
   * @returns the state for the detail action
   */
  detailActionState(item: TimelineItem): EvidenceDetailActionState {
    if (item.payloadErased) {
      return 'erased';
    }
    return item.payloadAvailable ? 'available' : 'unavailable';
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
    // Rows grow on narrow screens, where the labels wrap to a second line: the
    // virtual scroll item size and the row's CSS height must agree, so both
    // read `rowHeight`.
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const narrow = window.matchMedia(NARROW_QUERY);
      this.narrow.set(narrow.matches);
      const onChange = (event: MediaQueryListEvent): void => this.narrow.set(event.matches);
      narrow.addEventListener('change', onChange);
      this.destroyRef.onDestroy(() => narrow.removeEventListener('change', onChange));
    }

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
