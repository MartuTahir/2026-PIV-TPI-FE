import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericChartPoint,
  GenericEmptyState,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { BlockState } from '../../../../core/utils/block-state';
import {
  DashboardAccessibleChartComponent,
  DashboardAccessibleChartTableData,
  DashboardChartView,
} from '../../../dashboard/ui/dashboard-accessible-chart/dashboard-accessible-chart.component';
import { formatGeneratedAt } from '../../data-access/cohort-dashboard.view';
import { RoadmapXpTimeline } from '../../data-access/cohort-progress.models';
import { XpTimelineView, toXpTimelineView } from '../../data-access/cohort-progress.view';
import {
  XpPeriodUnit,
  buildPeriodUnitOptions,
  buildTargetOptions,
  transformTimelineForPeriod,
} from '../../data-access/cohort-xp-filter';
import { formatDayText, dayInStudentZone } from '../../data-access/cohort-xp-weeks';
import { CohortSummarySectionComponent } from '../cohort-summary-section/cohort-summary-section.component';

/** Prefix of the texts of this block in the dictionaries. */
const KEYS = 'dashboards.course.summary.xp';

/** Height of the chart in pixels: enough to read twelve weeks without crowding a phone. */
const CHART_HEIGHT = 280;

/**
 * The weekly XP of the cohort, in a closed section whose summary line names the weeks it covers.
 * Opened, it shows a chart that always comes with the same data in a table; the chart is drawn
 * after the first opening, so it is measured on a visible box and its accessible view state is
 * preserved when the section is closed again. It is presentational: the
 * page decides when to read and in what state the request is, and a failed read replaces the
 * section with an error, so it is on screen and not behind a closed section. The series is a flow
 * per ISO week, not accumulated XP, and it does not filter the rest of the summary. When Roadmap
 * hides the weeks (no data, or a sample too small) the section says so; it never draws zeros that
 * Roadmap did not send.
 */
@Component({
  selector: 'app-cohort-xp-timeline',
  imports: [
    CohortSummarySectionComponent,
    DashboardAccessibleChartComponent,
    ErrorStateComponent,
    GenericEmptyState,
    GenericSelect,
    GenericSkeleton,
    TPipe,
  ],
  templateUrl: './cohort-xp-timeline.component.html',
  styleUrl: './cohort-xp-timeline.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortXpTimelineComponent {
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);

  /** How the request of the series is doing. */
  readonly state = input.required<BlockState>();
  /** The series; only read while `state` is `ready`. */
  readonly timeline = input<RoadmapXpTimeline>();
  /** The request was refused (403): there is nothing to retry. */
  readonly forbidden = input(false);
  /** Name of the student the series belongs to; `null` for the whole cohort. */
  readonly student = input<string | null>(null);
  /**
   * The series is the reader's own ("Mi progreso"): the texts speak to them in the second person
   * instead of naming them, and nothing mentions the student picked in a cohort.
   */
  readonly own = input(false);
  /** Whether the section is open when it first draws; it stays closed by default. */
  readonly startOpen = input(false);
  /** Whether to show dynamic period/date filters (e.g. for student progress). */
  readonly showFilters = input(false);
  /** Optional cohort start date for bounding past filter options. */
  readonly cohortStartDate = input<string | undefined>(undefined);
  readonly retry = output<void>();
  readonly filterRangeChange = output<{ unit: XpPeriodUnit; target: string }>();

  /** Dynamic filter period unit: week, month, year. */
  readonly periodUnit = signal<XpPeriodUnit>('week');
  /** Dynamic filter target: selected year, month or week monday. */
  readonly selectedTarget = signal<string>('');

  protected readonly unitOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return buildPeriodUnitOptions(this.i18n);
  });

  protected readonly targetOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const today = dayInStudentZone();
    return buildTargetOptions(this.periodUnit(), today, this.cohortStartDate(), this.i18n);
  });

  /**
   * Initializes the selected target with the first option when options are ready
   * and selectedTarget is empty or no longer valid.
   */
  readonly initSelectedTarget = effect(() => {
    if (this.showFilters()) {
      const opts = this.targetOptions();
      const current = this.selectedTarget();
      if (opts.length > 0 && (!current || !opts.some(o => o.value === current))) {
        this.selectedTarget.set(opts[0].value);
      }
    }
  });

  protected onUnitChange(unit: string): void {
    const validUnit = unit as XpPeriodUnit;
    this.periodUnit.set(validUnit);
    const opts = this.targetOptions();
    if (opts.length > 0) {
      this.selectedTarget.set(opts[0].value);
      this.filterRangeChange.emit({ unit: validUnit, target: opts[0].value });
    }
  }

  protected onTargetChange(target: string): void {
    this.selectedTarget.set(target);
    this.filterRangeChange.emit({ unit: this.periodUnit(), target });
  }

  /** The title names the student, so the series is never taken for the one of the cohort. */
  protected readonly title = computed<string>(() => {
    this.i18n.lang();
    if (this.own()) {
      if (this.showFilters()) {
        const u = this.periodUnit();
        if (u === 'year') return this.i18n.t(`${KEYS}.own.titleYear`);
        if (u === 'month') return this.i18n.t(`${KEYS}.own.titleMonth`);
        return this.i18n.t(`${KEYS}.own.titleWeek`);
      }
      return this.i18n.t(`${KEYS}.own.title`);
    }
    const student = this.student();
    return student
      ? this.i18n.t(`${KEYS}.studentTitle`, { name: student })
      : this.i18n.t(`${KEYS}.title`);
  });

  protected readonly chartHeight = CHART_HEIGHT;

  /**
   * Allowed views: default to bar and table, but pages (like student progress) can restrict views.
   */
  readonly allowedViews = input<readonly DashboardChartView[]>(['bar', 'table']);
  readonly chartType = input<'bar' | 'line' | 'donut' | 'bar-horizontal'>('bar');

  protected readonly view = computed<XpTimelineView | null>(() => {
    const timeline = this.timeline();
    return timeline ? toXpTimelineView(timeline, this.i18n.locale()) : null;
  });

  /** Reason the series is empty, as the key of the empty state; `null` while it is drawn. */
  protected readonly emptyKey = computed<string | null>(() => {
    const view = this.view();
    return view && view.kind !== 'ready' ? view.kind : null;
  });

  /**
   * The chart scale starts at 0, so a week with negative XP (a correction of one student) is drawn
   * at 0; the table keeps the real value and the caption says so.
   */
  protected readonly chartData = computed<GenericChartPoint[]>(() => {
    const timeline = this.timeline();
    if (this.showFilters() && timeline?.status === 'AVAILABLE') {
      const transformed = transformTimelineForPeriod(
        timeline,
        this.periodUnit(),
        this.selectedTarget(),
        this.i18n,
        this.i18n.locale(),
      );
      if (transformed.length > 0) {
        return transformed.map(pt => ({ label: pt.label, value: Math.max(0, pt.xp) }));
      }
    }
    const view = this.view();
    return view?.kind === 'ready'
      ? view.rows.map(row => ({ label: row.label, value: Math.max(0, row.xp) }))
      : [];
  });

  /** Whether a week lost XP, which the chart cannot draw below 0. */
  private readonly hasNegativeWeek = computed<boolean>(() => {
    const view = this.view();
    return view?.kind === 'ready' && view.rows.some(row => row.xp < 0);
  });

  /** The same weeks as the chart, with the week range and the active students beside the XP. */
  protected readonly tableData = computed<DashboardAccessibleChartTableData | null>(() => {
    const view = this.view();
    if (view?.kind !== 'ready') {
      return null;
    }
    const columns: GenericTableColumn[] = [
      { key: 'week', header: this.i18n.t(`${KEYS}.weekColumn`) },
      { key: 'xp', header: this.i18n.t(`${KEYS}.xpColumn`), align: 'right' },
    ];
    // One student has no active students to count.
    if (!this.student()) {
      columns.push({ key: 'active', header: this.i18n.t(`${KEYS}.activeColumn`), align: 'right' });
    }
    const rows: GenericTableRow[] = view.rows.map(row => ({
      week: this.i18n.t(`${KEYS}.weekLabel`, { week: row.week, range: row.rangeText }),
      xp: this.regionalFormat.number(row.xp),
      active:
        row.activeStudents === null
          ? this.i18n.t(`${KEYS}.notAvailable`)
          : this.regionalFormat.number(row.activeStudents),
    }));
    return { columns, rows };
  });

  protected readonly valueFormat = computed<(value: number) => string>(() => {
    return (value: number): string => `${this.regionalFormat.number(value)} exp`;
  });

  /** The period the series covers, written so nobody takes it for a filter of the whole tab. */
  protected readonly periodParams = computed<{ weeks: number; to: string } | null>(() => {
    const timeline = this.timeline();
    if (this.showFilters() && timeline?.status === 'AVAILABLE') {
      return { weeks: 1, to: formatDayText(timeline.to, this.i18n.locale()) };
    }
    const view = this.view();
    if (!timeline || view?.kind !== 'ready') {
      return null;
    }
    return { weeks: view.rows.length, to: formatDayText(timeline.to, this.i18n.locale()) };
  });

  protected readonly caption = computed<string>(() => {
    const params = this.periodParams();
    const student = this.student();
    if (!params) {
      return '';
    }
    if (this.own() && this.showFilters()) {
      const u = this.periodUnit();
      const targetOpt = this.targetOptions().find(o => o.value === this.selectedTarget());
      const label = targetOpt ? targetOpt.label : this.selectedTarget();
      if (u === 'year') {
        return this.i18n.t(`${KEYS}.own.yearCaption`, { label });
      }
      if (u === 'month') {
        return this.i18n.t(`${KEYS}.own.monthCaption`, { label });
      }
      return this.i18n.t(`${KEYS}.own.weekCaption`, { label });
    }
    const caption = this.own()
      ? this.i18n.t(`${KEYS}.own.caption`, params)
      : student
        ? this.i18n.t(`${KEYS}.studentCaption`, { ...params, name: student })
        : this.i18n.t(`${KEYS}.caption`, params);
    return this.hasNegativeWeek() ? `${caption}. ${this.i18n.t(`${KEYS}.negativeNote`)}` : caption;
  });

  protected readonly generatedAt = computed<string>(() =>
    formatGeneratedAt(this.timeline()?.generatedAt, this.regionalFormat),
  );

  /** Key of the line above the chart: the cohort one says it does not filter the rest of the tab. */
  protected readonly periodKey = computed<string>(() =>
    this.own() ? `${KEYS}.own.period` : `${KEYS}.period`,
  );

  /** Key of the explanation of an empty series; the own one speaks to the reader. */
  protected emptyDescriptionKey(reason: string): string {
    return this.own() && reason === 'noData'
      ? `${KEYS}.own.noData.description`
      : `${KEYS}.${reason}.description`;
  }

  /** Whether the section is open: closed unless `startOpen`, then whatever the reader chose. */
  protected readonly open = linkedSignal<boolean>(() => this.startOpen());

  /** Keep the chart mounted after the first opening so closing the section does not reset it. */
  protected readonly hasBeenOpened = signal(false);

  /** Active custom tooltip data: position and formatted text ("24 Nov - 1500 exp"). */
  protected readonly activeTooltip = signal<{ x: number; y: number; text: string } | null>(null);

  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly rememberFirstOpening = effect(() => {
    if (this.open()) {
      this.hasBeenOpened.set(true);
    }
  });

  /**
   * Effect that sets up custom tooltip listeners and fixes SVG titles and aspect ratio
   * without modifying the upstream UI Kit components.
   */
  readonly setupChartEnhancements = effect(onCleanup => {
    if (!this.hasBeenOpened()) {
      return;
    }

    const host: HTMLElement = this.elementRef.nativeElement;
    let removeListeners: (() => void) | null = null;

    const timeoutId: ReturnType<typeof setTimeout> = setTimeout(() => {
      const svg = host.querySelector<SVGElement>('.tpi-chart svg');
      if (svg) {
        svg.setAttribute('preserveAspectRatio', 'none');
      }

      const bars = host.querySelectorAll<SVGRectElement>('.tpi-chart-bar');
      const valueTexts = host.querySelectorAll<SVGTextElement>('.tpi-chart-value');
      const chartPoints = this.chartData();
      const cleanups: (() => void)[] = [];

      bars.forEach((bar: SVGRectElement, index: number): void => {
        const point = chartPoints[index];
        const formattedXp = point ? this.regionalFormat.number(point.value) : '';
        const customText = point ? `${point.label} - ${formattedXp} exp` : '';

        // Increase separation between bars by slimming width to 50% and recentering
        const originalWidth = parseFloat(bar.getAttribute('width') ?? '0');
        const originalX = parseFloat(bar.getAttribute('x') ?? '0');
        if (originalWidth > 0) {
          const newWidth = originalWidth * 0.5;
          const deltaX = (originalWidth - newWidth) / 2;
          const newX = originalX + deltaX;
          bar.setAttribute('width', newWidth.toFixed(2));
          bar.setAttribute('x', newX.toFixed(2));
          bar.setAttribute('rx', '3');

          // Ensure the value text displays ONLY the number and is exactly centered and above the bar
          const valEl = valueTexts[index];
          if (valEl) {
            const centerX = newX + newWidth / 2;
            valEl.setAttribute('x', centerX.toFixed(2));
            if (formattedXp) {
              valEl.textContent = formattedXp;
            }
          }
        }

        // Remove native SVG title so the browser does not show the default unformatted tooltip
        const titleEl = bar.querySelector<SVGTitleElement>('title');
        if (titleEl) {
          titleEl.remove();
        }

        const onMouseEnter = (e: MouseEvent): void => {
          const wrapper = host.querySelector<HTMLElement>('.chart-wrapper');
          if (!wrapper || !customText) return;
          const rect = wrapper.getBoundingClientRect();
          this.activeTooltip.set({
            x: e.clientX - rect.left,
            y: e.clientY - rect.top - 36,
            text: customText,
          });
        };

        const onMouseMove = (e: MouseEvent): void => {
          const wrapper = host.querySelector<HTMLElement>('.chart-wrapper');
          if (!wrapper || !customText) return;
          const rect = wrapper.getBoundingClientRect();
          this.activeTooltip.set({
            x: e.clientX - rect.left,
            y: e.clientY - rect.top - 36,
            text: customText,
          });
        };

        const onMouseLeave = (): void => {
          this.activeTooltip.set(null);
        };

        bar.addEventListener('mouseenter', onMouseEnter);
        bar.addEventListener('mousemove', onMouseMove);
        bar.addEventListener('mouseleave', onMouseLeave);

        cleanups.push(() => {
          bar.removeEventListener('mouseenter', onMouseEnter);
          bar.removeEventListener('mousemove', onMouseMove);
          bar.removeEventListener('mouseleave', onMouseLeave);
        });
      });

      removeListeners = (): void => cleanups.forEach(c => c());
    }, 150);

    onCleanup(() => {
      clearTimeout(timeoutId);
      if (removeListeners) {
        removeListeners();
      }
    });
  });

  /** The line under the title while the section is closed: the weeks, or why there are none. */
  protected readonly summary = computed<string>(() => {
    this.i18n.lang();
    const period = this.periodParams();
    if (period) {
      return this.i18n.t(`${KEYS}.summary`, period);
    }
    const reason = this.emptyKey();
    return reason
      ? this.i18n.t(`${KEYS}.${reason}.title`)
      : this.i18n.t('dashboards.course.summary.sectionLoading');
  });
}
