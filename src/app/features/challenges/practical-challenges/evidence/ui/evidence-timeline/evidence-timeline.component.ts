import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericSelect,
  GenericSpinner,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { EvidenceDetailState } from '../../evidence-event-detail.state';
import {
  ConfidenceLabel,
  ErasureAuditPayload,
  EvidenceGap,
  TimelineItem,
} from '../../evidence-panel.models';
import { formatEvidenceTick, formatEvidenceTimestamp } from '../../evidence-timestamps';
import { ConfidenceLabelComponent } from '../confidence-label/confidence-label.component';
import { EvidenceEventDetailComponent } from '../evidence-event-detail/evidence-event-detail.component';
import {
  EvidenceDetailActionState,
  EvidenceEntryDetailActionComponent,
} from '../evidence-entry-detail-action/evidence-entry-detail-action.component';
import { EvidenceGapBlockComponent } from '../evidence-gap-block/evidence-gap-block.component';

/** One rendered row of the timeline: an event, or an explicit gap block (DSH-003). */
type TimelineRow =
  | { readonly kind: 'item'; readonly item: TimelineItem }
  | { readonly kind: 'gap'; readonly gap: EvidenceGap };

/** Number of time ticks painted across the chart, from its start to its end. */
const MAX_CHART_TICKS = 6;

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

/** Taller rows on narrow lists, where the labels wrap to a second line. */
const NARROW_ROW_HEIGHT_PX = 176;

/**
 * List-column width, in px, at or below which the rows switch to the tall
 * layout. It is measured on the list column, not the viewport: opening the
 * detail narrows the list inside a wide viewport.
 */
const NARROW_CONTAINER_PX = 544;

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
    EvidenceEventDetailComponent,
    EvidenceGapBlockComponent,
    GenericButton,
    GenericCallout,
    GenericSelect,
    GenericSpinner,
    TPipe,
  ],
  template: `
    <section
      class="timeline__overview"
      [attr.aria-label]="'evidencePanel.timeline.overviewLabel' | t"
    >
      <div class="timeline__overview-head">
        <h3 class="timeline__section-title">{{ 'evidencePanel.timeline.overviewTitle' | t }}</h3>
        <div class="timeline__legend">
          <span>
            <i class="timeline__legend-mark timeline__legend-mark--server"></i>
            {{ confidenceName('ATTESTED') }}
          </span>
          <span>
            <i class="timeline__legend-mark timeline__legend-mark--match"></i>
            {{ confidenceName('CORROBORATED') }}
          </span>
          <span>
            <i class="timeline__legend-mark"></i>
            {{ confidenceName('CLIENT_REPORTED') }}
          </span>
          <span>
            <i class="timeline__legend-swatch timeline__legend-swatch--break"></i>
            {{ 'evidencePanel.timeline.gapBreak' | t }}
          </span>
          <span>
            <i class="timeline__legend-swatch timeline__legend-swatch--unexplained"></i>
            {{ 'evidencePanel.timeline.gapUnexplained' | t }}
          </span>
        </div>
      </div>
      @if (eventDots().length > 0) {
        <div class="timeline__chart-scroll">
          <div class="timeline__chart" [style.width.px]="timelineTrackWidth()">
            @for (tick of timelineTicks(); track tick.key) {
              <span
                class="timeline__tick"
                [class.timeline__tick--start]="tick.edge === 'start'"
                [class.timeline__tick--end]="tick.edge === 'end'"
                [style.left.%]="tick.position"
                aria-hidden="true"
              >
                <b>{{ tick.label }}</b>
              </span>
            }
            @for (band of sessionBands(); track band.key) {
              <span
                class="timeline__band"
                [style.left.%]="band.position"
                [style.width.%]="band.width"
                [title]="band.label"
              >
                {{ band.label }}
              </span>
            }
            @for (band of gapBands(); track band.key) {
              <button
                type="button"
                class="timeline__gap-band"
                [class.timeline__gap-band--unexplained]="band.unexplained"
                [style.left.%]="band.position"
                [style.width.%]="band.width"
                [attr.aria-label]="band.ariaLabel"
                [title]="band.ariaLabel"
                (click)="scrollToRow(band.rowIndex)"
              >
                @if (band.unexplained) {
                  <span class="timeline__gap-band-label">{{ band.label }}</span>
                  <span class="timeline__gap-band-label timeline__gap-band-label--short">
                    {{ band.shortLabel }}
                  </span>
                } @else {
                  <span class="timeline__gap-band-label">{{ band.label }}</span>
                }
              </button>
            }
            <div class="timeline__axis" aria-hidden="true"></div>
            @for (dot of eventDots(); track dot.key) {
              <button
                type="button"
                class="timeline__dot"
                [class.timeline__dot--selected]="dot.selected"
                [class.timeline__dot--highlighted]="dot.highlighted"
                [style.left.%]="dot.position"
                [attr.aria-label]="dot.ariaLabel"
                [attr.aria-current]="dot.selected ? 'true' : null"
                [title]="dot.ariaLabel"
                (click)="scrollToRow(dot.rowIndex)"
              >
                <i
                  class="timeline__dot-mark"
                  [class.timeline__dot-mark--attested]="dot.confidence === 'ATTESTED'"
                  [class.timeline__dot-mark--corroborated]="dot.confidence === 'CORROBORATED'"
                  aria-hidden="true"
                ></i>
                <i class="timeline__dot-seq" aria-hidden="true">{{ dot.label }}</i>
              </button>
            }
          </div>
        </div>
      } @else {
        <p class="timeline__empty">{{ 'evidencePanel.timeline.overviewEmpty' | t }}</p>
      }
    </section>

    <div class="timeline__list-header">
      <h3 class="timeline__section-title">{{ 'evidencePanel.timeline.eventsTitle' | t }}</h3>
      <span class="timeline__count" role="status" aria-live="polite">
        {{ loadedMessage() }}
      </span>
    </div>

    <div class="timeline__filters">
      <generic-select
        [label]="'evidencePanel.timeline.filters.type' | t"
        [options]="typeOptions()"
        [value]="typeFilter() ?? ''"
        (valueChange)="onTypeChange($event)"
      />
      <generic-select
        [label]="'evidencePanel.timeline.filters.confidence' | t"
        [options]="confidenceOptions()"
        [value]="confidenceFilter() ?? ''"
        (valueChange)="onConfidenceChange($event)"
      />
    </div>

    <div class="timeline__work">
      <div class="timeline__list-col" #listCol>
        <cdk-virtual-scroll-viewport
          #viewport
          [itemSize]="rowHeight()"
          [style.--timeline-row-height]="rowHeight() + 'px'"
          class="timeline__viewport"
          [attr.aria-busy]="loading()"
          (scrolledIndexChange)="onScrolledIndex($event)"
        >
          <div
            *cdkVirtualFor="let row of rows(); let index = index; trackBy: trackRow"
            class="timeline__row"
            [class.timeline__row--gap]="row.kind === 'gap'"
            [class.timeline__row--selected]="selectedTimelineRow() === index"
            [class.timeline__row--highlighted]="
              row.kind === 'item' && isRowHighlighted(row.item.eventId)
            "
          >
            @if (row.kind === 'gap') {
              <button
                type="button"
                class="timeline__row-hit"
                [attr.aria-current]="selectedTimelineRow() === index ? 'true' : null"
                [attr.aria-label]="rowLabel(row)"
                (click)="selectRow(index)"
              >
                <span class="timeline__block">
                  <app-evidence-gap-block [gap]="row.gap" />
                </span>
              </button>
            } @else {
              <button
                type="button"
                class="timeline__row-hit"
                [attr.aria-current]="selectedTimelineRow() === index ? 'true' : null"
                [attr.aria-label]="rowLabel(row)"
                (click)="selectRow(index, row.item)"
              >
                <span class="timeline__meta">
                  <span class="timeline__time">{{ timestamp(row.item.serverTs) }}</span>
                  <span class="timeline__type">{{ row.item.type }}</span>
                </span>
                <span class="timeline__summary">{{ row.item.summary }}</span>
                <span class="timeline__labels">
                  <app-confidence-label
                    [compact]="true"
                    [label]="row.item.confidence"
                    [explanation]="row.item.confidenceExplanation"
                  />
                  @if (hasClockSkew(row.item)) {
                    <span class="timeline__skew">{{ clockSkewLabel(row.item.clientTs) }}</span>
                  }
                  @if (row.item.flagCodes.length > 0) {
                    <span class="timeline__flag">
                      {{ flagCountLabel(row.item.flagCodes.length) }}
                    </span>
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
                </span>
              </button>
              <app-evidence-entry-detail-action
                class="timeline__detail"
                [state]="detailActionState(row.item)"
                (detailRequested)="detailRequested.emit(row.item)"
              />
            }
          </div>
        </cdk-virtual-scroll-viewport>
      </div>
      @if (selectedItem(); as item) {
        <aside class="timeline__detail-col">
          <app-evidence-event-detail
            [item]="item"
            [state]="detailState()"
            [payload]="detailPayload()"
            [audit]="detailAudit()"
            (closed)="detailClosed.emit()"
            (retry)="detailRetry.emit()"
          />
        </aside>
      }
    </div>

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
      gap: 0.75rem 1rem;
      align-items: flex-end;
      flex-wrap: wrap;
      margin-bottom: 1rem;
    }
    .timeline__filters generic-select {
      flex: 1 1 13rem;
      min-width: min(13rem, 100%);
    }
    .timeline__section-title {
      margin: 0;
      color: var(--tpi-text-secondary, #475669);
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .timeline__overview {
      padding: 1.125rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-card);
      background: var(--tpi-surface);
    }
    .timeline__overview-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 1rem;
      margin-bottom: 0.75rem;
    }
    /* A long history slides side to side inside the box. The strip under the
       chart is reserved for the horizontal scrollbar, so showing it never makes
       the card taller: the total height is the chart plus that strip, whether or
       not the bar is there. */
    .timeline__chart-scroll {
      --timeline-chart-height: 9.5rem;
      --timeline-scrollbar-strip: 0.75rem;
      height: calc(var(--timeline-chart-height) + var(--timeline-scrollbar-strip));
      overflow-x: auto;
      overflow-y: hidden;
      overscroll-behavior-inline: contain;
      scrollbar-width: thin;
    }
    /* Four lanes, as the mock: sessions on top, gaps under them, the time axis,
       and the event dots below it. */
    .timeline__chart {
      position: relative;
      min-width: 42rem;
      height: var(--timeline-chart-height, 9.5rem);
      margin-inline: 1.25rem;
    }
    .timeline__tick {
      position: absolute;
      top: 0;
      bottom: 1.5rem;
      width: 1px;
      background: var(--tpi-border);
    }
    .timeline__tick b {
      position: absolute;
      bottom: -1.375rem;
      left: 0;
      transform: translateX(-50%);
      font-family: var(--tpi-font-mono, monospace);
      font-size: 0.6875rem;
      font-weight: 400;
      color: var(--tpi-text-secondary);
      white-space: nowrap;
    }
    /* The first and last tick labels would be clipped by the track edges. */
    .timeline__tick--start b {
      transform: none;
    }
    .timeline__tick--end b {
      transform: translateX(-100%);
    }
    .timeline__band {
      position: absolute;
      top: 0;
      height: 1.625rem;
      padding: 0 0.5rem;
      overflow: hidden;
      border: 1px solid var(--tpi-border);
      border-radius: 0.375rem;
      background: var(--bg-surface-alt);
      color: var(--tpi-text-secondary);
      font-family: var(--tpi-font-mono, monospace);
      font-size: 0.6875rem;
      line-height: 1.5rem;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    /* A break is information, not a problem: light blue, dashed. An unexplained
       silence is the one to look at: light amber, solid. Both keep a pale fill so
       the label on top stays readable (WCAG 1.4.3). */
    .timeline__gap-band {
      position: absolute;
      top: 2.375rem;
      height: 1.75rem;
      padding: 0 0.5rem;
      overflow: hidden;
      border: 1px dashed var(--tpi-primary);
      border-radius: 0.375rem;
      background: color-mix(in srgb, var(--tpi-primary) 12%, var(--tpi-surface));
      color: var(--tpi-primary);
      container-type: inline-size;
      font-family: var(--tpi-font-mono, monospace);
      font-size: 0.6875rem;
      font-weight: 600;
      line-height: 1.625rem;
      text-align: center;
      white-space: nowrap;
      cursor: pointer;
    }
    /* The name stays centered in the band; a band too narrow for the full
       "Sin explicación" swaps to the short "Hueco", so it never truncates. */
    .timeline__gap-band-label {
      display: inline-block;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .timeline__gap-band-label--short {
      display: none;
    }
    @container (max-width: 9rem) {
      .timeline__gap-band-label--short {
        display: inline-block;
      }
      .timeline__gap-band-label:not(.timeline__gap-band-label--short) {
        display: none;
      }
    }
    .timeline__gap-band--unexplained {
      border-style: solid;
      border-color: var(--tpi-warning);
      background: color-mix(in srgb, var(--tpi-warning) 16%, var(--tpi-surface));
      color: var(--tpi-text);
    }
    .timeline__gap-band:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }
    .timeline__axis {
      position: absolute;
      top: 5.875rem;
      right: 0;
      left: 0;
      height: 1px;
      background: var(--border-highlight);
    }
    .timeline__dot {
      position: absolute;
      top: 5.125rem;
      display: flex;
      width: 1.875rem;
      margin-left: -0.9375rem;
      padding: 0;
      flex-direction: column;
      align-items: center;
      gap: 0.3125rem;
      border: 0;
      background: transparent;
      cursor: pointer;
    }
    .timeline__dot-mark {
      width: 1.125rem;
      height: 1.125rem;
      border: 2.5px solid var(--tpi-primary);
      border-radius: 50%;
      background: transparent;
    }
    .timeline__dot-mark--attested {
      background: var(--tpi-primary);
    }
    .timeline__dot-mark--corroborated {
      background: linear-gradient(90deg, var(--tpi-primary) 50%, transparent 50%);
    }
    .timeline__dot-seq {
      font-family: var(--tpi-font-mono, monospace);
      font-size: 0.6875rem;
      font-style: normal;
      color: var(--tpi-text-secondary);
    }
    .timeline__dot--selected .timeline__dot-mark {
      box-shadow:
        0 0 0 3px var(--tpi-surface),
        0 0 0 5px var(--tpi-primary);
    }
    .timeline__dot--selected .timeline__dot-seq {
      color: var(--tpi-text);
      font-weight: 500;
    }
    .timeline__dot--highlighted .timeline__dot-mark {
      box-shadow:
        0 0 0 3px var(--tpi-surface),
        0 0 0 5px var(--tpi-warning);
    }
    .timeline__dot:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }
    .timeline__legend {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 0.5rem 1rem;
      color: var(--tpi-text-secondary, #475669);
      font-size: 0.75rem;
    }
    .timeline__legend {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1rem;
      color: var(--tpi-text-secondary);
      font-size: 0.75rem;
    }
    .timeline__legend span {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
    }
    .timeline__legend-mark,
    .timeline__legend-swatch {
      width: 0.75rem;
      height: 0.75rem;
      flex: none;
      border: 2px solid var(--tpi-primary);
      border-radius: 50%;
      background: transparent;
    }
    .timeline__legend-mark--server {
      background: var(--tpi-primary);
    }
    .timeline__legend-mark--match {
      background: linear-gradient(90deg, var(--tpi-primary) 50%, transparent 50%);
    }
    .timeline__legend-swatch {
      height: 0.5rem;
      border-radius: 0.125rem;
    }
    .timeline__legend-swatch--break {
      border-style: dashed;
      background: color-mix(in srgb, var(--tpi-primary) 12%, var(--tpi-surface));
    }
    .timeline__legend-swatch--unexplained {
      border-color: var(--tpi-warning);
      background: color-mix(in srgb, var(--tpi-warning) 16%, var(--tpi-surface));
    }
    .timeline__empty {
      margin: 0.75rem 0 0;
      color: var(--tpi-text-secondary, #475669);
    }
    .timeline__list-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 1rem;
      margin-top: 1.25rem;
    }
    .timeline__count {
      color: var(--tpi-text-secondary, #475669);
      font-size: 0.8125rem;
    }
    .timeline__viewport {
      height: 60vh;
      min-height: 20rem;
      max-height: 44rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-card);
      background: var(--tpi-surface);
      /* The timeline scrolls itself: reaching its end must never drag the page along. */
      overscroll-behavior: contain;
    }
    /* The list and the detail of the selected fact sit side by side: the detail
       replaces the right panel of the mock, it is not an overlay. */
    .timeline__work {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1rem;
      align-items: start;
    }
    .timeline__work:has(.timeline__detail-col) {
      grid-template-columns: minmax(0, 1fr) 24rem;
    }
    .timeline__list-col {
      min-width: 0;
    }
    .timeline__detail-col {
      min-width: 0;
      max-height: 44rem;
      overflow: auto;
    }
    @media (max-width: 60rem) {
      .timeline__work:has(.timeline__detail-col) {
        grid-template-columns: minmax(0, 1fr);
      }
      .timeline__detail-col {
        max-height: none;
      }
    }
    .timeline__row {
      height: var(--timeline-row-height, 96px);
      box-sizing: border-box;
      position: relative;
      display: flex;
      align-items: stretch;
      gap: 0.5rem;
      padding: 0.5rem 0.75rem 0.5rem 2.5rem;
      border-bottom: 1px solid var(--tpi-border);
      background: var(--tpi-surface);
      /* A guard: miscalculated content clips inside its row, it never bleeds
         over the next one. */
      overflow: hidden;
    }
    /* The whole row is the selection control: clicking it marks its dot on the
       chart above (the mock's master-detail). */
    .timeline__row-hit {
      display: flex;
      flex: 1 1 auto;
      min-width: 0;
      flex-direction: column;
      gap: 0.125rem;
      padding: 0;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    /* The row's own lines must not collapse under the clipped summary: the row
       flexes as a whole, like the virtual scroll expects. */
    .timeline__row-hit > * {
      flex: none;
    }
    .timeline__row-hit:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }
    .timeline__row--selected {
      background: color-mix(in srgb, var(--tpi-primary) 10%, var(--tpi-surface));
      box-shadow: inset 3px 0 0 var(--tpi-primary);
    }
    .timeline__row--selected .timeline__row-hit {
      cursor: default;
    }
    .timeline__row:not(.timeline__row--gap)::before {
      position: absolute;
      top: 0;
      bottom: 0;
      left: 1.125rem;
      width: 1px;
      background: var(--tpi-border);
      content: '';
    }
    .timeline__row:not(.timeline__row--gap)::after {
      position: absolute;
      top: 0.875rem;
      left: 0.8125rem;
      width: 0.5rem;
      height: 0.5rem;
      border: 2px solid var(--tpi-primary);
      border-radius: 50%;
      background: var(--tpi-surface);
      content: '';
    }
    .timeline__row--highlighted {
      background: color-mix(in srgb, var(--tpi-warning) 12%, var(--tpi-surface));
      box-shadow: inset 3px 0 0 var(--tpi-warning);
    }
    .timeline__row--gap {
      display: flex;
      align-items: center;
      border-bottom-style: dashed;
      background: repeating-linear-gradient(
        135deg,
        transparent 0 0.5rem,
        var(--bg-surface-alt) 0.5rem 0.5625rem
      );
    }
    .timeline__block {
      width: 100%;
    }
    .timeline__meta {
      display: flex;
      gap: 0.5rem;
      font-size: 0.75rem;
      color: var(--tpi-text-secondary, #475669);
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
      color: var(--tpi-text-secondary, #475669);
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
      color: var(--tpi-text-secondary, #475669);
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

  /**
   * Emitted when the professor picks a row in the list. The container drops any
   * signal highlight, so the flag mark never outlives the professor's own
   * navigation.
   */
  readonly rowSelected = output<void>();

  /** The fact whose detail is open beside the list, or null while none is open. */
  readonly selectedItem = input<TimelineItem | null>(null);

  /** The detail state resolved by the container from the lazy payload read. */
  readonly detailState = input<EvidenceDetailState>('loading');

  /** The payload read of the open fact, or undefined while loading or failed. */
  readonly detailPayload = input<unknown>(undefined);

  /** The permitted erasure audit of the open fact, or null when absent. */
  readonly detailAudit = input<ErasureAuditPayload | null>(null);

  /** Emitted when the detail beside the list is closed. */
  readonly detailClosed = output<void>();

  /** Emitted when the professor retries a failed detail read. */
  readonly detailRetry = output<void>();

  /** The type families offered as filters. */
  readonly typeFilters = TIMELINE_TYPE_FILTERS;

  /** The confidence labels offered as filters. */
  readonly confidenceFilters = TIMELINE_CONFIDENCE_FILTERS;

  /** Filter options formatted with the active language. */
  readonly typeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('evidencePanel.timeline.filters.allTypes') },
      ...this.typeFilters.map(type => ({ value: type, label: type })),
    ];
  });

  /** Confidence options formatted with the active language. */
  readonly confidenceOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('evidencePanel.timeline.filters.allConfidences') },
      ...this.confidenceFilters.map(label => ({
        value: label,
        label: this.confidenceText(label),
      })),
    ];
  });

  private readonly destroyRef = inject(DestroyRef);

  /** The list column, measured to decide the row layout (see the constructor). */
  private readonly listCol = viewChild<ElementRef<HTMLElement>>('listCol');

  /** Whether the viewport is narrow enough for the wrapping, taller rows. */
  private readonly narrow = signal(false);

  /** The marker row currently selected in the horizontal chronology. */
  readonly selectedTimelineRow = signal<number | null>(null);

  /** Responsive width that gives every event dot room to stay individually operable. */
  readonly timelineTrackWidth = computed(() => Math.max(672, this.eventDots().length * 48));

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
    const items = [...this.items()].sort(
      (first, second) => Date.parse(first.serverTs) - Date.parse(second.serverTs),
    );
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

  /**
   * The window of the whole loaded history: the first and last instants that can
   * be placed on the chart, plus their span. Every band, dot and tick is
   * positioned against it, so the chart is a single scale (as in the mock).
   */
  private readonly timelineWindow = computed(() => {
    const times = this.rows()
      .map(row => {
        const raw = this.rowTimestamp(row);
        return raw === null ? Number.NaN : Date.parse(raw);
      })
      .filter(time => Number.isFinite(time));
    if (times.length === 0) {
      return null;
    }
    const start = Math.min(...times);
    const end = Math.max(...times);
    return { start, end, span: end - start };
  });

  /**
   * The offset of one instant on the chart, as a percentage. A history collapsed
   * to a single instant is centred, and an instant outside the loaded window is
   * clamped, so no mark is ever painted off the track.
   * @param time the instant in epoch millis
   * @returns the horizontal position in percent
   */
  private chartPosition(time: number): number {
    const window = this.timelineWindow();
    if (!window) {
      return 0;
    }
    if (window.span === 0) {
      return 50;
    }
    const ratio = ((time - window.start) / window.span) * 100;
    return Math.min(100, Math.max(0, ratio));
  }

  /**
   * The width of a window as a percentage of the chart, with a floor so a very
   * short window stays clickable.
   * @param from start instant in epoch millis
   * @param to end instant in epoch millis
   * @returns the width in percent
   */
  private chartWidth(from: number, to: number): number {
    const window = this.timelineWindow();
    if (!window || window.span === 0) {
      return 1.5;
    }
    return Math.max(1.5, ((to - from) / window.span) * 100);
  }

  /** The time ticks of the chart: at most `MAX_CHART_TICKS` instants across the window. */
  readonly timelineTicks = computed(() => {
    const window = this.timelineWindow();
    if (!window || window.span === 0) {
      return [];
    }
    const count = MAX_CHART_TICKS;
    return Array.from({ length: count + 1 }, (_unused, index) => {
      const time = window.start + (window.span * index) / count;
      return {
        key: `tick-${index}`,
        position: this.chartPosition(time),
        label: formatEvidenceTick(new Date(time).toISOString(), this.i18n.locale()),
        edge: index === 0 ? 'start' : index === count ? 'end' : null,
      };
    });
  });

  /**
   * One band per session, spanning its window on the chart. The session is the
   * top lane of the mock: it tells which stretch of the history belongs to which
   * session, before any gap or event is read.
   */
  readonly sessionBands = computed(() => {
    const window = this.timelineWindow();
    if (!window) {
      return [];
    }
    const positions = this.rows()
      .filter((row): row is { kind: 'item'; item: TimelineItem } => row.kind === 'item')
      .map(row => ({ sessionId: row.item.sessionId, time: Date.parse(row.item.serverTs) }))
      .filter(entry => Number.isFinite(entry.time));
    const bySession = new Map<string, number[]>();
    for (const entry of positions) {
      const times = bySession.get(entry.sessionId) ?? [];
      times.push(entry.time);
      bySession.set(entry.sessionId, times);
    }
    return [...bySession.entries()].map(([sessionId, times]) => {
      const from = Math.min(...times);
      const to = Math.max(...times);
      const position = this.chartPosition(from);
      return {
        key: `session-${sessionId}`,
        label: this.i18n.t('evidencePanel.timeline.sessionBand', { id: sessionId }),
        position,
        width: Math.min(100 - position, this.chartWidth(from, to)),
      };
    });
  });

  /**
   * One band per time-anchored gap: the second lane of the mock. A reconciled
   * gap is a `Corte` (the events arrived later, information, not a problem); an
   * unexplained one is a `Sin explicación`, told apart by text and border style,
   * never by colour alone (DSH-009).
   */
  readonly gapBands = computed(() => {
    const bands = this.rows()
      .map((row, rowIndex) => ({ row, rowIndex }))
      .filter(
        (entry): entry is { row: { kind: 'gap'; gap: EvidenceGap }; rowIndex: number } =>
          entry.row.kind === 'gap' && gapTimeAnchor(entry.row.gap) !== null,
      )
      .map(({ row, rowIndex }) => {
        const from = Date.parse(row.gap.fromAt!);
        const to = Date.parse((row.gap.toAt ?? row.gap.fromAt)!);
        const position = this.chartPosition(from);
        const reconciled = row.gap.status === 'RECONCILED';
        return {
          key: `gap-band-${this.trackRow(rowIndex, row)}`,
          rowIndex,
          label: this.i18n.t(
            reconciled
              ? 'evidencePanel.timeline.gapBreak'
              : 'evidencePanel.timeline.gapUnexplained',
          ),
          shortLabel: this.i18n.t(
            reconciled
              ? 'evidencePanel.timeline.gapBreak'
              : 'evidencePanel.timeline.gapUnexplainedShort',
          ),
          ariaLabel: this.rowLabel(row),
          unexplained: !reconciled,
          position,
          width: Math.min(100 - position, this.chartWidth(from, to)),
        };
      });
    return bands;
  });

  /**
   * One dot per event: the bottom lane of the mock. The mark carries the
   * confidence (filled, half filled, empty) so the chart is read without
   * relying on colour alone (DSH-009).
   */
  readonly eventDots = computed(() =>
    this.rows()
      .map((row, rowIndex) => ({ row, rowIndex }))
      .filter(
        (entry): entry is { row: { kind: 'item'; item: TimelineItem }; rowIndex: number } =>
          entry.row.kind === 'item',
      )
      .map(({ row, rowIndex }) => {
        const time = Date.parse(row.item.serverTs);
        return {
          key: row.item.eventId,
          rowIndex,
          position: this.chartPosition(time),
          label: String(rowIndex + 1),
          confidence: row.item.confidence,
          selected: this.selectedTimelineRow() === rowIndex,
          highlighted: this.isRowHighlighted(row.item.eventId),
          ariaLabel: `${this.rowLabel(row)} · ${this.timestamp(row.item.serverTs)}`,
        };
      })
      .filter(dot => Number.isFinite(dot.position)),
  );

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

  /** Timestamp used to place an event or time-anchored gap on the overview. */
  private rowTimestamp(row: TimelineRow): string | null {
    return row.kind === 'item' ? row.item.serverTs : (row.gap.toAt ?? row.gap.fromAt);
  }

  /** Localized confidence label shown in the filter option. */
  confidenceText(label: ConfidenceLabel): string {
    return this.i18n.t(`evidencePanel.confidence.labels.${CONFIDENCE_TRANSLATION_KEYS[label]}`);
  }

  /**
   * Localized confidence label, used by the chart legend so each mark is named.
   * @param label the confidence label
   * @returns the label text
   */
  confidenceName(label: ConfidenceLabel): string {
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
    // Rows grow on a narrow list (labels wrap to a second line), and the
    // virtual scroll item size must agree with the row's CSS height. It
    // measures the list column, not the viewport: opening the detail narrows
    // the list while the viewport stays wide.
    if (typeof window !== 'undefined' && typeof window.ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(entries => {
        const entry = entries[0];
        if (entry) {
          this.narrow.set(entry.contentRect.width <= NARROW_CONTAINER_PX);
        }
      });
      effect(onCleanup => {
        const element = this.listCol()?.nativeElement;
        if (!element) {
          return;
        }
        observer.observe(element);
        onCleanup(() => observer.unobserve(element));
      });
      this.destroyRef.onDestroy(() => observer.disconnect());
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
  onTypeChange(value: string): void {
    this.filtersChanged.emit({ type: value || null, confidence: this.confidenceFilter() });
  }

  /**
   * Applies a confidence filter change.
   * @param event the change event
   */
  onConfidenceChange(value: string): void {
    const confidence = this.confidenceFilters.find(label => label === value) ?? null;
    this.filtersChanged.emit({ type: this.typeFilter(), confidence });
  }

  /** Scrolls the event list to a marker selected in the horizontal chronology. */
  scrollToRow(rowIndex: number): void {
    this.selectedTimelineRow.set(rowIndex);
    // Picking a dot on the chart is the professor navigating on their own, so the
    // transient signal mark goes away (same as picking a row in the list).
    this.rowSelected.emit();
    const behavior =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth';
    this.viewport()?.scrollToIndex(rowIndex, behavior);
  }

  /**
   * Selects a row from the event list: the chart marks that instant and, when the
   * fact can be opened, its detail replaces whatever the panel was showing. So
   * clicking one event after another keeps the detail in sync with the last click,
   * instead of pinning it to the first one opened.
   * @param rowIndex the index of the clicked row
   * @param item the fact of the clicked row; absent for a gap, which has no detail
   */
  selectRow(rowIndex: number, item?: TimelineItem): void {
    this.selectedTimelineRow.set(rowIndex);
    this.rowSelected.emit();
    if (item && this.detailActionState(item) !== 'unavailable') {
      this.detailRequested.emit(item);
    }
  }
}
