import { CdkVirtualScrollViewport, ScrollingModule } from '@angular/cdk/scrolling';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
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
  GenericIcon,
  GenericCallout,
  GenericPopover,
  GenericCheckbox,
  GenericSpinner,
  GenericText,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { EvidenceDetailState } from '../../evidence-event-detail.state';
import {
  EVIDENCE_EVENT_CATALOG,
  EVIDENCE_GROUPS,
  EvidenceGroup,
  evidenceEventGroup,
  evidenceEventText,
  evidencePreviewDetailText,
  evidenceValueText,
} from '../../evidence-catalog';
import { EvidenceTelemetryRange } from '../../data-access/evidence-telemetry.models';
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
import { EvidenceEventHelpComponent } from '../evidence-event-help/evidence-event-help.component';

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
export const TIMELINE_TYPE_FILTERS: readonly string[] = Object.keys(EVIDENCE_EVENT_CATALOG);

/** The legend and event markers share the same group-to-icon mapping. */
const TIMELINE_GROUP_ICONS = {
  connection: 'link',
  workspace: 'folder',
  execution: 'swords',
  ai: 'bot',
  quality: 'alert',
} as const;

/** Translation key suffixes for confidence labels. */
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
    EvidenceEventHelpComponent,
    GenericButton,
    GenericIcon,
    GenericCallout,
    GenericPopover,
    GenericCheckbox,
    GenericSpinner,
    GenericText,
    TPipe,
  ],
  template: `
    <section
      class="timeline__overview"
      [attr.aria-label]="'evidencePanel.timeline.overviewLabel' | t"
    >
      <div class="timeline__overview-head">
        <ul
          class="timeline__legend"
          [attr.aria-label]="'evidencePanel.timeline.iconLegend.label' | t"
        >
          @for (entry of iconLegend(); track entry.group) {
            <li>
              <generic-icon [name]="entry.icon" [size]="16" aria-hidden="true" />
              {{ entry.name }}
            </li>
          }
          <li [title]="'evidencePanel.timeline.iconLegend.clusterHelp' | t">
            <generic-icon name="more-vertical" [size]="16" aria-hidden="true" />
            {{ 'evidencePanel.timeline.iconLegend.cluster' | t }}
          </li>
          <li>
            <i
              class="timeline__legend-swatch timeline__legend-swatch--break"
              aria-hidden="true"
            ></i>
            {{ 'evidencePanel.timeline.gapBreak' | t }}
          </li>
          <li>
            <i
              class="timeline__legend-swatch timeline__legend-swatch--unexplained"
              aria-hidden="true"
            ></i>
            {{ 'evidencePanel.timeline.gapUnexplained' | t }}
          </li>
        </ul>
      </div>
      @if (eventDots().length > 0) {
        <p id="evidence-chart-interaction-help" class="tpi-sr-only">
          {{ 'evidencePanel.timeline.zoom.help' | t }}
        </p>
        <div
          class="timeline__zoom"
          role="group"
          [attr.aria-label]="'evidencePanel.timeline.zoom.label' | t"
        >
          <generic-button
            variant="ghost"
            size="sm"
            [iconOnly]="true"
            [ariaLabel]="'evidencePanel.timeline.zoom.out' | t"
            [attr.title]="'evidencePanel.timeline.zoom.out' | t"
            [disabled]="chartZoom() <= minChartZoom"
            (click)="zoomChart(1 / 1.5)"
          >
            <svg
              class="timeline__zoom-icon"
              viewBox="0 0 24 24"
              aria-hidden="true"
              focusable="false"
            >
              <circle cx="10" cy="10" r="6" />
              <path d="m15 15 5 5M7 10h6" />
            </svg>
          </generic-button>
          <span class="timeline__zoom-value" role="status">{{ chartZoom().toFixed(1) }}×</span>
          <generic-button
            variant="ghost"
            size="sm"
            [iconOnly]="true"
            [ariaLabel]="'evidencePanel.timeline.zoom.in' | t"
            [attr.title]="'evidencePanel.timeline.zoom.in' | t"
            [disabled]="chartZoom() >= maxChartZoom"
            (click)="zoomChart(1.5)"
          >
            <svg
              class="timeline__zoom-icon"
              viewBox="0 0 24 24"
              aria-hidden="true"
              focusable="false"
            >
              <circle cx="10" cy="10" r="6" />
              <path d="m15 15 5 5M7 10h6M10 7v6" />
            </svg>
          </generic-button>
          <generic-button
            variant="ghost"
            size="sm"
            [iconOnly]="true"
            [ariaLabel]="'evidencePanel.timeline.zoom.reset' | t"
            [attr.title]="'evidencePanel.timeline.zoom.reset' | t"
            [disabled]="chartZoom() === 1"
            (click)="resetChartZoom()"
          >
            <svg
              class="timeline__zoom-icon"
              viewBox="0 0 24 24"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M4 10a8 8 0 1 1 1 7M4 4v6h6" />
            </svg>
          </generic-button>
        </div>
        <div
          #chartScroll
          class="timeline__chart-scroll"
          [class.timeline__chart-scroll--dragging]="chartDragging()"
          role="region"
          tabindex="0"
          [attr.aria-label]="'evidencePanel.timeline.overviewLabel' | t"
          aria-describedby="evidence-chart-interaction-help"
          (scroll)="updateChartScroll()"
          (keydown)="onChartKeydown($event)"
          (wheel)="onChartWheel($event)"
          (pointerdown)="startChartDrag($event)"
          (pointermove)="moveChartDrag($event)"
          (pointerup)="stopChartDrag($event)"
          (pointercancel)="stopChartDrag($event)"
          (lostpointercapture)="chartDragging.set(false)"
        >
          <div
            class="timeline__chart"
            [style.width.px]="timelineTrackWidth()"
            [style.min-width.px]="timelineTrackWidth()"
          >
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
            @for (dot of chartMarkers(); track dot.key) {
              <button
                type="button"
                class="timeline__dot"
                [class.timeline__dot--selected]="dot.selected"
                [class.timeline__dot--highlighted]="dot.highlighted"
                [class.timeline__dot--cluster]="dot.count > 1"
                [class.timeline__dot--sparse]="eventDots().length <= 2"
                [style.left.%]="dot.position"
                [attr.aria-label]="dot.ariaLabel"
                [attr.aria-current]="dot.selected ? 'true' : null"
                [title]="dot.ariaLabel"
                (click)="scrollToRow(dot.rowIndex)"
              >
                <i
                  class="timeline__dot-mark"
                  [class.timeline__dot-mark--attested]="
                    dot.count === 1 && dot.confidence === 'ATTESTED'
                  "
                  [class.timeline__dot-mark--corroborated]="
                    dot.count === 1 && dot.confidence === 'CORROBORATED'
                  "
                  aria-hidden="true"
                >
                  <generic-icon [name]="dot.count > 1 ? 'more-vertical' : dot.icon" [size]="14" />
                </i>
                <i class="timeline__dot-seq" aria-hidden="true">
                  {{ dot.count > 1 ? '×' + dot.count : dot.label }}
                </i>
                @if (eventDots().length <= 2) {
                  <span class="timeline__dot-name" aria-hidden="true">{{ dot.name }}</span>
                }
              </button>
            }
          </div>
        </div>
      } @else {
        <p class="timeline__empty">{{ 'evidencePanel.timeline.overviewEmpty' | t }}</p>
      }
    </section>

    <div class="timeline__filters">
      <generic-popover
        [triggerLabel]="'evidencePanel.timeline.filters.group' | t"
        [panelLabel]="'evidencePanel.timeline.filters.group' | t"
        placement="bottom"
        alignment="start"
        [gap]="2"
        [width]="288"
      >
        <span popoverTrigger class="timeline__filter-trigger">
          <span class="timeline__filter-label">
            {{ 'evidencePanel.timeline.filters.group' | t }}
          </span>
          <span class="timeline__filter-value">
            <span>{{ selectedGroupsLabel() }}</span>
            <generic-icon name="chevron" [size]="16" aria-hidden="true" />
          </span>
        </span>
        <fieldset class="timeline__filter-options">
          <legend>{{ 'evidencePanel.timeline.filters.multipleHint' | t }}</legend>
          <generic-checkbox
            [label]="'evidencePanel.timeline.filters.allGroups' | t"
            [checked]="!groupSelections().length"
            (checkedChange)="clearGroups()"
          />
          @for (option of groupOptions(); track option.value) {
            <generic-checkbox
              [label]="option.label"
              [checked]="hasGroup(option.value)"
              (checkedChange)="toggleGroup(option.value, $event)"
            />
          }
        </fieldset>
      </generic-popover>
      @if (groupSelections().length) {
        <generic-popover
          [triggerLabel]="'evidencePanel.timeline.filters.type' | t"
          [panelLabel]="'evidencePanel.timeline.filters.type' | t"
          placement="bottom"
          alignment="start"
          [gap]="2"
          [width]="288"
        >
          <span popoverTrigger class="timeline__filter-trigger">
            <span class="timeline__filter-label">
              {{ 'evidencePanel.timeline.filters.type' | t }}
            </span>
            <span class="timeline__filter-value">
              <span>{{ selectedTypesLabel() }}</span>
              <generic-icon name="chevron" [size]="16" aria-hidden="true" />
            </span>
          </span>
          <fieldset class="timeline__filter-options">
            <legend>{{ 'evidencePanel.timeline.filters.multipleHint' | t }}</legend>
            <generic-checkbox
              [label]="'evidencePanel.timeline.filters.allTypes' | t"
              [checked]="!typeSelections().length"
              (checkedChange)="clearTypes()"
            />
            @for (option of typeOptions(); track option.value) {
              <generic-checkbox
                [label]="option.label"
                [checked]="typeSelections().includes(option.value)"
                (checkedChange)="toggleType(option.value, $event)"
              />
            }
          </fieldset>
        </generic-popover>
      }
    </div>

    <div class="timeline__list-header">
      <h3 class="timeline__section-title">{{ 'evidencePanel.timeline.eventsTitle' | t }}</h3>
      <span class="timeline__count" role="status" aria-live="polite">
        {{ loadedMessage() }}
      </span>
    </div>

    <div class="timeline__work" [class.timeline__work--detail]="selectedItem() !== null">
      <div class="timeline__list-col" #listCol>
        <cdk-virtual-scroll-viewport
          #viewport
          [itemSize]="rowHeight()"
          [style.--timeline-row-height]="rowHeight() + 'px'"
          [style.--timeline-content-height]="viewportContentHeight() + 'px'"
          class="timeline__viewport"
          tabindex="0"
          [attr.aria-label]="'evidencePanel.timeline.eventsTitle' | t"
          [attr.aria-busy]="loading()"
          (scrolledIndexChange)="onScrolledIndex($event)"
        >
          <div
            *cdkVirtualFor="let row of rows(); let index = index; trackBy: trackRow"
            class="timeline__row"
            [class.timeline__row--narrow]="narrow()"
            [class.timeline__row--gap]="row.kind === 'gap'"
            [class.timeline__row--selected]="
              selectedTimelineRow() === index ||
              (row.kind === 'item' && selectedItem()?.eventId === row.item.eventId)
            "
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
                  <span class="timeline__type">{{ eventGroupName(row.item.type) }}</span>
                </span>
                <span class="timeline__summary">
                  <span class="timeline__subject">{{ rowSubject(row.item) }}</span>
                  @if (rowQualifier(row.item); as qualifier) {
                    <span class="timeline__qualifier">{{ qualifier }}</span>
                  }
                </span>
                <span class="timeline__labels">
                  @if (row.item.preview?.subject) {
                    <span class="timeline__kind">{{ eventName(row.item.type) }}</span>
                  }
                  <app-confidence-label [compact]="true" [label]="row.item.confidence" />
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
              <div class="timeline__actions">
                <app-evidence-event-help
                  class="timeline__help"
                  [type]="row.item.type"
                  [confidence]="row.item.confidence"
                  [helpId]="'event-help-' + row.item.eventId"
                />
                <app-evidence-entry-detail-action
                  class="timeline__detail"
                  [state]="detailActionState(row.item)"
                  (detailRequested)="openDetail(row.item)"
                />
              </div>
            }
          </div>
        </cdk-virtual-scroll-viewport>
      </div>
      @if (selectedItem(); as item) {
        <section
          #detailPane
          id="shell-side-panel"
          class="timeline__detail-pane"
          role="region"
          aria-labelledby="evidence-inline-detail-title"
          tabindex="-1"
          (keydown.escape)="closeDetail()"
        >
          <header class="timeline__detail-head">
            <div>
              <h4 id="evidence-inline-detail-title">{{ eventName(item.type) }}</h4>
              <p>{{ timestamp(item.serverTs) }}</p>
            </div>
            <generic-button
              variant="ghost"
              size="sm"
              [iconOnly]="true"
              [destructive]="true"
              [ariaLabel]="'evidencePanel.detail.drawer.close' | t"
              (click)="closeDetail()"
            >
              <generic-icon name="close" [size]="20" aria-hidden="true" />
            </generic-button>
          </header>
          <div class="timeline__detail-body">
            <app-evidence-event-detail
              [embedded]="true"
              [item]="item"
              [state]="detailState()"
              [payload]="detailPayload()"
              [audit]="detailAudit()"
              (closed)="closeDetail()"
              (retry)="detailRetry.emit()"
            />
          </div>
        </section>
      }
    </div>

    @if (pageFailed() || loading() || hasMore()) {
      <div class="timeline__pager">
        @if (pageFailed()) {
          <generic-callout tone="danger" [title]="'evidencePanel.timeline.paging.failedTitle' | t">
            <generic-text [muted]="false">
              {{ 'evidencePanel.timeline.paging.failedDescription' | t }}
            </generic-text>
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
        }
      </div>
    }
  `,
  styles: `
    .timeline__filters {
      display: flex;
      gap: 0.75rem 1rem;
      align-items: flex-end;
      flex-wrap: wrap;
      margin-block: 1rem;
    }
    .timeline__filter-trigger {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      box-sizing: border-box;
      inline-size: 18rem;
      max-inline-size: 60vw;
      min-block-size: 2.75rem;
      padding: var(--space-1) var(--space-3);
      border: 1px solid var(--tpi-text-secondary);
      border-radius: var(--radius-control);
      background: var(--tpi-surface);
      color: var(--tpi-text);
      text-align: start;
    }
    .timeline__filter-label {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
    }
    .timeline__filter-value {
      display: flex;
      flex: 1;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      min-inline-size: 0;
      font-size: var(--fs-body);
    }
    .timeline__filter-value > span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .timeline__filter-value generic-icon {
      flex-shrink: 0;
      transform: rotate(90deg);
    }
    .timeline__filters generic-popover:hover .timeline__filter-trigger,
    .timeline__filters generic-popover:focus-within .timeline__filter-trigger {
      border-color: var(--tpi-primary);
    }
    .timeline__filter-options {
      display: grid;
      gap: 0.75rem;
      border: 0;
      margin: 0;
      padding: 0.75rem;
      max-height: 22rem;
      overflow-y: auto;
    }
    .timeline__filter-options legend {
      margin-bottom: 0.75rem;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
    }
    .timeline__section-title {
      margin: 0;
      color: var(--tpi-text);
      font-size: var(--fs-h2);
      font-weight: 700;
    }
    .timeline__overview {
      position: relative;
      padding: 0.75rem 0;
      border-block-end: 1px solid var(--tpi-border);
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
      --timeline-chart-height: 14rem;
      --timeline-scrollbar-strip: 0.75rem;
      height: calc(var(--timeline-chart-height) + var(--timeline-scrollbar-strip));
      overflow-x: auto;
      overflow-y: hidden;
      overscroll-behavior-inline: contain;
      scrollbar-width: thin;
      scrollbar-color: var(--tpi-border) var(--tpi-surface);
      cursor: grab;
    }
    .timeline__chart-scroll--dragging {
      cursor: grabbing;
      user-select: none;
    }
    .timeline__zoom {
      position: absolute;
      inset-inline-end: 0.75rem;
      inset-block-end: 2.75rem;
      z-index: 2;
      display: flex;
      align-items: center;
      gap: 0.25rem;
      padding: 0.25rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-control);
      background: var(--tpi-surface);
    }
    .timeline__zoom-icon {
      width: 1.125rem;
      height: 1.125rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .timeline__zoom-value {
      min-width: 2.5rem;
      text-align: center;
      font-variant-numeric: tabular-nums;
      font-size: var(--fs-small);
    }
    .timeline__chart-scroll:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }
    /* Four lanes, as the mock: sessions on top, gaps under them, the time axis,
       and the event dots below it. */
    .timeline__chart {
      position: relative;
      min-width: 42rem;
      width: calc(100% - 2.5rem);
      height: var(--timeline-chart-height, 14rem);
      margin-inline: 1.25rem;
      background: linear-gradient(
        180deg,
        color-mix(in srgb, var(--tpi-primary) 7%, transparent),
        transparent 85%
      );
    }
    .timeline__tick {
      position: absolute;
      top: 0;
      bottom: 1.25rem;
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
      color: var(--text-secondary);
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
      top: 0.75rem;
      height: 2rem;
      padding: 0 0.5rem;
      overflow: hidden;
      border: 1px solid color-mix(in srgb, var(--tpi-primary) 35%, var(--tpi-border));
      border-radius: 0.375rem;
      background: color-mix(in srgb, var(--tpi-primary) 12%, var(--tpi-surface));
      color: var(--tpi-text);
      font-family: var(--tpi-font-mono, monospace);
      font-size: 0.6875rem;
      line-height: 1.875rem;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    /* A break is information, not a problem: light blue, dashed. An unexplained
       silence is the one to look at: light amber, solid. Both keep a pale fill so
       the label on top stays readable (WCAG 1.4.3). */
    .timeline__gap-band {
      position: absolute;
      top: 3.5rem;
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
      top: 7rem;
      right: 0;
      left: 0;
      height: 2px;
      background: color-mix(in srgb, var(--tpi-primary) 45%, var(--tpi-border));
    }
    .timeline__dot {
      position: absolute;
      top: 6rem;
      display: flex;
      width: 2.5rem;
      min-height: 2.5rem;
      margin-left: -1.25rem;
      padding: 0;
      flex-direction: column;
      align-items: center;
      gap: 0.3125rem;
      border: 0;
      background: transparent;
      cursor: pointer;
    }
    .timeline__dot-mark {
      display: grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      border: 2.5px solid var(--tpi-primary);
      border-radius: 50%;
      background: var(--tpi-surface);
      color: var(--tpi-primary);
    }
    .timeline__dot-mark--attested {
      background: var(--tpi-primary);
      color: var(--on-accent-primary);
    }
    .timeline__dot-mark--corroborated {
      background: linear-gradient(90deg, var(--tpi-primary) 50%, transparent 50%);
    }
    .timeline__dot--cluster .timeline__dot-mark {
      border-radius: 0.5rem;
      border-style: double;
      border-width: 3px;
    }
    .timeline__dot-name {
      width: 12rem;
      max-width: 30vw;
      font-size: var(--fs-small);
      color: var(--tpi-text);
      line-height: 1.3;
      text-align: center;
    }
    .timeline__dot-seq {
      font-family: var(--tpi-font-mono, monospace);
      font-size: 0.6875rem;
      font-style: normal;
      color: var(--text-secondary);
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
      outline: 2px dashed var(--tpi-warning);
      outline-offset: 3px;
    }
    .timeline__dot:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }
    .timeline__legend {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
      color: var(--text-secondary);
      font-size: 0.75rem;
    }
    .timeline__legend li {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
    }
    .timeline__legend generic-icon {
      display: inline-flex;
      flex: none;
      color: var(--tpi-primary);
    }
    .timeline__legend-swatch {
      width: 0.75rem;
      height: 0.75rem;
      flex: none;
      border: 2px solid var(--tpi-primary);
      border-radius: 50%;
      background: transparent;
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
      color: var(--text-secondary);
    }
    .timeline__list-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 1rem;
      margin-top: 0.5rem;
    }
    .timeline__count {
      color: var(--text-secondary);
      font-size: 0.8125rem;
    }
    .timeline__viewport {
      height: min(55vh, 34rem, var(--timeline-content-height));
      min-height: min(20rem, var(--timeline-content-height));
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-card);
      background: var(--tpi-surface);
      /* The timeline scrolls itself: reaching its end must never drag the page along. */
      overscroll-behavior: contain;
    }
    /* The shell reserves the inspector column; the timeline keeps all remaining width. */
    .timeline__work {
      --timeline-work-height: clamp(20rem, 55vh, 34rem);
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
      align-items: start;
    }
    .timeline__detail-pane {
      position: fixed;
      inset-block: var(--shell-header-height, 3.5rem) 0;
      inset-inline-end: 0;
      z-index: 100;
      display: flex;
      flex-direction: column;
      min-width: 0;
      width: var(--shell-side-panel-width);
      height: calc(100dvh - var(--shell-header-height, 3.5rem));
      border-inline-start: 1px solid var(--tpi-border);
      background: var(--tpi-surface);
      scroll-margin-block-start: 6rem;
    }
    .timeline__detail-pane:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: -2px;
    }
    .timeline__detail-head {
      display: flex;
      align-items: start;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 1rem;
      border-bottom: 1px solid var(--tpi-border);
    }
    .timeline__detail-head > div {
      min-width: 0;
    }
    .timeline__detail-head h4 {
      margin: 0;
      font-size: var(--fs-h2);
      line-height: 1.4;
      overflow-wrap: anywhere;
    }
    .timeline__detail-head p {
      margin: 0.375rem 0 0;
      font-size: var(--fs-small);
      color: var(--tpi-text-secondary);
    }
    .timeline__detail-body {
      flex: 1;
      min-height: 0;
      overflow: auto;
      overscroll-behavior: contain;
      scrollbar-color: var(--tpi-border) var(--tpi-surface);
      padding: 1rem;
    }
    @media (width <= 68rem) {
      .timeline__detail-pane {
        position: static;
        z-index: auto;
        width: auto;
        height: var(--timeline-work-height);
        border-inline-start: 0;
        border-block-start: 1px solid var(--tpi-border);
      }
    }
    .timeline__list-col {
      min-width: 0;
    }
    .timeline__row {
      height: var(--timeline-row-height, 96px);
      box-sizing: border-box;
      position: relative;
      display: flex;
      align-items: center;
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
      justify-content: center;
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
    .timeline__row--selected app-confidence-label {
      /* Outline badges otherwise inherit muted text on the tinted selection. */
      --text-muted: var(--tpi-text);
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
    /* Dashed frame: the shape, not only the warning color, tells it apart from the selection. */
    .timeline__row--highlighted {
      background: color-mix(in srgb, var(--tpi-warning) 12%, var(--tpi-surface));
      box-shadow: inset 3px 0 0 var(--tpi-warning);
      outline: 2px dashed var(--tpi-warning);
      outline-offset: -2px;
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
      flex-wrap: wrap;
      gap: 0.5rem;
      font-size: 0.75rem;
      color: var(--text-secondary);
    }
    .timeline__meta > span {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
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
      font-weight: 600;
    }
    .timeline__subject {
      font-family: var(--font-mono);
      overflow-wrap: anywhere;
    }
    .timeline__qualifier {
      margin-inline-start: 0.5rem;
      color: var(--text-secondary);
      font-weight: 500;
    }
    .timeline__kind {
      color: var(--text-secondary);
      font-size: var(--fs-small);
    }
    .timeline__labels {
      display: flex;
      gap: 0.5rem;
      align-items: center;
      min-width: 0;
      flex-wrap: wrap;
      row-gap: 0.25rem;
    }
    .timeline__actions {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: flex-end;
      gap: 0.5rem;
    }
    .timeline__help {
      flex: none;
      display: flex;
      align-items: center;
    }
    .timeline__row--narrow:not(.timeline__row--gap) {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      grid-template-rows: minmax(0, 1fr) auto;
      column-gap: 0.5rem;
      row-gap: 0.25rem;
    }
    .timeline__row--narrow .timeline__row-hit {
      grid-column: 1 / -1;
      overflow: hidden;
      font-size: var(--fs-small);
    }
    .timeline__row--narrow .timeline__meta {
      flex-direction: column;
      gap: 0;
      max-width: 100%;
    }
    .timeline__row--narrow .timeline__summary {
      -webkit-line-clamp: 1;
    }
    .timeline__row--narrow .timeline__labels {
      gap: 0.25rem;
    }
    .timeline__row--narrow .timeline__actions {
      grid-column: 1 / -1;
      align-self: center;
    }
    .timeline__skew,
    .timeline__flag,
    .timeline__payload {
      font-size: 0.75rem;
      color: var(--text-secondary);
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
  readonly typeSelections = input<readonly string[]>([]);
  readonly groupSelections = input<readonly EvidenceGroup[]>([]);
  readonly timeRange = input<EvidenceTelemetryRange | null>(null);
  /** Positive-count types from the range-wide projection, independent of filtered pages. */
  readonly availableTypes = input<readonly string[] | null>(null);
  readonly recordedTypes = computed(() =>
    [...new Set(this.availableTypes() ?? this.items().map(item => item.type))].filter(
      type => type !== 'TUTOR_INTERACTION',
    ),
  );

  /** Filters the accumulated pages without discarding the server cursor. */
  readonly groupFilter = computed(() => this.groupSelections()[0] ?? '');
  readonly groupOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      ...EVIDENCE_GROUPS.filter(group =>
        this.recordedTypes().some(type => this.eventGroup(type) === group),
      ).map(value => ({
        value,
        label: this.i18n.t(`evidencePanel.catalog.groups.${value}`),
      })),
    ];
  });
  readonly visibleItems = computed(() => {
    const groups = this.groupSelections();
    const types = this.typeSelections();
    const range = this.timeRange();
    return this.items().filter(
      item =>
        (!groups.length || groups.includes(this.eventGroup(item.type))) &&
        (!types.length || types.includes(item.type)) &&
        (!range ||
          (Date.parse(item.serverTs) >= Date.parse(range.fromTs) &&
            Date.parse(item.serverTs) < Date.parse(range.toTs))),
    );
  });
  private eventGroup(type: string): EvidenceGroup {
    return evidenceEventGroup(type);
  }
  onGroupChange(value: string): void {
    this.emitFilters(value ? EVIDENCE_GROUPS.filter(group => group === value) : [], []);
  }

  hasGroup(value: string): boolean {
    return this.groupSelections().some(group => group === value);
  }
  readonly selectedGroupsLabel = computed(() =>
    this.groupSelections().length > 1
      ? this.i18n.t('evidencePanel.timeline.filters.selectedGroups', {
          count: this.groupSelections().length,
        })
      : this.groupSelections().length
        ? this.groupSelections()
            .map(group => this.i18n.t(`evidencePanel.catalog.groups.${group}`))
            .join(' · ')
        : this.i18n.t('evidencePanel.timeline.filters.allGroups'),
  );
  readonly selectedTypesLabel = computed(() =>
    this.typeSelections().length === 1
      ? this.eventName(this.typeSelections()[0])
      : this.typeSelections().length
        ? this.i18n.t('evidencePanel.timeline.filters.selectedCount', {
            count: this.typeSelections().length,
          })
        : this.i18n.t('evidencePanel.timeline.filters.allTypes'),
  );
  clearGroups(): void {
    this.emitFilters([], []);
  }
  clearTypes(): void {
    this.emitFilters(this.groupSelections(), []);
  }
  toggleGroup(value: string, checked: boolean): void {
    const group = EVIDENCE_GROUPS.find(item => item === value);
    if (!group) return;
    const groups = checked
      ? EVIDENCE_GROUPS.filter(item => item === group || this.groupSelections().includes(item))
      : this.groupSelections().filter(item => item !== group);
    this.emitFilters(
      groups,
      this.typeSelections().filter(type => groups.includes(this.eventGroup(type))),
    );
  }
  toggleType(value: string, checked: boolean): void {
    const types = checked
      ? [...new Set([...this.typeSelections(), value])]
      : this.typeSelections().filter(type => type !== value);
    this.emitFilters(this.groupSelections(), types);
  }
  private emitFilters(groups: readonly EvidenceGroup[], types: readonly string[]): void {
    this.selectedTimelineRow.set(null);
    this.detailClosed.emit();
    this.viewport()?.scrollToIndex(0, 'auto');
    this.filtersChanged.emit({
      type: types.length === 1 ? types[0] : null,
      types,
      groups,
      confidence: this.confidenceFilter(),
    });
  }

  /** Aligns local group/scroll state with a chart query so old local filters cannot hide its rows. */
  showExternalSelection(): void {
    this.selectedTimelineRow.set(null);
    this.viewport()?.scrollToIndex(0, 'auto');
  }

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
  readonly filtersChanged = output<{
    type: string | null;
    confidence: ConfidenceLabel | null;
    types?: readonly string[];
    groups?: readonly EvidenceGroup[];
  }>();

  /** Emitted when the user asks for the next page (scroll or button). */
  readonly loadMore = output<void>();

  /** Emitted when the user retries a failed page. */
  readonly retryPage = output<void>();

  /**
   * Emitted when the professor asks for the detail of a fact (#6437). The
   * container selects the embedded detail and reads the payload on demand; the item
   * carries everything the panel needs to identify the fact.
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

  private readonly detailPane = viewChild<ElementRef<HTMLElement>>('detailPane');
  private detailTrigger: HTMLElement | null = null;

  openDetail(item: TimelineItem): void {
    this.detailTrigger =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const index = this.rows().findIndex(
      row => row.kind === 'item' && row.item.eventId === item.eventId,
    );
    if (index >= 0) this.selectedTimelineRow.set(index);
    this.detailRequested.emit(item);
  }

  closeDetail(): void {
    this.detailClosed.emit();
    requestAnimationFrame(() => {
      const target = this.detailTrigger?.isConnected
        ? this.detailTrigger
        : this.viewport()?.elementRef.nativeElement;
      target?.focus({ preventScroll: true });
      this.detailTrigger = null;
    });
  }

  /** Filter options formatted with the active language. */
  readonly typeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      ...this.recordedTypes()
        .filter(
          type =>
            !this.groupSelections().length ||
            this.groupSelections().includes(this.eventGroup(type)),
        )
        .map(type => ({ value: type, label: this.eventName(type) })),
    ];
  });

  private readonly destroyRef = inject(DestroyRef);

  /** The list column, measured to decide the row layout (see the constructor). */
  private readonly listCol = viewChild<ElementRef<HTMLElement>>('listCol');

  /** Whether the viewport is narrow enough for the wrapping, taller rows. */
  readonly narrow = signal(false);

  /** The marker row currently selected in the horizontal chronology. */
  readonly selectedTimelineRow = signal<number | null>(null);

  /** Responsive width that gives every event dot room to stay individually operable. */
  readonly minChartZoom = 0.5;
  readonly maxChartZoom = 32;
  readonly chartZoom = signal(1);
  readonly chartDragging = signal(false);
  private readonly chartViewportWidth = signal(0);
  private chartDrag: { pointerId: number; x: number; scrollLeft: number } | null = null;
  private readonly pendingChartScroll = signal<number | null>(null);
  readonly timelineTrackWidth = computed(() =>
    Math.ceil(
      Math.max(672, this.eventDots().length * 48, this.chartViewportWidth() - 40) *
        this.chartZoom(),
    ),
  );

  /** Zoom only the visual history, anchored under the pointer or at the viewport center. */
  zoomChart(factor: number, anchor?: number): void {
    const element = this.chartScroll()?.nativeElement;
    if (!element) return;
    const next = Math.max(
      this.minChartZoom,
      Math.min(this.maxChartZoom, this.chartZoom() * factor),
    );
    if (next === this.chartZoom()) return;
    const x = anchor ?? element.clientWidth / 2;
    const position =
      ((this.pendingChartScroll() ?? element.scrollLeft) + x - 20) / this.timelineTrackWidth();
    this.chartZoom.set(next);
    this.pendingChartScroll.set(
      Math.max(
        0,
        Math.min(
          this.timelineTrackWidth() + 40 - element.clientWidth,
          position * this.timelineTrackWidth() + 20 - x,
        ),
      ),
    );
  }

  resetChartZoom(): void {
    this.chartZoom.set(1);
    this.pendingChartScroll.set(0);
  }

  onChartWheel(event: WheelEvent): void {
    // Ordinary wheel scrolling still belongs to the page; Ctrl+wheel also covers trackpad pinch.
    if (!event.ctrlKey || event.deltaY === 0) return;
    event.preventDefault();
    const element = event.currentTarget as HTMLElement;
    this.zoomChart(
      Math.exp(-Math.max(-100, Math.min(100, event.deltaY)) * 0.005),
      event.clientX - element.getBoundingClientRect().left,
    );
  }

  startChartDrag(event: PointerEvent): void {
    if (
      event.button !== 0 ||
      event.pointerType === 'touch' ||
      (event.target as HTMLElement).closest('button')
    )
      return;
    const element = event.currentTarget as HTMLElement;
    event.preventDefault();
    element.focus({ preventScroll: true });
    this.chartDrag = {
      pointerId: event.pointerId,
      x: event.clientX,
      scrollLeft: element.scrollLeft,
    };
    this.chartDragging.set(true);
    element.setPointerCapture(event.pointerId);
  }

  moveChartDrag(event: PointerEvent): void {
    if (!this.chartDragging() || this.chartDrag?.pointerId !== event.pointerId) return;
    (event.currentTarget as HTMLElement).scrollLeft =
      this.chartDrag.scrollLeft + this.chartDrag.x - event.clientX;
  }

  stopChartDrag(event: PointerEvent): void {
    if (this.chartDrag?.pointerId !== event.pointerId) return;
    this.chartDragging.set(false);
    this.chartDrag = null;
    const element = event.currentTarget as HTMLElement;
    if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
  }

  private readonly chartScroll = viewChild<ElementRef<HTMLElement>>('chartScroll');

  updateChartScroll(): void {
    const element = this.chartScroll()?.nativeElement;
    if (!element) return;
    this.chartViewportWidth.set(element.clientWidth);
    const left = this.pendingChartScroll();
    const track = element.firstElementChild;
    // Keep the anchor pending until the actual track has reached its requested width.
    // The ResizeObserver retries when style/layout settles after opening or resizing detail.
    if (
      left !== null &&
      track &&
      Math.abs(track.getBoundingClientRect().width - this.timelineTrackWidth()) <= 1
    ) {
      element.scrollLeft = left;
      this.pendingChartScroll.set(null);
    }
  }

  scrollChart(direction: -1 | 1): void {
    const element = this.chartScroll()?.nativeElement;
    if (!element) return;
    element.scrollBy({
      left: direction * element.clientWidth * 0.8,
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
        ? 'auto'
        : 'smooth',
    });
  }

  onChartKeydown(event: KeyboardEvent): void {
    if (event.target !== event.currentTarget) return;
    if (event.key === '+' || event.key === '=' || event.key === '-') {
      event.preventDefault();
      this.zoomChart(event.key === '-' ? 1 / 1.5 : 1.5);
    } else if (event.key === '0') {
      event.preventDefault();
      this.resetChartZoom();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      this.scrollChart(event.key === 'ArrowLeft' ? -1 : 1);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const element = this.chartScroll()?.nativeElement;
      element?.scrollTo({
        left: event.key === 'Home' ? 0 : element.scrollWidth,
        behavior: 'instant',
      });
    }
  }

  /** Height of one row; the virtual scroll item size and the CSS share it. */
  readonly rowHeight = computed(() => (this.narrow() ? NARROW_ROW_HEIGHT_PX : ROW_HEIGHT_PX));
  readonly viewportContentHeight = computed(
    () => Math.max(1, this.rows().length) * this.rowHeight() + 2,
  );

  /**
   * The rows to render: one per event, with the time-anchored gaps interleaved
   * where their window falls. A HEARTBEAT_GAP reports `fromAt`/`toAt`, so it is
   * anchored between the events around the silence. A SEQ_GAP reports both as
   * null on the current wire, so no event can anchor it: its block is appended
   * after the events instead (DSH-003 requires the block; the read does not
   * expose the per-item sequence number that would interleave it).
   */
  readonly rows = computed<TimelineRow[]>(() => {
    const items = [...this.visibleItems()].sort(
      (first, second) => Date.parse(first.serverTs) - Date.parse(second.serverTs),
    );
    const gaps =
      !this.groupSelections().length || this.groupSelections().includes('quality')
        ? this.gaps()
        : [];
    const anchored = gaps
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
    for (const gap of gaps) {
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
    // Pad sparse histories so their markers and labels do not sit on the chart edges.
    const padding = Math.max(30_000, (end - start) * (times.length <= 2 ? 0.3 : 0.12));
    return {
      start: start - padding,
      end: end + padding,
      span: end - start + padding * 2,
      instant: start === end ? start : null,
    };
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
    if (window.instant !== null) {
      return [
        {
          key: 'instant',
          position: 50,
          label: this.timestamp(new Date(window.instant).toISOString()),
          edge: null,
        },
      ];
    }
    const count = Math.max(
      MAX_CHART_TICKS,
      Math.min(256, Math.floor(this.timelineTrackWidth() / 150)),
    );
    const labels = new Set<string>();
    return Array.from({ length: count + 1 }, (_unused, index) => {
      const time = window.start + (window.span * index) / count;
      return {
        key: `tick-${index}`,
        position: this.chartPosition(time),
        label: formatEvidenceTick(new Date(time).toISOString(), this.i18n.locale()),
        edge: index === 0 ? 'start' : index === count ? 'end' : null,
      };
    }).filter(tick => {
      if (labels.has(tick.label)) return false;
      labels.add(tick.label);
      return true;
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
      .filter(row => Boolean(row.item.sessionId))
      .map(row => ({ sessionId: row.item.sessionId, time: Date.parse(row.item.serverTs) }))
      .filter(entry => Number.isFinite(entry.time));
    const bySession = new Map<string, number[]>();
    for (const entry of positions) {
      const times = bySession.get(entry.sessionId) ?? [];
      times.push(entry.time);
      bySession.set(entry.sessionId, times);
    }
    return [...bySession.entries()].map(([sessionId, times], index) => {
      const from = Math.min(...times);
      const to = Math.max(...times);
      const position = this.chartPosition(from);
      const width = Math.max(14, Math.min(100 - position, this.chartWidth(from, to)));
      return {
        key: `session-${sessionId}`,
        label: this.i18n.t('evidencePanel.summary.sessionNumber', { number: index + 1 }),
        position: Math.min(position, 100 - width),
        width,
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

  readonly iconLegend = computed(() => {
    this.i18n.lang();
    return EVIDENCE_GROUPS.map(group => ({
      group,
      icon: TIMELINE_GROUP_ICONS[group],
      name: this.i18n.t(`evidencePanel.catalog.groups.${group}`),
    }));
  });

  /** Each event uses its catalog group's icon; its accessible name retains the event type. */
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
          serverTs: row.item.serverTs,
          rowIndex,
          position: this.chartPosition(time),
          label: String(rowIndex + 1),
          confidence: row.item.confidence,
          name: this.eventName(row.item.type),
          icon: TIMELINE_GROUP_ICONS[this.eventGroup(row.item.type)],
          selected: this.selectedTimelineRow() === rowIndex,
          highlighted: this.isRowHighlighted(row.item.eventId),
          ariaLabel: `${this.rowLabel(row)} · ${this.timestamp(row.item.serverTs)}`,
        };
      })
      .filter(dot => Number.isFinite(dot.position)),
  );

  /** Dense instants share one navigable marker; every event remains in the list. */
  readonly chartMarkers = computed(() => {
    const markers: (ReturnType<typeof this.eventDots>[number] & { count: number })[] = [];
    const distance = (48 / this.timelineTrackWidth()) * 100;
    for (const dot of this.eventDots()) {
      const previous = markers[markers.length - 1];
      if (previous && dot.position - previous.position < distance) {
        previous.count += 1;
        previous.selected ||= dot.selected;
        previous.highlighted ||= dot.highlighted;
        previous.ariaLabel = this.i18n.t('evidencePanel.timeline.clusterLabel', {
          count: previous.count,
          timestamp: this.timestamp(previous.serverTs),
        });
      } else {
        markers.push({ ...dot, count: 1 });
      }
    }
    return markers;
  });

  /** The loaded-count message, distinct while a page is loading or when finished. */
  readonly loadedMessage = computed(() => {
    this.i18n.lang();
    const count = this.items().length;
    if (this.groupFilter()) {
      return this.i18n.t('evidencePanel.timeline.loaded.filtered', {
        visible: this.visibleItems().length,
        count,
      });
    }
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
            status: evidenceValueText(this.i18n, 'gap', gap.status),
          })
        : this.i18n.t('evidencePanel.gaps.row.sequence', {
            from: gap.from,
            to: gap.to,
            status: evidenceValueText(this.i18n, 'gap', gap.status),
          });
    }
    const subject = row.item.preview?.subject;
    const name = subject
      ? `${subject} · ${this.eventName(row.item.type)}`
      : this.eventName(row.item.type);
    return `${name} · ${this.confidenceName(row.item.confidence)}`;
  }

  /**
   * The primary name of a row: the subject of the fact when the record carries one
   * (a path, a command, a ref), or the event type when it does not.
   * @param item the timeline item
   * @returns the name to show on the summary line
   */
  rowSubject(item: TimelineItem): string {
    return item.preview?.subject ?? this.eventName(item.type);
  }

  /**
   * The counts that tell two facts of the same subject apart on the summary line,
   * or an empty string when the record carries none.
   * @param item the timeline item
   * @returns the qualifier text
   */
  rowQualifier(item: TimelineItem): string {
    const preview = item.preview;
    if (!preview) {
      return '';
    }
    this.i18n.lang();
    const parts: string[] = [];
    if (preview.detail) {
      parts.push(evidencePreviewDetailText(this.i18n, preview.detail));
    }
    const changed = this.changedLines(preview.addedLines, preview.removedLines);
    if (changed) {
      parts.push(changed);
    }
    if (preview.lines !== null && preview.lines !== undefined) {
      parts.push(
        this.i18n.t(
          preview.lines === 1
            ? 'evidencePanel.timeline.preview.linesOne'
            : 'evidencePanel.timeline.preview.linesMany',
          { count: preview.lines },
        ),
      );
    }
    if (preview.bytes !== null && preview.bytes !== undefined) {
      parts.push(this.i18n.t('evidencePanel.timeline.preview.bytes', { count: preview.bytes }));
    }
    if (preview.applied === true) {
      parts.push(this.i18n.t('evidencePanel.timeline.preview.applied'));
    }
    return parts.join(' · ');
  }

  /**
   * The added / removed line counts of a preview, or an empty string when it has none.
   * @param added lines added
   * @param removed lines removed
   * @returns the localized counts
   */
  private changedLines(
    added: number | null | undefined,
    removed: number | null | undefined,
  ): string {
    if (added === null && removed === null) {
      return '';
    }
    if (added === undefined && removed === undefined) {
      return '';
    }
    this.i18n.lang();
    return this.i18n.t('evidencePanel.detail.values.linesChanged', {
      added: added ?? 0,
      removed: removed ?? 0,
    });
  }

  eventName(type: string): string {
    return evidenceEventText(this.i18n, type);
  }

  eventGroupName(type: string): string {
    this.i18n.lang();
    return this.i18n.t(`evidencePanel.catalog.groups.${this.eventGroup(type)}`);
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

  /**
   * Localized confidence label for each event's accessible description.
   * @param label the confidence label
   * @returns the label text
   */
  confidenceName(label: ConfidenceLabel | null): string {
    if (!label) return this.i18n.t('evidencePanel.dashboard.notSigned');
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
    afterRenderEffect(() => this.updateChartScroll());
    effect(onCleanup => {
      const item = this.selectedItem();
      const pane = this.detailPane()?.nativeElement;
      if (!item || !pane) return;
      const frame = requestAnimationFrame(() => {
        const body = pane.querySelector('.timeline__detail-body');
        if (body) body.scrollTop = 0;
        pane.focus({ preventScroll: true });
        if (window.matchMedia?.('(max-width: 68rem)')?.matches)
          pane.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      });
      onCleanup(() => cancelAnimationFrame(frame));
    });
    effect(onCleanup => {
      const element = this.chartScroll()?.nativeElement;
      this.timelineTrackWidth();
      if (!element) return;
      const frame = requestAnimationFrame(() => this.updateChartScroll());
      const observer =
        typeof ResizeObserver === 'undefined'
          ? null
          : new ResizeObserver(() => this.updateChartScroll());
      observer?.observe(element);
      if (element.firstElementChild) observer?.observe(element.firstElementChild);
      onCleanup(() => {
        cancelAnimationFrame(frame);
        observer?.disconnect();
      });
    });
    // Local group filters can change the CSS height without resizing the window.
    // Re-measure after layout so CDK does not retain a stale rendered range.
    effect(onCleanup => {
      this.viewportContentHeight();
      const viewport = this.viewport();
      if (!viewport) return;
      const frame = requestAnimationFrame(() => viewport.checkViewportSize());
      onCleanup(() => cancelAnimationFrame(frame));
    });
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
      const rows = this.rows();
      if (!target || this.items().length === 0) {
        return;
      }
      const index = rows.findIndex(row => row.kind === 'item' && row.item.eventId === target);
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
    const remaining = this.rows().length - index;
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
    this.emitFilters(this.groupSelections(), value ? [value] : []);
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
      this.openDetail(item);
    }
  }
}
