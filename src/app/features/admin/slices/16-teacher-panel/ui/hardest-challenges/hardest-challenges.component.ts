import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericCard,
  GenericEmptyState,
  GenericPagination,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { AnnouncePaginationDirective } from '../../../../../../core/a11y/pagination-announcer.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, persistedPageSize } from '../../../../../../core/pagination';
import {
  persistViewMode,
  readPersistedViewMode,
} from '../../../../../../core/utils/persisted-view-mode.util';

import { HARDEST_CHALLENGES_MIN_STUDENTS, InsightStatus } from '../../data-access/course-insights';
import { StaffHintComponent } from '../../../../../../core/ui/help-hint/staff-hint.component';
import { TeacherPanelInsightBlockComponent } from '../insight-block/insight-block.component';

/** Dictionary prefix of the block. */
const KEY = 'admin.teacherPanel.insights.challenges';

/** Where the view the teacher picked (cards or list) is remembered. */
const VIEW_KEY = 'tpi.view.admin.teacherPanel.challenges';

/** Scope of the rows-per-page the teacher picked, so it is not shared with other tables. */
const PAGE_SIZE_KEY = 'teacherPanel.challenges';

/** Value of the sort select that keeps the order the rows came in: the hardest first. */
const DEFAULT_SORT = 'default';

/** Columns that hold a figure, in the order they are read: also the figures of a card. */
const FIGURE_KEYS = ['failureRate', 'approvalRate', 'students', 'avgTime'] as const;

type FigureKey = (typeof FIGURE_KEYS)[number];

type SortDirection = 'asc' | 'desc';

/** What the rows are ordered by; null keeps the order they came in. */
interface ChallengeSort {
  key: string;
  direction: SortDirection;
}

/** One figure of a card, with what it means. */
interface ChallengeFigure {
  key: FigureKey;
  label: string;
  /** The words shown for the figure. */
  value: string | number;
  /** What the figure means, in one sentence: the tooltip of the help button. */
  help: string;
  /** Accessible name of the help button, which names the figure. */
  helpLabel: string;
}

/** One challenge as a card: its title and its four figures. */
interface ChallengeCard {
  id: string;
  name: string;
  figures: ChallengeFigure[];
}

/** The text a search compares: no case and no accents, so "recursion" finds "Recursión". */
const searchable = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * "Hardest challenges of the course": the challenges the page ranks as hard (`toHardestChallenges`)
 * with their failure and approval rates, how many students tried them and their average resolution
 * time, from the worst to the best until the teacher sorts it otherwise. It can be read as a table or as one card per challenge (the view
 * toggle of the kit, remembered), and in both the teacher can search a challenge by its title,
 * sort it and choose how many to see per page.
 *
 * The page orders and words the rows. The search, the sort and the pages are done here, once, on
 * the whole list, for both views: the table and the cards only draw the page they are given (the
 * kit table cannot be a card, and a card cannot search). The table is given its page already
 * sorted, and sorts it again by the same values, so the order is the same.
 */
@Component({
  selector: 'app-teacher-panel-hardest-challenges',
  imports: [
    AnnouncePaginationDirective,
    GenericCard,
    GenericEmptyState,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericTable,
    GenericTableCell,
    GenericViewToggle,
    StaffHintComponent,
    TeacherPanelInsightBlockComponent,
    TPipe,
  ],
  templateUrl: './hardest-challenges.component.html',
  styleUrl: './hardest-challenges.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherPanelHardestChallengesComponent {
  private readonly i18n = inject(I18nPort);

  /** Whether the block has data to draw, or why it has none. */
  readonly status = input.required<InsightStatus>();

  /**
   * Challenges from the worst to the best, as `toChallengeRows` builds them: the number of every
   * figure under its column key (what the table sorts) and its words under `<key>Text`.
   */
  readonly rows = input<GenericTableRow[]>([]);

  /**
   * True when the course has challenges but none of them qualifies as hard (nobody failed them, or
   * too few students tried them): the empty block says so instead of "no data yet".
   */
  readonly noneQualify = input(false);

  /** Students a challenge needs to be ranked, named by the empty state. */
  protected readonly minStudents = HARDEST_CHALLENGES_MIN_STUDENTS;

  /** The teacher asked to read the block again after a failure. */
  readonly retry = output<void>();

  /** How the challenges are shown, remembered between visits. */
  protected readonly view = signal<ViewMode>(readPersistedViewMode(VIEW_KEY, 'list'));

  /** Challenges per page, remembered between visits. */
  protected readonly pageSize = persistedPageSize(PAGE_SIZE.dense, PAGE_SIZE_KEY);
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS.dense;

  /** What the teacher typed to find a challenge by its title. */
  protected readonly query = signal('');

  /** What the rows are sorted by, or null for the order they came in. */
  private readonly sort = signal<ChallengeSort | null>(null);

  /** Zero-based page; a search, another sort or another page size starts over. */
  protected readonly page = linkedSignal<unknown, number>({
    source: () => ({
      query: this.query(),
      sort: this.sort(),
      pageSize: this.pageSize(),
      count: this.rows().length,
    }),
    computation: () => 0,
  });

  /** The challenges whose title holds what was typed, in the order they came in. */
  private readonly matching = computed(() => {
    const wanted = searchable(this.query().trim());
    return wanted === ''
      ? this.rows()
      : this.rows().filter(row => searchable(String(row['challenge'] ?? '')).includes(wanted));
  });

  /** The matching challenges in the order chosen, as the kit table orders its own rows. */
  private readonly sorted = computed(() => {
    const sort = this.sort();
    if (sort === null) {
      return this.matching();
    }
    const direction = sort.direction === 'asc' ? 1 : -1;
    const locale = this.i18n.locale();
    return [...this.matching()].sort((a, b) => {
      const av = a[sort.key];
      const bv = b[sort.key];
      if (typeof av === 'number' && typeof bv === 'number') {
        return (av - bv) * direction;
      }
      return String(av ?? '').localeCompare(String(bv ?? ''), locale) * direction;
    });
  });

  /** The challenges of the page on screen, in the table or as cards. */
  protected readonly pageRows = computed(() => {
    const start = this.page() * this.pageSize();
    return this.sorted().slice(start, start + this.pageSize());
  });

  /** How many challenges the search leaves: what the pager counts. */
  protected readonly total = computed(() => this.matching().length);

  /** Whether the teacher searched and nothing matches, so the empty list is not "no data". */
  protected readonly noMatch = computed(() => this.rows().length > 0 && this.total() === 0);

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'challenge', header: this.i18n.t(`${KEY}.columns.challenge`), sortable: true },
      ...FIGURE_KEYS.map((key): GenericTableColumn => ({
        key,
        header: this.i18n.t(`${KEY}.columns.${key}`),
        help: this.i18n.t(`${KEY}.help.${key}`),
        align: 'right',
        sortable: true,
      })),
    ];
  });

  /** One card per challenge of the page, with the same figures and help as the table. */
  protected readonly cards = computed<ChallengeCard[]>(() => {
    this.i18n.lang();
    return this.pageRows().map(row => ({
      id: String(row['id']),
      name: String(row['challenge']),
      figures: FIGURE_KEYS.map(key => {
        const label = this.i18n.t(`${KEY}.columns.${key}`);
        return {
          key,
          label,
          value: row[`${key}Text`] ?? '',
          help: this.i18n.t(`${KEY}.help.${key}`),
          helpLabel: this.i18n.t('admin.teacherPanel.summary.helpLabel', { card: label }),
        } as ChallengeFigure;
      }),
    }));
  });

  /**
   * The ways to sort the cards, which have no header to click: the order they came in, then each
   * column in both directions. The table sorts from its headers instead.
   */
  protected readonly sortOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const byColumn = (key: string, label: string): GenericSelectOption[] =>
      key === 'challenge'
        ? [
            { value: `${key}:asc`, label: this.i18n.t(`${KEY}.sort.nameAsc`) },
            { value: `${key}:desc`, label: this.i18n.t(`${KEY}.sort.nameDesc`) },
          ]
        : [
            { value: `${key}:asc`, label: this.i18n.t(`${KEY}.sort.asc`, { column: label }) },
            { value: `${key}:desc`, label: this.i18n.t(`${KEY}.sort.desc`, { column: label }) },
          ];
    return [
      { value: DEFAULT_SORT, label: this.i18n.t(`${KEY}.sort.default`) },
      ...this.columns().flatMap(column => byColumn(column.key, column.header)),
    ];
  });

  /** The value of the sort select: the sort in force, in the form its options have. */
  protected readonly sortValue = computed(() => {
    const sort = this.sort();
    return sort === null ? DEFAULT_SORT : `${sort.key}:${sort.direction}`;
  });

  /** The teacher clicked a header of the table. */
  protected onTableSort(event: { key: string; direction: SortDirection }): void {
    this.sort.set({ key: event.key, direction: event.direction });
  }

  /** The teacher chose a way to sort the cards. */
  protected onSortChosen(value: string): void {
    if (value === DEFAULT_SORT) {
      this.sort.set(null);
      return;
    }
    const [key, direction] = value.split(':');
    this.sort.set({ key, direction: direction === 'desc' ? 'desc' : 'asc' });
  }

  protected setPageSize(size: number): void {
    this.pageSize.set(size || PAGE_SIZE.dense);
  }

  /**
   * Switches between the table and the cards and remembers it. The sort starts over: a table that
   * is drawn anew has no arrow on its headers, so it would sort without saying by what.
   */
  protected setView(mode: ViewMode): void {
    this.view.set(mode);
    this.sort.set(null);
    persistViewMode(VIEW_KEY, mode);
  }
}
