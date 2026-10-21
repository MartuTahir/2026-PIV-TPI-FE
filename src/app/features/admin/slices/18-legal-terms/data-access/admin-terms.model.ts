import { LangCode } from '../../../../../core/i18n';
import { Role } from '../../../../../core/models/auth.model';

/** Content in every locale the admin filled in; only the fallback locale is mandatory. */
export type LocalizedText = Partial<Record<LangCode, string>>;

export type AdminTermsVersionStatus = 'DRAFT' | 'SCHEDULED' | 'ACTIVE' | 'RETIRED';

export type AdminTermsSections = Record<Role, LocalizedText>;

/** One terms version as the admin endpoints see it: every locale and role at once. */
export interface AdminTermsVersion {
  id: string;
  versionCode?: string;
  status: AdminTermsVersionStatus;
  sections: AdminTermsSections;
  changeSummary: LocalizedText;
  effectiveFrom: string | null;
  enforcementDate: string | null;
  createdAt?: string;
  retiredAt?: string | null;
}

/** Body of `POST`/`PATCH /admin/legal/terms-versions(/{id})`. */
export interface AdminTermsVersionRequest {
  /** Admin-chosen public identifier (e.g. "v2") — required on POST, ignored/absent on PATCH. */
  versionCode?: string;
  sections: AdminTermsSections;
  changeSummary: LocalizedText;
}

/** Body of `POST /admin/legal/terms-versions/{id}/schedule`. */
export interface ScheduleTermsVersionRequest {
  /** ISO instant (UTC) — converted from the admin's local date/time at the edge. */
  effectiveFrom: string;
  /** ISO instant (UTC), or null/omitted when this version should never block. */
  enforcementDate?: string | null;
}

export interface LegalSettings {
  minDaysBetweenVersions: number;
  fallbackLocale: LangCode;
}

/** `409` of `.../schedule` when the cooldown (DEC-T05) has not elapsed yet. */
export interface ScheduleCooldownError {
  nextAllowedDate: string;
}

/** Builds an empty per-role section map, one empty `LocalizedText` per role. */
export function emptySections(): AdminTermsSections {
  return { STUDENT: {}, PROFESSOR: {}, GESTOR: {}, ADMIN: {} };
}
