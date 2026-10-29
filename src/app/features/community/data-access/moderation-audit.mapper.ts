import type { CohortRole, ModerationAuditItem, ModerationAuditPage } from './community.models';

/**
 * One audit entry as the backend sends it (`ModerationAuditItemResponse`), after the
 * case-converter interceptor turned it to camelCase. The role travels as
 * `moderatorSystemRole` and the delegation as `isCohortModeratorDelegation`; the older names
 * are still read so a backend that already speaks the front's names keeps working.
 */
interface RawAuditItem {
  readonly id: string;
  readonly cohortId?: string;
  readonly createdAt: string;
  readonly moderatorUserId: string;
  readonly moderatorDisplayName?: string | null;
  readonly moderatorSystemRole?: CohortRole | null;
  readonly moderatorRole?: CohortRole | null;
  readonly isCohortModeratorDelegation?: boolean | null;
  readonly isDelegated?: boolean | null;
  readonly action: string;
  readonly targetType: ModerationAuditItem['targetType'];
  readonly targetId: string;
  readonly targetPostId?: string | null;
  readonly targetExcerpt?: string | null;
  readonly reason?: string | null;
}

interface RawAuditPage {
  readonly items?: readonly RawAuditItem[] | null;
  readonly page?: number;
  readonly size?: number;
  readonly total?: number;
}

/**
 * Reads one page of the moderation audit into the front's model.
 *
 * @param raw Response body of `GET /cohorts/{id}/moderation-audit`.
 * @returns The page with each entry normalized.
 */
export function toModerationAuditPage(raw: unknown): ModerationAuditPage {
  const page = (raw ?? {}) as RawAuditPage;
  return {
    items: (page.items ?? []).map(toModerationAuditItem),
    page: page.page ?? 0,
    size: page.size ?? 0,
    total: page.total ?? 0,
  };
}

function toModerationAuditItem(item: RawAuditItem): ModerationAuditItem {
  return {
    id: item.id,
    cohortId: item.cohortId ?? '',
    createdAt: item.createdAt,
    moderatorUserId: item.moderatorUserId,
    moderatorDisplayName: item.moderatorDisplayName ?? null,
    moderatorRole: item.moderatorSystemRole ?? item.moderatorRole ?? null,
    isDelegated: item.isCohortModeratorDelegation ?? item.isDelegated ?? false,
    action: item.action,
    targetType: item.targetType,
    targetId: item.targetId,
    targetPostId: item.targetPostId ?? null,
    targetExcerpt: item.targetExcerpt ?? null,
    reason: item.reason ?? null,
  };
}
