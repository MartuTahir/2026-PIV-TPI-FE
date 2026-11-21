import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericAvatar,
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCoinDelta,
  GenericEmptyState,
  GenericIcon,
  GenericItemIcon,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSkeleton,
  GenericStackedBar,
  GenericTimeChart,
  StackedBarSegment,
} from '@2026-p4-fe/ui';

import { PLATFORM_TIME_ZONE } from '../../../../core/format/platform-time-zone';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  CASINO_PERIODS,
  CasinoPeriod,
  balanceChartOptions,
  pointLabel,
  roundsPerSession,
  summarySentence,
} from '../../data-access/casino-bank-period';
import { coinAmount, plainNumber } from '../../data-access/casino-room-display';
import {
  CasinoBalancePoint,
  CasinoBank,
  CasinoStudentNet,
  CasinoSummary,
} from '../../data-access/casino.models';

/** How many students each list shows (the backend sends up to five). */
const TOP_STUDENTS = 3;

/** A student of the "won most" or "lost most" list, with the name to show. */
interface RankedStudent {
  readonly id: string;
  readonly name: string;
  readonly net: number;
}

/**
 * The "Banca y resumen" tab of the staff game room page: the bank of the course (what is available,
 * its refill and the caps per student, with its two actions), how its balance moved in a period
 * with the totals of that period, and the students who won and lost the most.
 *
 * Presentational: the page reads the data and runs the actions.
 */
@Component({
  selector: 'app-casino-bank-summary',
  imports: [
    GenericAvatar,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCoinDelta,
    GenericEmptyState,
    GenericIcon,
    GenericItemIcon,
    GenericSegmented,
    GenericSkeleton,
    GenericStackedBar,
    GenericTimeChart,
    TPipe,
  ],
  templateUrl: './casino-bank-summary.component.html',
  styleUrl: './casino-bank-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoBankSummaryComponent {
  private readonly i18n = inject(I18nPort);

  /** The bank, once it arrived. */
  readonly bank = input<CasinoBank | undefined>(undefined);
  /** The course has no bank yet (`casino-bank-not-configured`). */
  readonly bankMissing = input(false);
  /** The bank could not be read. */
  readonly bankFailed = input(false);
  /** A published room the available coins no longer cover: the bar turns red. */
  readonly bankShort = input(false);

  readonly period = input.required<CasinoPeriod>();
  readonly summary = input<CasinoSummary | undefined>(undefined);
  readonly summaryFailed = input(false);
  readonly points = input<readonly CasinoBalancePoint[] | undefined>(undefined);
  readonly pointsFailed = input(false);
  /** Names of the students of the course by user id; a missing one reads as an unnamed student. */
  readonly names = input<ReadonlyMap<string, string>>(new Map());

  readonly periodChange = output<CasinoPeriod>();
  readonly configure = output<void>();
  readonly topUp = output<void>();
  readonly retryBank = output<void>();
  readonly retrySummary = output<void>();

  protected readonly periodOptions = computed((): GenericSegmentedOption[] => {
    this.i18n.lang();
    return CASINO_PERIODS.map(value => ({
      value,
      label: this.i18n.t(`casino.bankTab.periods.${value}`),
    }));
  });

  // Bank
  protected readonly refillBadge = computed(() => {
    this.i18n.lang();
    const bank = this.bank();
    if (!bank) return '';
    return this.i18n.t(
      bank.refillPeriod === 'WEEK' ? 'casino.bankTab.refillsMondays' : 'casino.bankTab.noRefill',
    );
  });

  protected readonly available = computed(() => {
    const bank = this.bank();
    return bank ? plainNumber(this.i18n, bank.bankAvailable) : '';
  });

  protected readonly segments = computed((): StackedBarSegment[] => {
    this.i18n.lang();
    const bank = this.bank();
    if (!bank) return [];
    return [
      {
        id: 'available',
        label: this.i18n.t('casino.bankTab.available'),
        value: Math.max(0, bank.bankAvailable),
        tone: this.bankShort() ? 'danger' : 'success',
      },
      {
        id: 'reserved',
        label: this.i18n.t('casino.bankTab.reserved'),
        value: Math.max(0, bank.bankReserved),
        tone: 'gold',
      },
    ];
  });

  protected readonly scale = computed(() => {
    const bank = this.bank();
    return bank ? Math.max(1, bank.bankBudget, bank.bankBalance) : 1;
  });

  protected readonly figures = computed(() => {
    this.i18n.lang();
    const bank = this.bank();
    if (!bank) return [];
    const num = (value: number): string => plainNumber(this.i18n, value);
    return [
      { label: this.i18n.t('casino.bankTab.available'), value: num(bank.bankAvailable) },
      { label: this.i18n.t('casino.bankTab.reserved'), value: num(bank.bankReserved) },
      { label: this.i18n.t('casino.bankTab.budget'), value: num(bank.bankBudget) },
    ];
  });

  protected readonly refillText = computed(() => {
    this.i18n.lang();
    const bank = this.bank();
    if (!bank) return '';
    if (bank.refillPeriod !== 'WEEK') return this.i18n.t('casino.bank.refillCohort');
    const weekly = this.i18n.t('casino.bank.refillWeek');
    if (!bank.lastRefillAt) return weekly;
    const last = new Intl.DateTimeFormat(this.i18n.locale(), {
      timeZone: PLATFORM_TIME_ZONE,
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
    }).format(new Date(bank.lastRefillAt));
    return this.i18n.t('casino.bankTab.lastRefill', { weekly, last: last.replace(',', '') });
  });

  protected readonly capsText = computed(() => {
    this.i18n.lang();
    const bank = this.bank();
    if (!bank) return '';
    const day = bank.maxNetWinDay ?? null;
    const week = bank.maxNetWinWeek ?? null;
    const num = (value: number): string => plainNumber(this.i18n, value);
    if (day !== null && week !== null) {
      return this.i18n.t('casino.bankTab.caps.both', { day: num(day), week: num(week) });
    }
    if (day !== null) return this.i18n.t('casino.bankTab.caps.day', { day: num(day) });
    if (week !== null) return this.i18n.t('casino.bankTab.caps.week', { week: num(week) });
    return this.i18n.t('casino.bankTab.caps.none');
  });

  // Movement
  protected readonly axis = computed(() => {
    const period = this.period();
    const locale = this.i18n.locale();
    return (this.points() ?? []).map(point => pointLabel(point, period, locale));
  });

  protected readonly chartOptions = computed(() => {
    this.i18n.lang();
    const points = this.points() ?? [];
    return balanceChartOptions(points, this.axis(), this.bank()?.bankBudget ?? null, {
      balance: this.i18n.t('casino.bankTab.balance'),
      budget: this.i18n.t('casino.bankTab.budget'),
      coins: value => coinAmount(this.i18n, value),
    });
  });

  /** "Saldo hoy: 4.485 → 4.620 monedas", also the description of the chart. */
  protected readonly chartCaption = computed(() => {
    this.i18n.lang();
    const points = this.points() ?? [];
    if (points.length === 0) return '';
    return this.i18n.t('casino.bankTab.chartCaption', {
      when: this.i18n.t(`casino.bankTab.when.${this.period()}`),
      first: plainNumber(this.i18n, points[0].balance),
      last: coinAmount(this.i18n, points[points.length - 1].balance),
    });
  });

  protected readonly stats = computed(() => {
    this.i18n.lang();
    const summary = this.summary();
    if (!summary) return [];
    const num = (value: number): string => plainNumber(this.i18n, value);
    const net = summary.totalPayouts - summary.totalBuyIns;
    const perSession = roundsPerSession(summary);
    return [
      {
        label: this.i18n.t('casino.bankTab.stats.in'),
        value: num(summary.totalBuyIns),
        hint: this.i18n.t('casino.bankTab.stats.inHint'),
        coin: true,
      },
      {
        label: this.i18n.t('casino.bankTab.stats.out'),
        value: num(summary.totalPayouts),
        hint: this.i18n.t('casino.bankTab.stats.outHint'),
        coin: true,
      },
      {
        label: this.i18n.t('casino.bankTab.stats.result'),
        value: `${net > 0 ? '+' : net < 0 ? '−' : ''}${num(Math.abs(net))}`,
        hint: this.i18n.t(
          net >= 0 ? 'casino.bankTab.stats.resultWon' : 'casino.bankTab.stats.resultLost',
        ),
        coin: false,
      },
      {
        label: this.i18n.t('casino.bankTab.stats.sessions'),
        value: num(summary.sessionCount),
        hint:
          perSession === null
            ? ''
            : this.i18n.t('casino.bankTab.stats.roundsPerSession', { count: num(perSession) }),
        coin: false,
      },
    ];
  });

  // Students
  protected readonly sentence = computed(() => {
    this.i18n.lang();
    const summary = this.summary();
    return summary ? summarySentence(summary, this.period(), this.i18n) : '';
  });

  protected readonly winners = computed(() => this.ranked(this.summary()?.topWinners));
  protected readonly losers = computed(() => this.ranked(this.summary()?.topLosers));

  protected pick(value: string): void {
    this.periodChange.emit(value as CasinoPeriod);
  }

  private ranked(list: readonly CasinoStudentNet[] | undefined): RankedStudent[] {
    this.i18n.lang();
    const names = this.names();
    return (list ?? []).slice(0, TOP_STUDENTS).map(student => ({
      id: student.studentId,
      name: names.get(student.studentId) ?? this.i18n.t('casino.bankTab.unnamedStudent'),
      net: student.netChips,
    }));
  }
}
