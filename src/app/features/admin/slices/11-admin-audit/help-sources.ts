import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { ADMIN_AUDIT_HELP_TOPICS } from './help-topics';

/** What the audit endpoint serves: the parameter history, with its two event types and the seeds. */
const CONTRACT = 'tpi-backoffice@d3b04d89:docs/Contracts/CONTRATOS.md';

/** Author written by every seed migration, shown on screen as "Sistema". */
const SEED_AUTHOR =
  'tpi-backoffice@d3b04d89:src/main/java/ar/edu/utn/frc/tup/p4/administration/services/impl/AdministrativeAuditQueryServiceImpl.java';

/** Before is the previous version and after the one of the row; a creation has no before. */
const MAPPER =
  'tpi-backoffice@d3b04d89:src/main/java/ar/edu/utn/frc/tup/p4/administration/mappers/AuditEntryMapper.java';

/** Labels of the two event types and of the system author on screen. */
const EVENT_TYPES =
  '2026-PIV-TPI-FE@d388c7a7:src/app/features/admin/slices/11-admin-audit/data-access/audit-event-types.ts';

/** Which authors read as the platform itself. */
const SYSTEM_ACTOR = '2026-PIV-TPI-FE@d388c7a7:src/app/features/admin/data-access/system-actor.ts';

/** One row per field of an object value, and when a row says "Cambió". */
const DIFF_VIEW =
  '2026-PIV-TPI-FE@d388c7a7:src/app/features/admin/slices/11-admin-audit/data-access/audit-diff.view.ts';

/** The definitions were written and approved by the owner of the screen. */
const OWNER = 'defined by Máximo Cerquatti (Group 06, Backoffice), 2026-10-22';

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
    `${CONTRACT} (L98-101)`,
    `${SEED_AUTHOR} (L57)`,
    `${EVENT_TYPES} (L10-15, L111)`,
    `${SYSTEM_ACTOR} (L6)`,
    OWNER,
  ],
  beforeAfter: [`${MAPPER} (L44-45, L76-77)`, `${DIFF_VIEW} (L46-49, L75, L87)`, OWNER],
};
