import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { KPI_DASHBOARD_HELP_TOPICS } from './help-topics';

/**
 * How the KPIs are computed: 4 and 5 stars over the answers, 1 and 2 over the answers, abstentions
 * apart, and values hidden below the PAR-18 minimum or before the survey closes.
 */
const CALCULATOR =
  'tpi-backoffice@d3b04d89:src/main/java/ar/edu/utn/frc/tup/p4/reporting/services/kpi/CsatKpiCalculator.java';

/** The privacy rules and formulas of the CSAT, as the Backoffice documents them. */
const PRIVACY_AND_FORMULAS = 'tpi-backoffice@d3b04d89:docs/Privacy/CSAT-PRIVACIDAD-Y-FORMULAS.md';

/** What the screen calls each value, the words the help quotes. */
const SCREEN_LABELS = '2026-PIV-TPI-FE@223e9143:src/assets/i18n/es.json (admin.kpiDashboard.kpi.*)';

/** The definitions were written and approved by the owner of the screen. */
const OWNER = 'defined by Máximo Cerquatti (Group 06, Backoffice), 2026-10-22';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic of
 * `KPI_DASHBOARD_HELP_TOPICS` and each entry for at least one source: a help without evidence does
 * not compile.
 */
export const KPI_DASHBOARD_HELP_SOURCES: Readonly<
  Record<keyof typeof KPI_DASHBOARD_HELP_TOPICS, HelpSources>
> = {
  satisfactionKpis: [
    `${CALCULATOR} (L8-10, L42-55, L74-81)`,
    PRIVACY_AND_FORMULAS,
    SCREEN_LABELS,
    OWNER,
  ],
  starDistribution: [`${CALCULATOR} (L74-78)`, PRIVACY_AND_FORMULAS, OWNER],
};
