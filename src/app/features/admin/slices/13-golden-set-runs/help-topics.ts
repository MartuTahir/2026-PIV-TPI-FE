import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/**
 * Help of the calibration runs screen, beside the page heading: what a run does, what MAE and the
 * largest single error measure, and when a run is approved. It replaces the lines under the
 * heading and the "¿Cómo leer una corrida?" disclosure. The texts live in the
 * `admin.calibration.runs.help.calibrationRuns.*` dictionaries; the words of each verdict in the
 * run detail stay as they were. The evidence behind the text is in `help-sources.ts`, which only
 * the spec reads, so it does not travel in the bundle.
 */
export const GOLDEN_SET_RUNS_HELP_TOPICS: Readonly<Record<'calibrationRuns', HelpTopic>> = {
  calibrationRuns: {
    id: 'calibrationRuns',
    titleKey: 'admin.calibration.runs.help.calibrationRuns.title',
    stepKeys: [
      'admin.calibration.runs.help.calibrationRuns.step1',
      'admin.calibration.runs.help.calibrationRuns.step2',
      'admin.calibration.runs.help.calibrationRuns.step3',
    ],
  },
};
