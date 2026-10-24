import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help of the dynamic report builder, beside the page heading while the builder tab is open: how a
 * report is defined, the limits of its period and who sees a template. The texts live in the
 * `admin.reportBuilder.help.*` dictionaries. It does not reuse "Período de los reportes" of the
 * system settings: the report engine keeps its own limits and does not read that setting. The
 * evidence behind the text is in `help-sources.ts`, which only the spec reads, so it does not
 * travel in the bundle.
 */
export const REPORT_BUILDER_HELP_TOPICS: Readonly<Record<'reportBuilder', HelpTopic>> = {
  reportBuilder: {
    id: 'reportBuilder',
    titleKey: 'admin.reportBuilder.help.reportBuilder.title',
    stepKeys: [
      'admin.reportBuilder.help.reportBuilder.step1',
      'admin.reportBuilder.help.reportBuilder.step2',
      'admin.reportBuilder.help.reportBuilder.step3',
    ],
  },
};
