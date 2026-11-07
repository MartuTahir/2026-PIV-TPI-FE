import { I18nParams } from '../../../../../core/i18n/i18n.models';

import { teamName } from '../../../data-access/team-names';
import { Alert } from '../../14-alerts/data-access/alerts.models';
import { SourceIngestionStats } from '../../06-ingestion-monitor/data-access/ingestion-event.model';

/** Most items the overview lists; the rest is one click away in the alerts screen. */
export const MAX_ATTENTION_ITEMS = 5;

const KEYS = 'admin.backoffice.home.attention';

export type AttentionKind = 'alert' | 'risk' | 'stale';

/** Something the admin should look at, already written in the user's language. */
export interface AttentionItem {
  id: string;
  kind: AttentionKind;
  /** `danger` is something that is already wrong; `warning`, something that is about to be. */
  severity: 'danger' | 'warning';
  title: string;
  detail: string;
  /** Verb phrase of the link. */
  action: string;
  route: string;
  /** Query of the link: an alert opens the alerts tab, not the thresholds the page opens on. */
  queryParams?: Record<string, string>;
}

/** Query that opens the alerts screen on its list of alerts (`AlertsPageComponent.tab`). */
export const ALERTS_TAB_QUERY: Readonly<Record<string, string>> = { tab: 'alerts' };

export interface AttentionInput {
  alerts: readonly Alert[];
  sources: readonly SourceIngestionStats[];
  /** Students at high risk in the course the overview is showing. */
  highRiskStudents: number;
  /** Course the risk figure belongs to, or null for the whole platform. */
  riskCourseId: string | null;
  /** Readable name of a course id; "unnamed course" when omitted, never the id itself. */
  courseName?: (courseId: string) => string;
  /**
   * Keeps a route inside the organization URL namespace (`/o/:org/...`) the overview is in; as is
   * when omitted. Without it, a link from an organization would land outside of it.
   */
  scope?: (path: string) => string;
}

export interface AttentionQueue {
  /** What fits on the overview, most urgent first. */
  items: AttentionItem[];
  /** Everything that needs attention, including what was left out of `items`. */
  total: number;
  /** How many were left out. */
  hidden: number;
}

/** Translates a key; the overview passes its i18n port, a spec passes a stub. */
export type Translate = (key: string, params?: I18nParams) => string;

/**
 * Time elapsed since a moment, as the unit and amount a sentence needs.
 *
 * @param minutes minutes elapsed.
 * @returns the unit to use and how many of it.
 */
export function agoOf(minutes: number): { unit: 'minutes' | 'hours' | 'days'; count: number } {
  const rounded = Math.max(0, Math.round(minutes));
  if (rounded < 60) {
    return { unit: 'minutes', count: rounded };
  }
  if (rounded < 60 * 24) {
    return { unit: 'hours', count: Math.round(rounded / 60) };
  }
  return { unit: 'days', count: Math.round(rounded / (60 * 24)) };
}

/** "47 min ago", "3 h ago", "2 days ago", in the user's language. */
function ago(minutes: number, t: Translate): string {
  const { unit, count } = agoOf(minutes);
  return t(`admin.backoffice.home.ago.${unit}`, { count });
}

/** Position of a kind among the ones with the same severity: alerts, then risk, then sources. */
const KIND_ORDER: Record<AttentionKind, number> = { alert: 0, risk: 1, stale: 2 };

/**
 * Whether a source from the freshness endpoint has real ingestion data (events or failures) rather
 * than being an uninitialized or idle catalog entry that has never published any events.
 *
 * @param source per-source ingestion counters and freshness.
 * @returns true when the source has reported activity or failures.
 */
export function hasSourceActivity(source: SourceIngestionStats): boolean {
  return (
    source.minutesSinceLastEvent !== null ||
    source.lastEventAt !== null ||
    source.eventsProcessed > 0 ||
    source.deadLettered > 0
  );
}

interface Ranked {
  item: AttentionItem;
  /** Larger means older or longer without events, which is more urgent inside a kind. */
  age: number;
}

/**
 * Builds the list of things that need the admin's attention: open alerts, sources that stopped
 * sending events and the students at high risk. Danger comes before warning, and inside each kind
 * the oldest comes first.
 *
 * @param input what the overview knows about the platform.
 * @param t translates a key into the user's language.
 * @param now moment the age of an alert is measured against, in milliseconds.
 * @returns the items to list and how many were left out.
 */
export function buildAttentionItems(
  input: AttentionInput,
  t: Translate,
  now: number = Date.now(),
): AttentionQueue {
  const ranked: Ranked[] = [];
  const courseName = input.courseName ?? ((): string => t('admin.courseCatalog.unnamed'));
  const scope = input.scope ?? ((path: string): string => path);

  for (const alert of input.alerts) {
    const elapsed = Math.max(0, (now - Date.parse(alert.triggeredAt)) / 60_000);
    const value = String(alert.currentValue);
    const when = ago(Number.isNaN(elapsed) ? 0 : elapsed, t);
    ranked.push({
      age: Number.isNaN(elapsed) ? 0 : elapsed,
      item: {
        id: `alert-${alert.id}`,
        kind: 'alert',
        severity: 'danger',
        title: t(`${KEYS}.alert.title`, {
          indicator: t(`admin.backoffice.home.indicators.${alert.indicator}`),
        }),
        detail: alert.courseId
          ? t(`${KEYS}.alert.detailCourse`, { course: courseName(alert.courseId), value, when })
          : t(`${KEYS}.alert.detailPlatform`, { value, when }),
        action: t(`${KEYS}.alert.action`),
        route: scope('/admin/alerts'),
        queryParams: { ...ALERTS_TAB_QUERY },
      },
    });
  }

  if (input.highRiskStudents > 0) {
    const count = input.highRiskStudents;
    ranked.push({
      age: 0,
      item: {
        id: 'risk',
        kind: 'risk',
        severity: 'danger',
        // With no course the figure is the whole platform's, which counts enrollments.
        title: t(
          `${KEYS}.risk.${input.riskCourseId ? 'title' : 'titlePlatform'}${count === 1 ? 'One' : 'Many'}`,
          { count },
        ),
        detail: input.riskCourseId
          ? t(`${KEYS}.risk.detail`, { course: courseName(input.riskCourseId) })
          : t(`${KEYS}.risk.detailPlatform`),
        action: t(`${KEYS}.risk.action`),
        route: scope(
          input.riskCourseId
            ? `/admin/reports/teacher/${encodeURIComponent(input.riskCourseId)}`
            : '/admin/reports/teacher',
        ),
      },
    });
  }

  for (const source of input.sources.filter(
    candidate => candidate.stale && hasSourceActivity(candidate),
  )) {
    const silent = source.minutesSinceLastEvent;
    ranked.push({
      age: silent ?? Number.MAX_SAFE_INTEGER,
      item: {
        id: `stale-${source.sourceTeam}`,
        kind: 'stale',
        severity: 'warning',
        title: t(`${KEYS}.stale.title`, { source: teamName(source.sourceTeam, key => t(key)) }),
        detail:
          silent === null
            ? t(`${KEYS}.stale.detailNever`, { threshold: source.thresholdMinutes })
            : t(`${KEYS}.stale.detail`, {
                when: ago(silent, t),
                threshold: source.thresholdMinutes,
              }),
        action: t(`${KEYS}.stale.action`),
        route: scope('/admin/ingestion'),
        queryParams:
          source.deadLettered > 0
            ? { view: 'errors', source: source.sourceTeam }
            : { source: source.sourceTeam },
      },
    });
  }

  ranked.sort(
    (a, b) =>
      Number(a.item.severity === 'warning') - Number(b.item.severity === 'warning') ||
      KIND_ORDER[a.item.kind] - KIND_ORDER[b.item.kind] ||
      b.age - a.age,
  );

  return {
    items: ranked.slice(0, MAX_ATTENTION_ITEMS).map(entry => entry.item),
    total: ranked.length,
    hidden: Math.max(0, ranked.length - MAX_ATTENTION_ITEMS),
  };
}
