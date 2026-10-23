import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { INGESTION_MONITOR_HELP_TOPICS } from './help-topics';

/** Freshness, error ratio and health light of each team, as the backend computes them. */
const REPORT =
  'tpi-backoffice@ebdf19a0:src/main/java/ar/edu/utn/frc/tup/p4/reporting/services/impl/IngestionReportServiceImpl.java';

/** What each counter of a team counts. */
const COUNTER =
  'tpi-backoffice@ebdf19a0:src/main/java/ar/edu/utn/frc/tup/p4/reporting/entities/IngestionCounter.java';

/** Only a processed event is stored; a duplicate or a failed one only adds to its counter. */
const RECORDER =
  'tpi-backoffice@ebdf19a0:src/main/java/ar/edu/utn/frc/tup/p4/reporting/services/impl/IngestionRecorderImpl.java';

/** Definition of PAR-23, the freshness threshold (15 minutes by default, from 1 to 120). */
const PAR23 =
  'tpi-backoffice@ebdf19a0:src/main/resources/db/migration/V35__parameter_definitions.sql';

/** Where the screen draws the cards and the table, their order and their counters. */
const PANEL =
  '2026-PIV-TPI-FE@025e3a50:src/app/features/admin/slices/06-ingestion-monitor/ui/ingestion-summary-panel/ingestion-summary-panel.component.ts';

/** Labels of the light and the rule of each one. */
const BADGE =
  '2026-PIV-TPI-FE@025e3a50:src/app/features/admin/slices/06-ingestion-monitor/ui/source-health-badge/source-health-badge.component.ts';

/** Columns of the events table and the readable name of each event. */
const TABLE =
  '2026-PIV-TPI-FE@025e3a50:src/app/features/admin/slices/06-ingestion-monitor/ui/ingestion-events-table/ingestion-events-table.component.ts';

/** Number of events the screen asks for. */
const MODEL =
  '2026-PIV-TPI-FE@025e3a50:src/app/features/admin/slices/06-ingestion-monitor/data-access/ingestion-event.model.ts';

/** Owner of the screen who defined and approved the texts. */
const OWNER = 'defined by Bruno Gianoli (Group 06, Backoffice), 2026-10-22';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic of
 * `INGESTION_MONITOR_HELP_TOPICS` and each entry for at least one source: a help without evidence
 * does not compile.
 */
export const INGESTION_MONITOR_HELP_SOURCES: Readonly<
  Record<keyof typeof INGESTION_MONITOR_HELP_TOPICS, HelpSources>
> = {
  sources: [
    `${PANEL} (L77-79, L171-283, L344-360, L383-407)`,
    `${COUNTER} (L32-42)`,
    `${REPORT} (L56-57, L83-85, L169-185)`,
    OWNER,
  ],
  health: [
    `${REPORT} (L41-51, L135-152, L187-204)`,
    `${PAR23} (L151-154)`,
    `${BADGE} (L55-88)`,
    OWNER,
  ],
  events: [`${TABLE} (L78-92, L102)`, `${MODEL} (L2)`, `${RECORDER} (L49-55, L68-80)`, OWNER],
};
