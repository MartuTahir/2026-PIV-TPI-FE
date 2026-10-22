import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help of the satisfaction KPI screen: one beside the page heading (what the four cards say and
 * when they are hidden), one beside the distribution heading and one beside the period of the
 * CSV. The texts live in the `admin.kpiDashboard.help.*` dictionaries. The cards have no help of
 * their own because the kit draws their labels inside, so the page heading explains them. The
 * evidence behind each text is in `help-sources.ts`, which only the spec reads, so it does not
 * travel in the bundle.
 */
export const KPI_DASHBOARD_HELP_TOPICS: Readonly<
  Record<'satisfactionKpis' | 'starDistribution' | 'csvPeriod', HelpTopic>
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
    stepKeys: [
      'admin.kpiDashboard.help.starDistribution.step1',
      'admin.kpiDashboard.help.starDistribution.step2',
    ],
  },
  csvPeriod: {
    id: 'csvPeriod',
    titleKey: 'admin.kpiDashboard.help.csvPeriod.title',
    stepKeys: [
      'admin.kpiDashboard.help.csvPeriod.step1',
      'admin.kpiDashboard.help.csvPeriod.step2',
    ],
  },
};
