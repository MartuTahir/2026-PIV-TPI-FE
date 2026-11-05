import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help of the dynamic report builder. `reportBuilder` sits beside the page heading while the
 * builder tab is open: how a report is defined, the limits of its period and who sees a template.
 * `surveyMetrics` sits beside the heading of the results when the report has a survey metric: why a
 * cell can read "—" and what the period and the total do. The texts live in the
 * `admin.reportBuilder.help.*` dictionaries. It does not reuse "Período de los reportes" of the
 * system settings: the report engine keeps its own limits and does not read that setting. The
 * evidence behind the text is in `help-sources.ts`, which only the spec reads, so it does not
 * travel in the bundle.
 */
export const REPORT_BUILDER_HELP_TOPICS: Readonly<
  Record<'reportBuilder' | 'surveyMetrics', HelpTopic>
> = {
  reportBuilder: {
    id: 'reportBuilder',
    titleKey: 'admin.reportBuilder.help.reportBuilder.title',
    stepKeys: [
      'admin.reportBuilder.help.reportBuilder.step1',
      'admin.reportBuilder.help.reportBuilder.step2',
      'admin.reportBuilder.help.reportBuilder.step3',
    ],
  },
  surveyMetrics: {
    id: 'surveyMetrics',
    titleKey: 'admin.reportBuilder.help.surveyMetrics.title',
    stepKeys: [
      'admin.reportBuilder.help.surveyMetrics.step1',
      'admin.reportBuilder.help.surveyMetrics.step2',
      'admin.reportBuilder.help.surveyMetrics.step3',
    ],
  },
};
