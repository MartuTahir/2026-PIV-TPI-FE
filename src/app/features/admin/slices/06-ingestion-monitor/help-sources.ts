import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { INGESTION_MONITOR_HELP_TOPICS } from './help-topics';

/** Backend service that counts the events of each source and decides its state. */
const STATS_SERVICE =
  'tpi-backoffice@75412b86:src/main/java/ar/edu/utn/frc/tup/p4/reporting/services/impl/IngestionReportServiceImpl.java';

/** Seed of PAR-23, the freshness threshold (15 minutes). */
const PAR23_SEED =
  'tpi-backoffice@75412b86:src/main/resources/db/migration/V8__global_parameter_registry_metadata.sql (L3, L33)';

/** Slice of the screen, at the commit the definitions were checked against. */
const SLICE = '2026-PIV-TPI-FE@76a79545a:src/app/features/admin/slices/06-ingestion-monitor';

/** Page: the reload every 5 seconds, skipped while the tab is hidden. */
const PAGE = `${SLICE}/pages/ingestion-monitor-page/ingestion-monitor-page.component.ts`;

/** Overview: the counters of each source and the order by state. */
const SUMMARY_PANEL = `${SLICE}/ui/ingestion-summary-panel/ingestion-summary-panel.component.ts`;

/** Light of each source: the words of every state and the rule behind it. */
const HEALTH_BADGE = `${SLICE}/ui/source-health-badge/source-health-badge.component.ts`;

/** The definitions were written and approved by the person who implements the screen's help. */
const OWNER = 'defined by Máximo Cerquatti (Group 06, Backoffice), 2026-10-22';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic of
 * `INGESTION_MONITOR_HELP_TOPICS` and each entry for at least one source: a help without evidence
 * does not compile.
 */
export const INGESTION_MONITOR_HELP_SOURCES: Readonly<
  Record<keyof typeof INGESTION_MONITOR_HELP_TOPICS, HelpSources>
> = {
  dataMonitor: [
    `${STATS_SERVICE} (L58-59, L84-95, L188-204)`,
    `${PAGE} (L32-33, L291-307)`,
    `${SUMMARY_PANEL} (L77-79, L218-240)`,
    OWNER,
  ],
  sourceStates: [
    `${STATS_SERVICE} (L43-53, L133-152, L154-171, L206-223)`,
    PAR23_SEED,
    `${HEALTH_BADGE} (L7-8, L25-36, L54-88)`,
    `${SUMMARY_PANEL} (L382-407)`,
    OWNER,
  ],
};
