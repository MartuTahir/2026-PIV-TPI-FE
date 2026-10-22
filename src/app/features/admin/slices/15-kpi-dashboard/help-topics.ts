import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help of the satisfaction KPIs (HC-07): one beside the page heading, in place of the line that
 * described the screen, and one beside the distribution by stars. The texts live in the
 * `admin.kpiDashboard.help.*` dictionaries. The evidence behind each text is in
 * `help-sources.ts`, which only the spec reads, so it does not travel in the bundle.
 */
export const KPI_DASHBOARD_HELP_TOPICS: Readonly<
  Record<'satisfactionKpis' | 'starDistribution', HelpTopic>
> = {
  satisfactionKpis: {
    id: 'satisfactionKpis',
    titleKey: 'admin.kpiDashboard.help.satisfactionKpis.title',
    stepKeys: [
      'admin.kpiDashboard.help.satisfactionKpis.step1',
      'admin.kpiDashboard.help.satisfactionKpis.step2',
      'admin.kpiDashboard.help.satisfactionKpis.step3',
    ],
  },
  starDistribution: {
    id: 'starDistribution',
    titleKey: 'admin.kpiDashboard.help.starDistribution.title',
    stepKeys: ['admin.kpiDashboard.help.starDistribution.step1'],
  },
};
