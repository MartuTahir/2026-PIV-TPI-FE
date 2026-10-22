import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { KPI_DASHBOARD_HELP_TOPICS } from './help-topics';

/** Document that explains the CSAT formulas, the states and the PAR-18 threshold. */
const CSAT_DOC = 'tpi-backoffice@d3b04d894:docs/Privacy/CSAT-PRIVACIDAD-Y-FORMULAS.md';

/** Seed of PAR-18, the minimum number of answers to show the percentages (5 by default). */
const PAR18_SEED =
  'tpi-backoffice@d3b04d894:src/main/resources/db/migration/V2__global_parameter.sql';

/** Screen the definitions were checked against, at the commit they were read from. */
const SCREEN = '2026-PIV-TPI-FE@2bbec9659:src/app/features/admin/slices/15-kpi-dashboard';

/** Template of the page: labels of the four cards, the distribution and the period fields. */
const PAGE_HTML = `${SCREEN}/pages/kpi-dashboard-page/kpi-dashboard-page.component.html`;

/** Logic of the page: the period is validated for the CSV only. */
const PAGE_TS = `${SCREEN}/pages/kpi-dashboard-page/kpi-dashboard-page.component.ts`;

/** Service: the KPIs are read without a period, only the CSV sends it. */
const SERVICE = `${SCREEN}/data-access/kpi-dashboard.service.ts`;

/** Format of the values: a hidden value is drawn as a dash. */
const KPI_FORMAT = '2026-PIV-TPI-FE@2bbec9659:src/app/features/admin/utils/kpi-format.util.ts';

/** Default and minimum days of a period. */
const DATE_RANGE = '2026-PIV-TPI-FE@2bbec9659:src/app/features/admin/utils/date-range.util.ts';

/** The definitions were written and approved by the owner of the screen. */
const OWNER = 'defined by Joaquín Cortez (Group 06, Backoffice), 2026-10-21';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic of
 * `KPI_DASHBOARD_HELP_TOPICS` and each entry for at least one source: a help without evidence
 * does not compile.
 */
export const KPI_DASHBOARD_HELP_SOURCES: Readonly<
  Record<keyof typeof KPI_DASHBOARD_HELP_TOPICS, HelpSources>
> = {
  satisfactionKpis: [
    `${CSAT_DOC} (L58-71, L94-104, L137)`,
    `${PAR18_SEED} (L37)`,
    `${PAGE_HTML} (L134-152)`,
    `${KPI_FORMAT} (L1-12)`,
    OWNER,
  ],
  starDistribution: [`${CSAT_DOC} (L104)`, `${PAGE_HTML} (L155-176)`, OWNER],
  csvPeriod: [
    `${SERVICE} (L45-47, L75-88)`,
    `${DATE_RANGE} (L9, L12)`,
    `${PAGE_TS} (L140-165)`,
    OWNER,
  ],
};
