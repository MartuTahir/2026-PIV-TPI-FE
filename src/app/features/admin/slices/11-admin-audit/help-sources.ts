import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { ADMIN_AUDIT_HELP_TOPICS } from './help-topics';

/**
 * What the audit endpoint serves: the parameter history, with its two event types; a creation is
 * the first version of a definition no migration seeded, whoever wrote it.
 */
const CONTRACT = 'tpi-backoffice@d3b04d89:docs/Contracts/CONTRATOS.md';

/** A seeded definition is never a creation, so its first value shows as a change. */
const AUDIT_QUERY =
  'tpi-backoffice@d3b04d89:src/main/java/ar/edu/utn/frc/tup/p4/administration/services/impl/AdministrativeAuditQueryServiceImpl.java';

/** The platform also rewrites values on its own (`SYSTEM_ALIGN`), with a new version each time. */
const PLATFORM_ADJUSTMENTS =
  'tpi-backoffice@d3b04d89:src/main/resources/db/migration/V24__global_parameter_skillhub_alignment.sql';

/** Before is the previous version and after the one of the row; a creation lists its definition. */
const MAPPER =
  'tpi-backoffice@d3b04d89:src/main/java/ar/edu/utn/frc/tup/p4/administration/mappers/AuditEntryMapper.java';

/** Labels of the two event types on screen. */
const EVENT_TYPES =
  '2026-PIV-TPI-FE@d388c7a7:src/app/features/admin/slices/11-admin-audit/data-access/audit-event-types.ts';

/** Every author the platform writes as itself reads as "Sistema". */
const SYSTEM_ACTOR = '2026-PIV-TPI-FE@d388c7a7:src/app/features/admin/data-access/system-actor.ts';

/** One row per field of an object value. */
const DIFF_VIEW =
  '2026-PIV-TPI-FE@d388c7a7:src/app/features/admin/slices/11-admin-audit/data-access/audit-diff.view.ts';

/** "Cambió" on a changed row, and "nuevo registro" whenever there is no previous value. */
const DIFF_TABLE =
  '2026-PIV-TPI-FE@eaaf41da:src/app/features/admin/slices/11-admin-audit/ui/audit-diff/audit-diff.component.ts';

/** The definitions were written and approved by the owner of the screen. */
const OWNER =
  'defined by Máximo Cerquatti (Group 06, Backoffice), 2026-10-22, revised 2026-10-22 after review';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic of
 * `ADMIN_AUDIT_HELP_TOPICS` and each entry for at least one source: a help without evidence does
 * not compile.
 */
export const ADMIN_AUDIT_HELP_SOURCES: Readonly<
  Record<keyof typeof ADMIN_AUDIT_HELP_TOPICS, HelpSources>
> = {
  overview: [
    `${CONTRACT} (L98-102)`,
    `${AUDIT_QUERY} (L57, L152-176)`,
    `${PLATFORM_ADJUSTMENTS} (L14, L20)`,
    `${EVENT_TYPES} (L10-15, L111)`,
    `${SYSTEM_ACTOR} (L6)`,
    OWNER,
  ],
  beforeAfter: [
    `${MAPPER} (L44-45, L55-79)`,
    `${DIFF_VIEW} (L46-49, L61)`,
    `${DIFF_TABLE} (L47-51, L87-101)`,
    OWNER,
  ],
};
