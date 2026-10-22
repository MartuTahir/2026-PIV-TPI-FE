import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toObservable, toSignal, rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, convertToParamMap, Router, RouterLink } from '@angular/router';
import {
  catchError,
  combineLatest,
  distinctUntilChanged,
  map,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';

import {
  GenericAvatar,
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericDisclosure,
  GenericDrawer,
  GenericEmptyState,
  GenericPagination,
  GenericProgress,
  GenericSearchField,
  GenericSelect,
  type GenericSelectOption,
  GenericSkeleton,
  GenericSubtitle,
  GenericTitle,
  GenericTooltip,
  GenericViewToggle,
  type ViewMode,
} from '@2026-p4-fe/ui';

import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { AuthService } from '../../../../core/auth/auth.service';
import { HttpGenericService } from '../../../../core/http';
import { ExportService, type CsvColumn } from '../../../../core/services/export.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { CourseSwitcherComponent } from '../../../../shared/ui/course-switcher/course-switcher.component';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import type { CourseCohortPageResponse } from '../../../courses/data-access/course-cohort.models';
import {
  readRankingView,
  readRankingViewOrder,
  storeRankingView,
  storeRankingViewOrder,
} from '../../data-access/ranking-view-preference';
import {
  RankingDataPort,
  RankingLoadError,
  type RankingFailure,
} from '../../data-access/ranking-data.port';
import type {
  RankingAnonRow,
  RankingGroup,
  RankingOrder,
  RankingRow,
  TiebreakCriterion,
} from '../../data-access/ranking.models';
import { anonymousAlias } from '../../domain/anonymous-alias';
import {
  activeCutoffs,
  inRiskRegularity,
  isCandidatePromotion,
  positionGap,
  type PositionGap,
} from '../../domain/ranking.rules';
import { RANKING_HELP_TOPICS } from '../../help-topics';
import {
  RankingCoursePickerComponent,
  type PickerStateChange,
} from '../../ui/ranking-course-picker/ranking-course-picker.component';
import { RankingDetailComponent } from '../../ui/ranking-detail/ranking-detail.component';
import type { StreakInput } from '../../ui/ranking-detail/ranking-detail.component';
import { RankingOrderSelectorComponent } from '../../ui/ranking-order-selector/ranking-order-selector.component';
import { RoadmapDataPort } from '../../../roadmap/data-access/roadmap/roadmap-data.port';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

const PAGE_SIZE = 10;
/** Courses of the user offered to pick from when `/ranking` arrives without a course. */
const MY_COURSES_URL = '/course/course-cohorts/me?page=0&size=100';

type Standing = 'promo' | 'regular' | 'risk';

/**
 * Message of each failure (T-45.7). Only the ones that may pass on a second try offer to retry;
 * the rest point to the course picker.
 */
const FAILURE_TEXT: Record<RankingFailure, { title: string; body: string; retry: boolean }> = {
  forbidden: {
    title: 'ranking.page.error.forbidden.title',
    body: 'ranking.page.error.forbidden.body',
    retry: false,
  },
  notFound: {
    title: 'ranking.page.error.notFound.title',
    body: 'ranking.page.error.notFound.body',
    retry: false,
  },
  unavailable: {
    title: 'ranking.page.error.unavailable.title',
    body: 'ranking.page.error.unavailable.body',
    retry: true,
  },
  network: {
    title: 'ranking.page.error.network.title',
    body: 'ranking.page.error.network.body',
    retry: true,
  },
  unknown: {
    title: 'ranking.page.error.unknown.title',
    body: 'ranking.page.error.unknown.body',
    retry: true,
  },
};

interface DataNotice {
  tone: 'info' | 'warning';
  key: string;
  params?: { date?: string; time: string };
}

export type RankingSortField =
  | 'pos'
  | 'name'
  | 'fileNumber'
  | 'level'
  | 'xp'
  | 'badges'
  | 'mandatory'
  | 'lostLives'
  | 'standing';

export type SortDirection = 'asc' | 'desc';

interface Line {
  position: number;
  label: string;
  isMe: boolean;
  /** Profile photo; only identified rows have one (RF-RNK-03). */
  photoUrl: string | null;
  level: number | null;
  xp: number;
  avgScore: number | null;
  badges: number;
  /** Only staff rows carry it (RF-RNK-03). */
  fileNumber: string | null;
  mandatoryPct: number;
  lostLives: number | null;
  standing: Standing;
  /** Dictionary key of the criterion that settled the XP tie of the row; null when not tied. */
  tiebreakKey: string | null;
  /** Row as the adapter sent it, already trimmed by role; the detail renders it as is. */
  row: RankingRow | RankingAnonRow;
}

function compareLines(a: Line, b: Line, field: RankingSortField, dir: SortDirection): number {
  let cmp = 0;
  switch (field) {
    case 'pos':
      cmp = a.position - b.position;
      break;
    case 'name': {
      const nameA = a.isMe ? '' : a.label;
      const nameB = b.isMe ? '' : b.label;
      cmp = nameA.localeCompare(nameB, undefined, { sensitivity: 'base' });
      break;
    }
    case 'fileNumber': {
      if (!a.fileNumber && !b.fileNumber) cmp = 0;
      else if (!a.fileNumber) return 1;
      else if (!b.fileNumber) return -1;
      else cmp = a.fileNumber.localeCompare(b.fileNumber, undefined, { numeric: true });
      break;
    }
    case 'level': {
      if (a.level === null && b.level === null) cmp = 0;
      else if (a.level === null) return 1;
      else if (b.level === null) return -1;
      else cmp = a.level - b.level;
      break;
    }
    case 'xp':
      cmp = a.xp - b.xp;
      break;
    case 'badges':
      cmp = a.badges - b.badges;
      break;
    case 'mandatory':
      cmp = a.mandatoryPct - b.mandatoryPct;
      break;
    case 'lostLives': {
      if (a.lostLives === null && b.lostLives === null) cmp = 0;
      else if (a.lostLives === null) return 1;
      else if (b.lostLives === null) return -1;
      else cmp = a.lostLives - b.lostLives;
      break;
    }
    case 'standing':
      cmp = ZONE_ORDER.indexOf(a.standing) - ZONE_ORDER.indexOf(b.standing);
      break;
  }

  if (cmp === 0) {
    return a.position - b.position;
  }

  return dir === 'asc' ? cmp : -cmp;
}

/** Dictionary key of the header drawn above each zone of the table. */
const ZONE_LABEL: Record<Standing, string> = {
  promo: 'ranking.page.zone.promo',
  regular: 'ranking.page.zone.regular',
  risk: 'ranking.page.zone.risk',
};

/** Dictionary key of the title of the own-position card, by the zone the student is in. */
const ME_TITLE: Record<Standing, string> = {
  promo: 'ranking.page.meTitle.promo',
  regular: 'ranking.page.meTitle.regular',
  risk: 'ranking.page.meTitle.risk',
};

const ZONE_ORDER: Standing[] = ['promo', 'regular', 'risk'];

/** Dictionary key of the state of each zone, as the table and the export write it. */
const STATE_LABEL: Record<Standing, string> = {
  promo: 'ranking.page.state.promo',
  regular: 'ranking.page.state.regular',
  risk: 'ranking.page.state.risk',
};

/** One line of the staff export, with the columns of the table. */
interface ExportRow extends Record<string, unknown> {
  position: number;
  lastName: string;
  name: string;
  fileNumber: string;
  level: number | '';
  xp: number;
  /** Written with the decimal separator of the locale ("66,7" in Spanish). */
  score: string;
  badges: number;
  mandatory: number;
  lostLives: number | '';
  state: string;
}

/** "ranking-programacion-iv-2026-10-21": the course without accents or symbols, and the day. */
export function exportFileName(courseName: string | null, day: Date): string {
  const course = (courseName ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const pad = (n: number): string => String(n).padStart(2, '0');
  const date = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
  return ['ranking', course, date].filter(Boolean).join('-');
}

/** One step of the podium: its real position, the row it shows and how many more share it. */
interface PodiumStep {
  position: number;
  tier: 'gold' | 'silver' | 'bronze';
  tone: 'gold' | 'secondary' | 'neutral';
  label: string;
  lead: Line;
  others: number;
}

const PODIUM_STEPS: Pick<PodiumStep, 'position' | 'tier' | 'tone' | 'label'>[] = [
  { position: 1, tier: 'gold', tone: 'gold', label: 'ranking.page.topThree.first' },
  { position: 2, tier: 'silver', tone: 'secondary', label: 'ranking.page.topThree.second' },
  { position: 3, tier: 'bronze', tone: 'neutral', label: 'ranking.page.topThree.third' },
];

export interface ZoneGroup {
  standing: Standing | 'none';
  zoneLabel: string;
  rows: { line: Line; zone?: string }[];
}

/** Short text shown under the name of a row tied on XP (HU-25, CA4). */
const TIEBREAK_KEY: Record<TiebreakCriterion, string> = {
  badges: 'ranking.tiebreak.badges',
  lostLives: 'ranking.tiebreak.lostLives',
  completedExercises: 'ranking.tiebreak.completedExercises',
  reachedFirst: 'ranking.tiebreak.reachedFirst',
  shared: 'ranking.tiebreak.shared',
};

function standingOf(row: RankingRow | RankingAnonRow): Standing {
  if (isCandidatePromotion(row)) return 'promo';
  if (inRiskRegularity(row)) return 'risk';
  return 'regular';
}

/**
 * Ranking of the cohort (student and staff views). The adapter already trims the view by role, so
 * this page only lays it out: own-position card (students), zone-separated table and pager. A row
 * (or "see my detail") opens its detail (RF-RNK-07) in a side drawer, keeping the table in sight.
 */
@Component({
  selector: 'app-ranking-page',
  imports: [
    AnnouncePaginationDirective,
    RouterLink,
    GenericAvatar,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericDisclosure,
    GenericDrawer,
    GenericEmptyState,
    GenericPagination,
    GenericProgress,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericSubtitle,
    GenericTitle,
    GenericTooltip,
    GenericViewToggle,
    CourseSwitcherComponent,
    HelpHintComponent,
    OverlayFocusDirective,
    RankingCoursePickerComponent,
    RankingDetailComponent,
    RankingOrderSelectorComponent,
    TPipe,
  ],
  templateUrl: './ranking-page.component.html',
  styleUrl: './ranking-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RankingPageComponent {
  protected readonly helpTopics = RANKING_HELP_TOPICS;
  private readonly data = inject(RankingDataPort);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly roadmapData = inject(RoadmapDataPort);

  private readonly injector = inject(Injector);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nPort);
  private readonly exporter = inject(ExportService);

  /**
   * Load state of each photo url. Only the ones that loaded are drawn: a broken or expired url
   * (presigned, ~1 h) shows the initials instead of the browser's broken-image icon.
   */
  private readonly photoState = signal<ReadonlyMap<string, 'ok' | 'failed'>>(new Map());
  private readonly photoPending = new Set<string>();
  private ownPhotoRetried = false;

  /** Course of the URL (`/ranking/:courseId`); null when the sidebar opened `/ranking` alone. */
  protected readonly courseId = toSignal(this.route.paramMap.pipe(map(p => p.get('courseId'))), {
    initialValue: null,
  });

  /** Courses of the user, read always so the active course name can be displayed. */
  protected readonly myCourses = inject(HttpGenericService).resource<CourseCohortPageResponse>(
    () => MY_COURSES_URL,
  );

  /** Whether current logged in user is a student. */
  protected readonly isStudent = computed(
    () => (this.auth.currentUser()?.role ?? '').toUpperCase() === 'STUDENT',
  );

  /** Courses to pick from, by the name the course shows everywhere else. */
  protected readonly choices = computed(() => {
    const isStudent = this.isStudent();
    const raw = this.myCourses.value()?.content ?? [];
    const list = isStudent ? raw.filter(c => c.status === 'ACTIVE') : raw;
    return list.map(course => ({
      id: course.id,
      name: cohortDisplayName(course),
    }));
  });

  /** Name of the course currently being viewed; null when not found in myCourses. */
  protected readonly courseName = computed(() => {
    const id = this.courseId();
    if (!id) return null;
    return this.choices().find(c => c.id === id)?.name ?? null;
  });

  constructor() {
    inject(BreadcrumbService).bindPageCrumbs(() => {
      const name = this.courseName();
      return name ? [{ label: name }] : [];
    });
    // With a single course there is nothing to choose: go straight to its ranking.
    effect(() => {
      const [only, ...rest] = this.choices();
      if (!this.courseId() && only && rest.length === 0) {
        void this.router.navigate(['/ranking', only.id], { replaceUrl: true });
      }
    });
    // Preloads every photo on screen (and the open row's) to know which ones really load.
    effect(() => {
      const urls = this.lines().map(line => this.urlOf(line));
      const sel = this.selected();
      if (sel) urls.push(this.urlOf({ isMe: this.isOwn(sel), photoUrl: sel.photoUrl ?? null }));
      for (const url of urls) if (url) this.preload(url);
    });
  }

  /** Url to draw for a row. The own row follows the session, which refreshes an expired url. */
  private urlOf(row: { isMe: boolean; photoUrl: string | null }): string | null {
    return row.isMe ? (this.auth.currentUser()?.avatarUrl ?? row.photoUrl) : row.photoUrl;
  }

  private isOwn(row: RankingRow | RankingAnonRow): boolean {
    const id = this.auth.currentUser()?.id;
    return !!id && 'studentId' in row && row.studentId === id;
  }

  /** Photo of a line only once it loaded; undefined shows the initials. */
  protected photoOf(line: { isMe: boolean; photoUrl: string | null }): string | undefined {
    const url = this.urlOf(line);
    return url && this.photoState().get(url) === 'ok' ? url : undefined;
  }

  private preload(url: string): void {
    if (this.photoState().has(url) || this.photoPending.has(url) || typeof Image === 'undefined') {
      return;
    }
    this.photoPending.add(url);
    const done = (state: 'ok' | 'failed'): void => {
      this.photoPending.delete(url);
      this.photoState.update(map => new Map(map).set(url, state));
      // The session url expired: ask once for a fresh one, as the top bar does.
      if (
        state === 'failed' &&
        url === this.auth.currentUser()?.avatarUrl &&
        !this.ownPhotoRetried
      ) {
        this.ownPhotoRetried = true;
        this.auth.refreshAvatarUrl();
      }
    };
    const img = new Image();
    img.onload = (): void => done('ok');
    img.onerror = (): void => done('failed');
    img.src = url;
  }

  /** Bumped by `retry()` to refetch the ranking. */
  private readonly reloadCount = signal(0);

  protected readonly viewMode = signal<ViewMode>(readRankingView());
  protected readonly searchQuery = signal('');
  protected readonly standingFilter = signal<'all' | Standing>('all');
  protected readonly studentScope = signal<'nearby' | 'full'>('full');

  protected readonly sortField = signal<RankingSortField>('pos');
  protected readonly sortDirection = signal<SortDirection>('asc');

  protected readonly isDefaultSort = computed(
    () =>
      this.viewMode() === 'cards' || (this.sortField() === 'pos' && this.sortDirection() === 'asc'),
  );

  protected toggleSort(field: RankingSortField): void {
    if (this.sortField() === field) {
      this.sortDirection.update(dir => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortField.set(field);
      const defaultDesc: RankingSortField[] = ['xp', 'badges', 'level', 'mandatory'];
      this.sortDirection.set(defaultDesc.includes(field) ? 'desc' : 'asc');
    }
    this.page.set(0);
  }

  protected sortAria(field: RankingSortField): 'ascending' | 'descending' | 'none' {
    if (this.sortField() !== field) return 'none';
    return this.sortDirection() === 'asc' ? 'ascending' : 'descending';
  }

  protected sortIcon(field: RankingSortField): string {
    if (this.sortField() !== field) return '↕';
    return this.sortDirection() === 'asc' ? '▲' : '▼';
  }

  protected setStudentScope(scope: 'nearby' | 'full'): void {
    this.studentScope.set(scope);
    this.page.set(0);
  }

  protected setViewMode(mode: ViewMode): void {
    this.viewMode.set(mode);
    storeRankingView(mode);
    this.page.set(0);
  }

  protected onSearchChange(q: string): void {
    this.searchQuery.set(q);
    this.page.set(0);
  }

  protected onStandingChange(standing: string): void {
    this.standingFilter.set(standing as 'all' | Standing);
    this.page.set(0);
  }

  /** Rows in each zone, for the staff shortcuts of the promotion card. Null without zones. */
  protected readonly zoneCounts = computed<{ promo: number; risk: number } | null>(() => {
    if (!this.staff() || !this.zonesActive()) return null;
    const lines = this.lines();
    return {
      promo: lines.filter(l => l.standing === 'promo').length,
      risk: lines.filter(l => l.standing === 'risk').length,
    };
  });

  /** Staff shortcut: shows only that zone, or everyone again when it is already the one shown. */
  protected toggleStanding(standing: 'promo' | 'risk'): void {
    this.onStandingChange(this.standingFilter() === standing ? 'all' : standing);
  }

  /**
   * Downloads the ranking the staff sees (the whole course, or the picked group) with the columns
   * of the table, always in the course order: its positions are the ones the promotion and risk
   * state go by, so a personal view by grade never mixes both in the file. The BOM keeps the
   * accents of the names readable in Excel, and the locale picks the separators: a Spanish Excel
   * splits on ';' and reads '66,7' as a number.
   */
  protected exportCsv(): void {
    const v = this.view();
    if (v?.role !== 'TEACHER') return;
    const t = (key: string): string => this.i18n.t(key);
    const zones = this.zonesActive();
    const decimals = new Intl.NumberFormat(this.i18n.locale(), {
      maximumFractionDigits: 2,
      useGrouping: false,
    });
    const delimiter = decimals.format(1.5).includes(',') ? ';' : ',';
    const rows: ExportRow[] = v.rows
      .map(r => this.toLine(r, `${r.name} ${r.lastName}`, false))
      .sort((a, b) => a.position - b.position)
      .map(line => {
        const r = line.row as RankingRow;
        return {
          position: line.position,
          lastName: r.lastName,
          name: r.name,
          fileNumber: r.fileNumber,
          level: line.level ?? '',
          xp: line.xp,
          score: line.avgScore === null ? '' : decimals.format(line.avgScore),
          badges: line.badges,
          mandatory: line.mandatoryPct,
          lostLives: line.lostLives ?? '',
          state: zones ? t(STATE_LABEL[line.standing]) : '',
        };
      });
    const columns: CsvColumn<ExportRow>[] = [
      { key: 'position', header: t('ranking.page.export.position') },
      { key: 'lastName', header: t('ranking.page.export.lastName') },
      { key: 'name', header: t('ranking.page.export.firstName') },
      { key: 'fileNumber', header: t('ranking.page.col.fileNumber') },
      { key: 'level', header: t('ranking.page.col.level') },
      { key: 'xp', header: t('ranking.page.col.xp') },
      { key: 'score', header: t('ranking.page.col.score') },
      { key: 'badges', header: t('ranking.page.col.badges') },
      { key: 'mandatory', header: t('ranking.page.col.mandatory') },
      { key: 'lostLives', header: t('ranking.page.col.lostLives') },
      ...(zones ? [{ key: 'state' as const, header: t('ranking.page.col.state') }] : []),
    ];
    const csv = this.exporter.convertToCsv(rows, columns, delimiter);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    this.exporter.saveBlob(blob, `${exportFileName(this.courseName(), new Date())}.csv`);
  }

  protected clearFilters(): void {
    this.searchQuery.set('');
    this.standingFilter.set('all');
    this.page.set(0);
  }

  protected readonly page = signal(0);
  protected readonly pageSize = PAGE_SIZE;
  /** One placeholder row per row of a full page. */
  protected readonly skeletonRows = Array.from({ length: PAGE_SIZE }, (_, index) => index);

  protected readonly selectedGroup = toSignal(
    this.route.queryParamMap.pipe(
      map(q => q.get('group') ?? ''),
      distinctUntilChanged(),
    ),
    { initialValue: '' },
  );

  /**
   * The ranking, or why it failed; `undefined` while loading. Refetches (back to loading, first
   * page) when `:courseId` changes, group changes, or the user retries.
   */
  private readonly result = toSignal(
    combineLatest([
      this.route.paramMap.pipe(
        map(p => p.get('courseId')),
        distinctUntilChanged(),
      ),
      this.route.queryParamMap.pipe(
        map(q => q.get('group')),
        distinctUntilChanged(),
      ),
      toObservable(this.reloadCount),
    ]).pipe(
      tap(() => this.page.set(0)),
      // Without a course there is no ranking to read: the course picker shows instead.
      switchMap(([id, group]) =>
        id
          ? this.data.getRanking(id, group).pipe(
              catchError((error: unknown) =>
                of({ failure: error instanceof RankingLoadError ? error.kind : 'unknown' }),
              ),
              startWith(undefined),
            )
          : of(undefined),
      ),
    ),
  );
  /** `undefined` while loading, `null` when the fetch failed. */
  protected readonly view = computed(() => {
    const result = this.result();
    return result && 'failure' in result ? null : result;
  });
  /** Message of the failure; null unless the fetch failed. */
  protected readonly failure = computed(() => {
    const result = this.result();
    return result && 'failure' in result ? FAILURE_TEXT[result.failure] : null;
  });
  protected readonly loading = computed(() => this.result() === undefined);

  /** Last received available groups, preserved across reloads and failures. */
  protected readonly groupOptions = linkedSignal<
    { courseId: string | null; groups: RankingGroup[] | undefined },
    RankingGroup[]
  >({
    source: () => ({ courseId: this.courseId(), groups: this.view()?.availableGroups }),
    computation: (source, prev) => {
      if (prev && prev.source.courseId !== source.courseId) {
        return source.groups ?? [];
      }
      return source.groups ?? prev?.value ?? [];
    },
  });

  /** Dropdown options: "Whole course" option first, then one option per group. */
  protected readonly selectOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const allLabel = this.i18n.t('ranking.page.group.all');
    return [
      { value: '', label: allLabel },
      ...this.groupOptions().map(g => ({ value: g.id, label: g.name })),
    ];
  });

  /** Query params of the URL: the course picker keeps its search, filters and page there. */
  protected readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: convertToParamMap({}),
  });

  /** Writes the picker's state in the URL in place (no history entry per key). */
  protected onPickerChange({ changes, firstPage }: PickerStateChange): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: firstPage ? { ...changes, page: null } : changes,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Another course of the picker: its ranking, from the whole course (its groups are its own). */
  protected onCourseChange(courseId: string): void {
    if (courseId === this.courseId()) return;
    void this.router.navigate(['/ranking', courseId]);
  }

  protected onGroupChange(value: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { group: value || null },
      queryParamsHandling: 'merge',
    });
  }

  /**
   * Notice above the table when the backend could not build a full, current view (T-45.7):
   * `DEGRADED` lacks some data, `STALE` comes from its cache, with the date when not from today.
   * It returns a key, not a text, so the template translates it again when the language changes.
   */
  protected readonly dataNotice = computed<DataNotice | null>(() => {
    const v = this.view();
    if (v?.dataStatus === 'DEGRADED')
      return { tone: 'info', key: 'ranking.page.dataStatus.degraded' };
    if (v?.dataStatus !== 'STALE') return null;
    const built = new Date(v.generatedAt ?? '');
    // A missing or unreadable time still warns, without it.
    if (isNaN(built.getTime()))
      return { tone: 'warning', key: 'ranking.page.dataStatus.staleNoTime' };
    const locale = this.i18n.locale();
    const time = new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(built);
    if (built.toDateString() === new Date().toDateString()) {
      return { tone: 'warning', key: 'ranking.page.dataStatus.staleToday', params: { time } };
    }
    const date = new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(built);
    return { tone: 'warning', key: 'ranking.page.dataStatus.stale', params: { date, time } };
  });
  protected readonly staff = computed(() => this.view()?.role === 'TEACHER');
  protected readonly total = computed(() => this.view()?.totalEnrolled ?? 0);

  /** Order of the course (T-45.11): the one the backend ranks with, and every student sees. */
  protected readonly officialOrder = computed<RankingOrder>(
    () => this.view()?.rankingOrder ?? 'XP',
  );

  /** Order a staff member picked for their own view, kept in this browser; null = the course's. */
  private readonly viewOrder = signal<RankingOrder | null>(readRankingViewOrder());

  /**
   * Order the page shows: staff look with their own pick (it changes nothing for anyone else and
   * never reaches the backend); a student always sees the course order.
   */
  protected readonly currentOrder = computed<RankingOrder>(() =>
    this.staff() ? (this.viewOrder() ?? this.officialOrder()) : this.officialOrder(),
  );

  protected onOrderSelected(order: RankingOrder): void {
    this.viewOrder.set(order);
    storeRankingViewOrder(order);
    this.page.set(0);
  }

  /**
   * RF-RNK-09: with fewer than 10 enrolled there are no P90/P10 zones, so the table drops the zone
   * headers and the state column and only orders by the active criterion (XP or score).
   */
  protected readonly zonesActive = computed(() => activeCutoffs(this.total()));

  protected readonly lines = computed<Line[]>(() => {
    const v = this.view();
    if (!v) return [];
    const courseId = this.courseId() ?? '';
    const lang = this.i18n.lang();
    const all =
      v.role === 'TEACHER'
        ? this.inViewOrder(v.rows.map(r => this.toLine(r, `${r.name} ${r.lastName}`, false)))
        : v.list.map((r, index) => {
            // The own row shows the translated "you" in the template, never a name.
            if ('name' in r) return this.toLine(r, '', true);
            // The others get a programming name by their place in the list, so tied rows (same
            // position) still get one each; the row carries it too, for the detail.
            const pseudonym = anonymousAlias(courseId, index + 1, lang) ?? r.pseudonym;
            return this.toLine({ ...r, pseudonym }, pseudonym, false);
          });
    // Group by zone so each header shows once; the sort is stable, so order holds inside a zone.
    return all.sort((a, b) => ZONE_ORDER.indexOf(a.standing) - ZONE_ORDER.indexOf(b.standing));
  });

  /**
   * The staff view in the order its viewer picked, when it is not the course's: places by that
   * metric (rows without a grade last), level rows sharing the place. The tiebreak note told how
   * the course order settled a tie, so it does not apply here.
   */
  private inViewOrder(lines: Line[]): Line[] {
    const order = this.currentOrder();
    if (order === this.officialOrder()) return lines;
    const metric = (l: Line): number => (order === 'SCORE' ? (l.avgScore ?? -1) : l.xp);
    const sorted = [...lines].sort((a, b) => metric(b) - metric(a) || a.position - b.position);
    const placed: Line[] = [];
    for (const [i, line] of sorted.entries()) {
      const previous = placed.at(-1);
      const tied = previous !== undefined && metric(sorted[i - 1]) === metric(line);
      placed.push({ ...line, position: tied ? previous.position : i + 1, tiebreakKey: null });
    }
    return placed;
  }

  protected readonly me = computed(() => this.lines().find(l => l.isMe) ?? null);

  /** Every row of the cohort as the adapter sent it, to measure the gap to the next position. */
  private readonly allRows = computed<(RankingRow | RankingAnonRow)[]>(() => {
    const v = this.view();
    if (!v) return [];
    return v.role === 'TEACHER' ? v.rows : v.list;
  });

  /** XP or Score the student needs to reach the position above (own-position card). */
  protected readonly meGap = computed<PositionGap | null>(() => {
    const m = this.me();
    return m ? positionGap(m.row, this.allRows(), this.currentOrder()) : null;
  });

  /**
   * XP the student needs to enter the promotion zone (P90), measured against the last row inside
   * it. The zones go by XP whatever the ranking order. Null inside the zone, without zones or
   * without an own row; 0 when level with the cutoff, where the tiebreak decides.
   */
  protected readonly meZoneGap = computed<number | null>(() => {
    const v = this.view();
    const m = this.me();
    if (!v || v.role === 'TEACHER' || !m || !v.cutoffs || m.row.zone === 'p90') return null;
    return Math.max(0, v.cutoffs.p90.xpTotal - m.xp);
  });

  /**
   * Bar of the own-position card: own primary metric against the metric of the position above.
   * Full (`done`) when the student is first or tied, since there is nothing left to earn to move up.
   */
  protected readonly meBar = computed<{ target: number; done: boolean } | null>(() => {
    const m = this.me();
    const gap = this.meGap();
    if (!m || !gap) return null;
    if (gap.kind !== 'behind') {
      const current = this.currentOrder() === 'SCORE' ? (m.row.avgScore ?? 0) : m.xp;
      return { target: Math.max(current, 1), done: true };
    }
    if (this.currentOrder() === 'SCORE') {
      const score = m.row.avgScore ?? 0;
      return {
        target: Math.min(100, Math.round((score + (gap.score ?? 0)) * 10) / 10),
        done: false,
      };
    }
    return { target: m.xp + (gap.xp ?? 0), done: false };
  });

  /** Columns of the table, to span the zone headers across all of them. */
  protected readonly columns = computed(
    () => (this.staff() ? 9 : 6) - (this.zonesActive() ? 0 : 1),
  );

  /** Dictionary key of the own-position card title; only read while `me()` is set. */
  protected readonly meTitle = computed(() => ME_TITLE[this.me()?.standing ?? 'regular']);

  /** Filter options for student academic standing. */
  protected readonly standingOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'all', label: this.i18n.t('ranking.page.filter.standingAll') },
      { value: 'promo', label: this.i18n.t('ranking.page.filter.standingPromo') },
      { value: 'regular', label: this.i18n.t('ranking.page.filter.standingRegular') },
      { value: 'risk', label: this.i18n.t('ranking.page.filter.standingRisk') },
    ];
  });

  protected readonly hasActiveFilters = computed(
    () => this.searchQuery().trim().length > 0 || this.standingFilter() !== 'all',
  );

  /** Lines filtered by student search and standing status. */
  protected readonly filteredLines = computed<Line[]>(() => {
    let list = this.lines();
    const standing = this.standingFilter();
    if (standing !== 'all') {
      list = list.filter(l => l.standing === standing);
    }
    const q = this.searchQuery().trim().toLowerCase();
    if (q) {
      list = list.filter(l => {
        const matchLabel = l.label.toLowerCase().includes(q);
        const matchFile = l.fileNumber?.toLowerCase().includes(q) ?? false;
        const matchMe = l.isMe && this.i18n.t('ranking.page.you').toLowerCase().includes(q);
        return matchLabel || matchFile || matchMe;
      });
    }
    if (this.studentScope() === 'nearby' && !this.staff() && this.me()) {
      const myPos = this.me()!.position;
      list = list.filter(l => Math.abs(l.position - myPos) <= 2);
    }

    const field = this.sortField();
    const dir = this.sortDirection();

    // Cards view does not support custom column sorting; keeps natural ranking order
    if (this.viewMode() === 'cards' || (field === 'pos' && dir === 'asc')) {
      if (this.zonesActive()) {
        return [...list].sort(
          (a, b) =>
            ZONE_ORDER.indexOf(a.standing) - ZONE_ORDER.indexOf(b.standing) ||
            a.position - b.position,
        );
      }
      return [...list].sort((a, b) => a.position - b.position);
    }

    return [...list].sort((a, b) => compareLines(a, b, field, dir));
  });

  /**
   * Podium of the first page without filters: one step per real position 1, 2 and 3, read from the
   * whole course in position order (the zones would put a candidate ahead of a 1st that lost a
   * life). Tied rows share their step, shown by the own row when it is one of them. A row that has
   * not earned anything yet (0 XP, or no grade in grade mode) is not on the podium.
   */
  protected readonly podium = computed<PodiumStep[]>(() => {
    if (this.page() !== 0 || this.hasActiveFilters()) return [];
    const byGrade = this.currentOrder() === 'SCORE';
    const earned = this.lines().filter(l => (byGrade ? l.avgScore !== null : l.xp > 0));
    return PODIUM_STEPS.flatMap(step => {
      const tied = earned.filter(l => l.position === step.position);
      if (tied.length === 0) return [];
      const lead = tied.find(l => l.isMe) ?? tied[0];
      return [{ ...step, lead, others: tied.length - 1 }];
    });
  });

  /** A student only opens the own detail: the others are anonymous and their row shows it all. */
  protected canOpen(line: Line): boolean {
    return this.staff() || line.isMe;
  }

  /** Rows of the current page; `zone` is set on the first row of each run to draw its header. */
  protected readonly pageRows = computed(() => {
    const all = this.filteredLines();
    const start = this.page() * PAGE_SIZE;
    const zones = this.zonesActive() && !this.hasActiveFilters() && this.isDefaultSort();
    let prev: Standing | null = null;
    return all.slice(start, start + PAGE_SIZE).map(line => {
      const zone = zones && line.standing !== prev ? ZONE_LABEL[line.standing] : '';
      prev = line.standing;
      return { line, zone };
    });
  });

  /**
   * Groups the current page's rows by standing/zone for clustered visual enclosures.
   */
  protected readonly pageZoneGroups = computed<ZoneGroup[]>(() => {
    const rows = this.pageRows();
    if (rows.length === 0) return [];

    const zones = this.zonesActive() && !this.hasActiveFilters() && this.isDefaultSort();
    if (!zones) {
      return [{ standing: 'none', zoneLabel: '', rows }];
    }

    const groups: ZoneGroup[] = [];
    let currentStanding: Standing | null = null;
    let currentRows: { line: Line; zone?: string }[] = [];

    for (const r of rows) {
      if (r.line.standing !== currentStanding) {
        if (currentRows.length > 0 && currentStanding) {
          groups.push({
            standing: currentStanding,
            zoneLabel: ZONE_LABEL[currentStanding],
            rows: currentRows,
          });
        }
        currentStanding = r.line.standing;
        currentRows = [r];
      } else {
        currentRows.push(r);
      }
    }

    if (currentRows.length > 0 && currentStanding) {
      groups.push({
        standing: currentStanding,
        zoneLabel: ZONE_LABEL[currentStanding],
        rows: currentRows,
      });
    }

    return groups;
  });

  /** Row whose detail is open in the side drawer; null when it is closed. */
  protected readonly selected = signal<RankingRow | RankingAnonRow | null>(null);

  /**
   * Current lives of the open row. The ranking endpoint does not bring them, so they are read from
   * the student's progress, only for identified rows (own row, or any row for staff): anonymous
   * rows never ask (RF-RNK-03). `undefined` while loading, null when unavailable.
   */
  private readonly selectedLives = toSignal(
    toObservable(this.selected).pipe(
      switchMap(sel => {
        const courseId = this.courseId();
        if (!sel || !('studentId' in sel) || !courseId) return of(null);
        return this.data.getCurrentLives(courseId, sel.studentId).pipe(
          catchError(() => of(null)),
          startWith(undefined),
        );
      }),
    ),
  );

  /**
   * Most lives in the course (PAR-12, set by Backoffice per course), read with the open row's
   * lives so the detail does not show a fixed maximum. Null when unavailable.
   */
  protected readonly selectedMaxLives = toSignal(
    toObservable(this.selected).pipe(
      switchMap(sel => {
        const courseId = this.courseId();
        if (!sel || !('studentId' in sel) || !courseId) return of(null);
        return this.data
          .getMaxLives(courseId, sel.studentId, this.isOwn(sel))
          .pipe(catchError(() => of(null)));
      }),
    ),
    { initialValue: null },
  );

  /** Open row with its real current lives, as the detail shows it. */
  protected readonly selectedRow = computed<RankingRow | RankingAnonRow | null>(() => {
    const sel = this.selected();
    if (!sel) return null;
    const lives = this.selectedLives();
    const photoUrl = this.photoOf({ isMe: this.isOwn(sel), photoUrl: sel.photoUrl ?? null });
    return { ...sel, lives: lives ?? null, photoUrl: photoUrl ?? null };
  });

  /** Gap of the row whose detail is open. */
  protected readonly selectedGap = computed<PositionGap | null>(() => {
    const sel = this.selected();
    return sel ? positionGap(sel, this.allRows(), this.currentOrder()) : null;
  });

  /**
   * Streak of the open row (HU-73, T-73.3). The streak is private to the student, so it is only
   * read for the student's own row: the page (a smart component) owns the fetch and passes the
   * result down to the presentational detail. A query object is built only for the own row, so
   * opening anyone else's row never triggers a request (a presentational component never fetches).
   */
  private readonly selectedStreak = rxResource({
    params: () => {
      const sel = this.selected();
      const courseId = this.courseId();
      if (!sel || !courseId || !('studentId' in sel) || !this.isOwn(sel)) return undefined;
      // The session id (the fixture id may differ), the same the student's own progress uses.
      const studentId = this.auth.currentUser()?.id ?? sel.studentId;
      return { courseId, studentId };
    },
    stream: ({ params }) => this.roadmapData.getProgress(params.studentId, params.courseId),
  });

  /**
   * Resolved streak state for the detail: `null` before the own row asks (so the detail shows
   * nothing), loading while the resource reads, and the current/max pair or an error otherwise.
   * `null` data means unknown, never a real zero.
   */
  protected readonly selectedStreakInput = computed<StreakInput | null>(() => {
    this.selected();
    const failed = !!this.selectedStreak.error();
    if (!this.selectedStreak.hasValue() && !this.selectedStreak.isLoading() && !failed) {
      return null;
    }
    if (this.selectedStreak.hasValue() && !failed) {
      const progress = this.selectedStreak.value();
      return {
        loading: false,
        error: false,
        data: { current: progress.currentStreak, max: progress.maxStreak },
      };
    }
    if (failed) {
      return { loading: false, error: true, data: null };
    }
    return { loading: true, error: false, data: null };
  });

  protected openDetail(line: Line): void {
    this.selected.set(line.row);
  }

  protected retry(): void {
    this.reloadCount.update(count => count + 1);
  }

  protected goToMe(): void {
    if (this.hasActiveFilters()) {
      this.clearFilters();
    }
    this.studentScope.set('full');
    // The page is counted on the rows as shown (zones and column order), not as they came.
    const idx = this.filteredLines().findIndex(l => l.isMe);
    if (idx < 0) return;
    const scroll = (): void => {
      const el = document.querySelector('tr.me, .leaderboard-row.me, .ranking-card.me');
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    };
    const target = Math.floor(idx / PAGE_SIZE);
    if (this.page() === target) return scroll();
    this.page.set(target);
    afterNextRender(scroll, { injector: this.injector });
  }

  private toLine(r: RankingRow | RankingAnonRow, label: string, isMe: boolean): Line {
    return {
      position: r.position,
      label,
      isMe,
      photoUrl: r.photoUrl ?? null,
      level: r.nodeLevel,
      xp: r.xpTotal,
      avgScore: r.avgScore ?? null,
      badges: r.badges,
      fileNumber: 'fileNumber' in r ? r.fileNumber : null,
      mandatoryPct: r.mandatoryPassedPct,
      lostLives: r.lostLives,
      standing: standingOf(r),
      tiebreakKey: r.tiebreak ? TIEBREAK_KEY[r.tiebreak] : null,
      row: r,
    };
  }
}
