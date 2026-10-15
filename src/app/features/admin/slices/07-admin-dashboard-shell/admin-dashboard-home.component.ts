import { DOCUMENT, DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericIcon,
  GenericProgress,
  GenericSelectOption,
  GenericSkeleton,
  GenericStat,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';

import { CourseLookupService } from '../../data-access/course-lookup.service';
import { teamName } from '../../data-access/team-names';
import { AdminAuditService } from '../11-admin-audit/data-access/admin-audit.service';
import { AuditEntry } from '../11-admin-audit/data-access/admin-audit.models';
import { eventLabelKey } from '../11-admin-audit/data-access/audit-event-types';
import { CsatKpi } from '../15-kpi-dashboard/data-access/csat-kpi.models';
import { KpiDashboardService } from '../15-kpi-dashboard/data-access/kpi-dashboard.service';
import { TeacherPanel, countAtLevel } from '../16-teacher-panel/data-access/teacher-panel.models';
import { TeacherPanelService } from '../16-teacher-panel/data-access/teacher-panel.service';
import { buildAttentionItems } from './data-access/attention';
import { BackofficeStatusService } from './data-access/backoffice-status.service';
import { SearchableSelectComponent } from '../../ui/searchable-select/searchable-select.component';
import { AttentionQueueComponent } from './ui/attention-queue/attention-queue.component';

/** How a block of the overview is doing: its own request decides, so one failure hides nothing else. */
export type BlockState = 'loading' | 'error' | 'ready';

/** What the overview needs to know about a request to tell how its block is doing. */
interface RequestLike {
  error(): unknown;
  isLoading(): boolean;
  hasValue(): boolean;
}

/**
 * State of a block from its request.
 *
 * @param request resource behind the block; absent when the user cannot read it.
 * @param kept whether the block still holds data from an earlier read: a reload that is running or
 *   failed keeps it on screen (the overview polls, so a failed reload is routine).
 * @returns `error` when it failed with nothing to show, `loading` while it has nothing to show
 *   yet, `ready` otherwise.
 */
export function blockStateOf(request: RequestLike | undefined, kept = false): BlockState {
  if (!request || kept) {
    return 'ready';
  }
  if (request.error()) {
    return 'error';
  }
  return request.isLoading() && !request.hasValue() ? 'loading' : 'ready';
}

/** Most courses the satisfaction block lists; the screen with the whole list is one click away. */
const MAX_CSAT_COURSES = 3;

/** Latest changes listed next to the attention queue. */
const MAX_RECENT_CHANGES = 3;

/** How often an ADMIN's overview reads every block again while it stays open (as the data monitor). */
export const HOME_REFRESH_MS = 60_000;

/** One bar of a block: what it measures, how much, and the color of its tone. */
interface MeterRow {
  key: string;
  label: string;
  value: number;
  tone: 'primary' | 'gold' | 'success' | 'danger';
}

/**
 * Last value a request loaded fine. A reload in flight keeps it, and so does a failed one, as the
 * data monitor does: the block stays with the latest data instead of falling back to its error.
 */
function lastLoaded<T>(
  request: { hasValue(): boolean; value(): T | undefined } | undefined,
): () => T | undefined {
  // Resource.value() throws while the resource is in error: read it only through hasValue().
  return linkedSignal<T | undefined, T | undefined>({
    source: () => (request?.hasValue() ? request.value() : undefined),
    computation: (current, previous) => current ?? previous?.value,
  });
}

/** One line of the latest changes: when it happened and the readable name of the event. */
interface RecentChange {
  eventId: string;
  occurredAt: string;
  label: string;
}

/** Course id the platform marks the consolidated KPI with. */
const PLATFORM_COURSE = 'ALL';

const EMPTY_AUDIT_FILTERS = { resource: '', actorId: '', eventType: '', from: '', to: '' };

/**
 * Backoffice overview (/admin): what is wrong on the platform right now and where to go to fix it.
 * Every number comes from the backend; each block loads, fails and retries on its own.
 *
 * An ADMIN sees the status band, the attention queue and the charts. A GESTOR, who may enter /admin
 * but whose endpoints are ADMIN only, sees the links to the accounts they manage and triggers no request.
 */
@Component({
  selector: 'app-admin-dashboard-home',
  standalone: true,
  imports: [
    DatePipe,
    NgTemplateOutlet,
    RouterLink,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericIcon,
    GenericProgress,
    SearchableSelectComponent,
    GenericSkeleton,
    GenericStat,
    AttentionQueueComponent,
    TPipe,
  ],
  templateUrl: './admin-dashboard-home.component.html',
  styleUrl: './admin-dashboard-home.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [CourseLookupService],
})
export class AdminDashboardHomeComponent {
  private readonly permissions = inject(PermissionsService);
  private readonly courses = inject(CourseLookupService);
  private readonly i18n = inject(I18nPort);
  private readonly auth = inject(AuthService);
  private readonly status = inject(BackofficeStatusService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);

  /** Whether the health blocks apply: their endpoints answer 403 to anyone but an ADMIN. */
  readonly isAdmin = this.permissions.can('editGlobalConfig');
  readonly canManageUsers = this.permissions.can('manageUsers');
  readonly canManageWhitelist = this.permissions.can('manageWhitelist');

  private readonly kpiService = this.isAdmin ? inject(KpiDashboardService) : undefined;
  private readonly satisfaction = this.kpiService?.platformKpis;

  private readonly lastSatisfaction = lastLoaded(this.satisfaction);
  private readonly kpiList = computed<CsatKpi[]>(() => this.lastSatisfaction() ?? []);

  /** Courses the admin can look at: the ones that already show up in the surveys or in the alerts. */
  private readonly courseChoice = computed(() => {
    const alertsPerCourse = new Map<string, number>();
    for (const alert of this.status.alerts()) {
      if (alert.courseId && alert.courseId !== PLATFORM_COURSE) {
        alertsPerCourse.set(alert.courseId, (alertsPerCourse.get(alert.courseId) ?? 0) + 1);
      }
    }
    const ids = new Set<string>(alertsPerCourse.keys());
    for (const kpi of this.kpiList()) {
      if (kpi.courseId && kpi.courseId !== PLATFORM_COURSE) {
        ids.add(kpi.courseId);
      }
    }
    const busiest = [...alertsPerCourse].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    return { ids: [...ids].sort(), busiest };
  });

  /** Course whose risk is shown: the one with the most open alerts until the admin picks another. */
  readonly selectedCourse = linkedSignal<{ ids: string[]; busiest: string | null }, string | null>({
    source: this.courseChoice,
    computation: ({ ids, busiest }, previous) =>
      previous?.value && ids.includes(previous.value)
        ? previous.value
        : (busiest ?? ids[0] ?? null),
  });

  readonly courseOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return this.courseChoice()
      .ids.map(id => ({
        value: id,
        label: this.i18n.t('admin.backoffice.home.course.option', { name: this.courses.label(id) }),
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  });

  /** Name of the course on screen (its short id until T02 (Cursos) answers), for the risk hint. */
  readonly selectedCourseName = computed(() => {
    const id = this.selectedCourse();
    return id ? this.courses.label(id) : '';
  });

  private readonly panel = this.isAdmin
    ? inject(TeacherPanelService).panelResource(() => this.selectedCourse() ?? undefined)
    : undefined;

  private readonly audit = this.isAdmin
    ? inject(AdminAuditService).auditResource(() => ({ filters: EMPTY_AUDIT_FILTERS, offset: 0 }))
    : undefined;

  private readonly lastAudit = lastLoaded(this.audit);

  /** Last panel read for the course on screen; picking another course drops the old one. */
  private readonly lastPanel = linkedSignal<
    { course: string | null; panel: TeacherPanel | undefined },
    TeacherPanel | undefined
  >({
    source: () => ({
      course: this.selectedCourse(),
      panel: this.panel?.hasValue() ? this.panel.value() : undefined,
    }),
    computation: (current, previous) =>
      current.panel ?? (previous?.source.course === current.course ? previous.value : undefined),
  });

  // ── Block states ──────────────────────────────────────────────────────────────────────────────
  readonly alertsState = computed(() =>
    blockStateOf(this.status.activeAlerts, this.status.hasAlerts()),
  );
  readonly sourcesState = computed(() =>
    blockStateOf(this.status.freshness, this.status.hasSources()),
  );
  readonly satisfactionState = computed(() =>
    blockStateOf(this.satisfaction, this.lastSatisfaction() !== undefined),
  );
  readonly riskState = computed(() => blockStateOf(this.panel, this.lastPanel() !== undefined));
  readonly changesState = computed(() => blockStateOf(this.audit, this.lastAudit() !== undefined));

  /** Whether a reload failed while a block keeps showing older data (shown as "Sin actualizar"). */
  readonly refreshFailed = computed(
    () =>
      this.status.refreshFailed() ||
      (this.lastSatisfaction() !== undefined && Boolean(this.satisfaction?.error())) ||
      (this.lastPanel() !== undefined && Boolean(this.panel?.error())) ||
      (this.lastAudit() !== undefined && Boolean(this.audit?.error())),
  );

  /** The queue mixes alerts and sources: it waits for both and fails if either does. */
  readonly attentionState = computed<BlockState>(() => {
    const states = [this.alertsState(), this.sourcesState()];
    if (states.includes('error')) {
      return 'error';
    }
    return states.includes('loading') ? 'loading' : 'ready';
  });

  // ── Status band ───────────────────────────────────────────────────────────────────────────────
  readonly activeAlertCount = this.status.activeAlertCount;
  readonly staleSourceCount = this.status.staleSourceCount;

  private readonly riskCounts = computed(() => {
    const panel = this.lastPanel();
    return panel
      ? {
          high: countAtLevel(panel, 'RED'),
          medium: countAtLevel(panel, 'YELLOW'),
          low: countAtLevel(panel, 'GREEN'),
        }
      : null;
  });

  readonly highRiskStudents = computed(() => this.riskCounts()?.high ?? null);
  readonly studentsInCourse = computed(() => {
    const counts = this.riskCounts();
    return counts ? counts.high + counts.medium + counts.low : 0;
  });

  /** Where the risk link goes: the panel of the course on screen, or the course picker without one. */
  readonly riskRoute = computed(() => {
    const course = this.selectedCourse();
    return course ? ['/admin/reports/teacher', course] : ['/admin/reports/teacher'];
  });

  /** Consolidated satisfaction of the platform: the entry the backend marks as such, or the first. */
  private readonly consolidated = computed(
    () =>
      this.kpiList().find(kpi => kpi.courseId === null || kpi.courseId === PLATFORM_COURSE) ??
      this.kpiList()[0] ??
      null,
  );

  readonly satisfactionValue = computed(() => {
    const kpi = this.consolidated();
    return !kpi || kpi.insufficientSample || kpi.satisfiedPct === null
      ? '—'
      : `${Math.round(kpi.satisfiedPct)}%`;
  });

  readonly satisfactionHint = computed(() => {
    this.i18n.lang();
    const kpi = this.consolidated();
    if (!kpi) {
      return '';
    }
    return kpi.insufficientSample
      ? this.i18n.t('admin.backoffice.home.stats.csat.insufficient')
      : this.i18n.t('admin.backoffice.home.stats.csat.hint', { count: kpi.responses });
  });

  readonly sourceTotal = computed(() => this.status.sources().length);
  readonly sourcesUpToDate = computed(() => this.sourceTotal() - this.status.staleSourceCount());

  readonly dataHint = computed(() => {
    this.i18n.lang();
    const stale = this.status.staleSourceCount();
    return stale === 0
      ? this.i18n.t('admin.backoffice.home.stats.data.ok')
      : this.i18n.t('admin.backoffice.home.stats.data.stale', { count: stale });
  });

  // ── Attention queue ───────────────────────────────────────────────────────────────────────────
  readonly attention = computed(() => {
    this.i18n.lang();
    return buildAttentionItems(
      {
        alerts: this.status.alerts(),
        sources: this.status.sources(),
        highRiskStudents: this.highRiskStudents() ?? 0,
        riskCourseId: this.selectedCourse(),
        courseName: id => this.courses.label(id),
      },
      (key, params) => this.i18n.t(key, params),
    );
  });

  /** Welcome with the user's name, as on the generic home; the section title when it is unknown. */
  readonly greeting = computed(() => {
    this.i18n.lang();
    const user = this.auth.currentUser();
    return user
      ? this.i18n.t('admin.backoffice.home.greeting', {
          name: `${user.firstName} ${user.lastName}`,
        })
      : this.i18n.t('admin.backoffice.home.title');
  });

  readonly lede = computed(() => {
    this.i18n.lang();
    const total = this.attention().total;
    if (total === 0) {
      return this.i18n.t('admin.backoffice.home.lede.none');
    }
    return this.i18n.t(`admin.backoffice.home.lede.${total === 1 ? 'one' : 'many'}`, {
      count: total,
    });
  });

  // ── Bars ─────────────────────────────────────────────────────────────────────────────────────
  /** One bar per risk level of the course: its name and its count are text, color only adds to them. */
  readonly riskRows = computed<MeterRow[]>(() => {
    this.i18n.lang();
    const counts = this.riskCounts();
    if (!counts) {
      return [];
    }
    const label = (level: 'high' | 'medium' | 'low'): string =>
      this.i18n.t(`admin.backoffice.home.riskChart.${level}`);
    return [
      { key: 'high', label: label('high'), value: counts.high, tone: 'danger' },
      { key: 'medium', label: label('medium'), value: counts.medium, tone: 'gold' },
      { key: 'low', label: label('low'), value: counts.low, tone: 'success' },
    ];
  });

  /** Students of the course, the whole a risk bar is measured against (never 0, to keep the bar valid). */
  readonly riskMax = computed(() => Math.max(this.studentsInCourse(), 1));

  /** Satisfaction of the courses that have enough answers to show it, the least satisfied first. */
  readonly satisfactionRows = computed<MeterRow[]>(() =>
    this.kpiList()
      .filter(
        kpi =>
          kpi.courseId !== null &&
          kpi.courseId !== PLATFORM_COURSE &&
          !kpi.insufficientSample &&
          kpi.satisfiedPct !== null,
      )
      .map(kpi => ({
        key: kpi.courseId ?? '',
        label: this.courses.label(kpi.courseId ?? ''),
        value: Math.round(kpi.satisfiedPct ?? 0),
        tone: 'primary' as const,
      }))
      .sort((a, b) => a.value - b.value)
      .slice(0, MAX_CSAT_COURSES),
  );

  /** One row per source: how long it has been silent against how long it may be. */
  readonly freshnessRows = computed(() =>
    this.status.sources().map(source => {
      const max = Math.max(source.thresholdMinutes * 2, source.minutesSinceLastEvent ?? 0, 1);
      return {
        name: teamName(source.sourceTeam),
        minutes: source.minutesSinceLastEvent,
        stale: source.stale,
        max,
        value: Math.min(source.minutesSinceLastEvent ?? max, max),
      };
    }),
  );

  /** Latest audit changes, each named as the audit screen names it (the code when it has no name). */
  readonly recentChanges = computed<RecentChange[]>(() => {
    this.i18n.lang();
    return (this.lastAudit()?.items ?? []).slice(0, MAX_RECENT_CHANGES).map((entry: AuditEntry) => {
      const key = eventLabelKey(entry.eventType);
      return {
        eventId: entry.eventId,
        occurredAt: entry.occurredAt,
        label: key ? this.i18n.t(key) : entry.eventType,
      };
    });
  });

  // ── When the data was last read ───────────────────────────────────────────────────────────────
  readonly updatedAt = signal<Date | null>(null);

  readonly loading = computed(
    () =>
      this.status.loading() ||
      (this.satisfaction?.isLoading() ?? false) ||
      (this.panel?.isLoading() ?? false) ||
      (this.audit?.isLoading() ?? false),
  );

  /** Whether any request of the overview failed in its latest read. */
  private readonly anyFailed = computed(
    () =>
      this.status.failed() ||
      Boolean(this.satisfaction?.error()) ||
      Boolean(this.panel?.error()) ||
      Boolean(this.audit?.error()),
  );

  constructor() {
    // The courses the admin can pick, and the ones the satisfaction rows list, are shown by name.
    effect(() => {
      const ids = new Set(this.courseChoice().ids);
      for (const kpi of this.kpiList()) {
        if (kpi.courseId && kpi.courseId !== PLATFORM_COURSE) {
          ids.add(kpi.courseId);
        }
      }
      this.courses.request(ids);
    });
    // "Actualizado HH:mm" says when every block was last read fine: a failed read does not move it.
    effect(() => {
      const read =
        (this.status.activeAlerts?.hasValue() ?? false) ||
        (this.status.freshness?.hasValue() ?? false);
      if (this.isAdmin && read && !this.loading() && !this.anyFailed()) {
        untracked(() => this.updatedAt.set(new Date()));
      }
    });
    // The blocks are a live picture of the platform (open alerts, minutes without events), so an
    // overview left open reads them again on its own. A GESTOR has no blocks, so nothing is polled.
    // While the tab is hidden nobody looks at it: the tick is skipped, and the blocks are read
    // again as soon as the tab comes back.
    if (this.isAdmin) {
      let skippedTick = false;
      const timer = setInterval(() => {
        if (this.document.visibilityState === 'hidden') {
          skippedTick = true;
          return;
        }
        this.reloadAll();
      }, HOME_REFRESH_MS);
      const onVisibilityChange = (): void => {
        if (this.document.visibilityState === 'visible' && skippedTick) {
          skippedTick = false;
          this.reloadAll();
        }
      };
      this.document.addEventListener('visibilitychange', onVisibilityChange);
      this.destroyRef.onDestroy(() => {
        clearInterval(timer);
        this.document.removeEventListener('visibilitychange', onVisibilityChange);
      });
    }
  }

  /**
   * Picks the course whose risk is shown.
   *
   * @param courseId course the admin chose; an empty value is ignored.
   */
  selectCourse(courseId: string): void {
    if (courseId) {
      this.selectedCourse.set(courseId);
    }
  }

  /** Reads every block again; a request still in flight ignores the reload, so reads never pile up. */
  private reloadAll(): void {
    this.status.reload();
    this.satisfaction?.reload();
    this.panel?.reload();
    this.audit?.reload();
  }

  // Arrow functions: the shared error block of the template receives them as plain callbacks.

  /** Reads again the requests behind the attention queue and the freshness block. */
  readonly reloadAttention = (): void => this.status.reload();

  readonly reloadSatisfaction = (): void => {
    this.satisfaction?.reload();
  };

  readonly reloadRisk = (): void => {
    this.panel?.reload();
  };

  readonly reloadChanges = (): void => {
    this.audit?.reload();
  };
}
