import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericChartPoint,
  GenericStat,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { DashboardAccessibleChartComponent } from '../../../../../dashboard/ui/dashboard-accessible-chart/dashboard-accessible-chart.component';

import {
  InsightStatus,
  WeekRowView,
  WeeklyFigureKey,
  lastFullWeeks,
  lastWeekParticipation,
  toWeeklyChartPoints,
  toWeeklyFigures,
  weeklyChartCaption,
  weeklyChartName,
} from '../../data-access/course-insights';
import { StaffHintComponent } from '../../../../../../core/ui/help-hint/staff-hint.component';
import { TeacherPanelInsightBlockComponent } from '../insight-block/insight-block.component';

/** Dictionary prefix of the block. */
const KEY = 'admin.teacherPanel.insights.weekly';

/**
 * Height in pixels of the line and of the other views of it: the kit draws the line about this
 * tall, so the horizontal bars and the table of the twelve weeks keep to it and scroll inside it
 * instead of pushing down the blocks under them when the view changes.
 */
const WEEKLY_CHART_HEIGHT = 292;

/** Fill of the students who took part: the accent the kit draws its series with, like the line. */
const ACTIVE_COLOR = 'var(--accent-primary-fill)';

/** Fill of the students who did not take part: a neutral of the theme, no tone of severity. */
const INACTIVE_COLOR = 'var(--text-muted)';

/** One card of the last full week: a figure, how it moved and what it means. */
interface FigureCard {
  key: WeeklyFigureKey;
  label: string;
  /** The figure, or the "no data" text. */
  value: string;
  /** How it moved against the full week before; empty when it cannot be compared. */
  change: string;
  /** What the figure means, in one sentence: the tooltip of the help button. */
  help: string;
  /** Accessible name of the help button, which names the card. */
  helpLabel: string;
}

/** The donut of the last full week: its slices and its caption. */
interface ParticipationDonut {
  slices: GenericChartPoint[];
  caption: string;
}

/**
 * "Weekly participation". With data it has no card around it, like the summary of the course
 * above: three loose cards with the figures of the last full week (active students, attempts and
 * resolution pace), each against the full week before, and beside them two charts with nothing
 * around them either, each with the view selector of the dashboards (the drawing, other drawings
 * of the same data and an accessible table). A line with the active students of every week, each
 * under a short label, and a donut with how much of the course took part in the last full week:
 * who had activity and who had not, the course in its centre. The donut needs the size of the
 * course, which the page knows; without it, or without a full week, the line takes its room.
 *
 * Which week the cards are about is the name of their list; it is not written on the page. A
 * week the period only holds a part of is drawn and labelled like the others (only the name the
 * line is announced with says it is partial) and is never the week of the cards nor of the donut.
 * Without data (loading, empty, denied, failed) the block is one card as wide as the row that
 * says so.
 */
@Component({
  selector: 'app-teacher-panel-weekly-participation',
  imports: [
    DashboardAccessibleChartComponent,
    GenericStat,
    StaffHintComponent,
    TeacherPanelInsightBlockComponent,
    TPipe,
  ],
  templateUrl: './weekly-participation.component.html',
  styleUrl: './weekly-participation.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherPanelWeeklyParticipationComponent {
  private readonly i18n = inject(I18nPort);

  /** Whether the block has data to draw, or why it has none. */
  readonly status = input.required<InsightStatus>();

  /** Weeks of the period, oldest first. */
  readonly weeks = input<readonly WeekRowView[]>([]);

  /**
   * Students of the course, as the panel lists them: what the active students of a week are a
   * part of. Null when it is not known, and then the donut is not drawn.
   */
  readonly totalStudents = input<number | null>(null);

  /** The teacher asked to read the block again after a failure. */
  readonly retry = output<void>();

  protected readonly chartHeight = WEEKLY_CHART_HEIGHT;

  protected readonly points = computed(() => toWeeklyChartPoints(this.weeks()));

  /** Visible caption of the line: what it draws and the days it goes from and to, year included. */
  protected readonly chartCaption = computed(() => {
    this.i18n.lang();
    return weeklyChartCaption(this.weeks(), this.i18n.t(`${KEY}.chartCaption`));
  });

  /**
   * The table of the line: every week by its full date, a partial one said in words, with its
   * active students. The short labels of the drawing cannot say the year nor which week is partial.
   */
  protected readonly weekTable = computed<{
    columns: GenericTableColumn[];
    rows: GenericTableRow[];
  }>(() => {
    this.i18n.lang();
    return {
      columns: [
        { key: 'week', header: this.i18n.t(`${KEY}.weekColumn`) },
        { key: 'active', header: this.i18n.t(`${KEY}.cards.activeStudents`), align: 'right' },
      ],
      rows: this.weeks().flatMap(week =>
        week.activeStudents === null
          ? []
          : [
              {
                week: week.partial
                  ? this.i18n.t(`${KEY}.chartPartial`, { date: week.label })
                  : week.label,
                active: week.activeStudents,
              },
            ],
      ),
    };
  });

  /** The line as it is announced: every week by its full date, a partial one said in words. */
  protected readonly chartName = computed(() => {
    this.i18n.lang();
    return weeklyChartName(this.weeks(), this.i18n.t(`${KEY}.chartCaption`), this.i18n);
  });

  /**
   * The donut of the last full week, or null when the share cannot be told (the size of the
   * course is unknown, or the period holds no full week with its active students).
   */
  protected readonly participation = computed<ParticipationDonut | null>(() => {
    this.i18n.lang();
    const share = lastWeekParticipation(this.weeks(), this.totalStudents());
    if (share === null) {
      return null;
    }
    return {
      slices: [
        {
          label: this.i18n.t(`${KEY}.participation.active`),
          value: share.active,
          color: ACTIVE_COLOR,
        },
        {
          label: this.i18n.t(`${KEY}.participation.inactive`),
          value: share.inactive,
          color: INACTIVE_COLOR,
        },
      ],
      caption: this.i18n.t(`${KEY}.participation.caption`, { date: share.week.label }),
    };
  });

  /**
   * Accessible name of the list of cards: that they are about the last full week, and which one
   * when the period holds one. It is not written on the page.
   */
  protected readonly lastWeekName = computed(() => {
    this.i18n.lang();
    const title = this.i18n.t(`${KEY}.lastWeekTitle`);
    const { last } = lastFullWeeks(this.weeks());
    return last ? `${title}: ${this.i18n.t(`${KEY}.weekOf`, { date: last.label })}` : title;
  });

  /** The cards of the last full week, in the order they are read. */
  protected readonly figures = computed<FigureCard[]>(() => {
    this.i18n.lang();
    return toWeeklyFigures(this.weeks(), this.i18n).map(figure => {
      const label = this.i18n.t(`${KEY}.cards.${figure.key}`);
      return {
        ...figure,
        label,
        help: this.i18n.t(`${KEY}.help.${figure.key}`),
        helpLabel: this.i18n.t('admin.teacherPanel.summary.helpLabel', { card: label }),
      };
    });
  });
}
