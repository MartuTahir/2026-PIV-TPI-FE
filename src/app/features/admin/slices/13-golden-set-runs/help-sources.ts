import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { GOLDEN_SET_RUNS_HELP_TOPICS } from './help-topics';

/** Code of the llm-service (Tema 07), at the commit it was read. */
const LLM = 'tpi-llm@81dedd07:app/src/main/java/ar/edu/utn/frc/tup/piv/llm';

/** MAE, largest single error and the limits that approve a run (5 and 10, scores from 0 to 100). */
const METRICS = `${LLM}/domain/CalibrationMetrics.java`;

/** Verdict of a finished run: PAR14_NOT_MET when it missed the limits. */
const VERDICT = `${LLM}/application/service/CalibrationVerdict.java`;

/** A run that finished and missed the limits stays FAILED and gets that code and its reason. */
const EXECUTOR = `${LLM}/application/service/RealCalibrationExecutor.java`;

/** Page: a run that failed with a reason reads "Con error", unless it missed the limits (#1068). */
const PAGE =
  '2026-PIV-TPI-FE@76a79545a:src/app/features/admin/slices/13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component.ts';

/** The definitions were written and approved by the person who implements the screen's help. */
const OWNER = 'defined by Máximo Cerquatti (Group 06, Backoffice), 2026-10-22';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic of
 * `GOLDEN_SET_RUNS_HELP_TOPICS` and each entry for at least one source: a help without evidence
 * does not compile.
 */
export const GOLDEN_SET_RUNS_HELP_SOURCES: Readonly<
  Record<keyof typeof GOLDEN_SET_RUNS_HELP_TOPICS, HelpSources>
> = {
  // llm-service keeps 5 and 10 in its code and does not read PAR-14, so the text names no parameter.
  calibrationRuns: [
    `${METRICS} (L13-21, L29-58)`,
    `${VERDICT} (L12-14, L63-66)`,
    `${EXECUTOR} (L288, L372, L391-404)`,
    `${PAGE} (L255-270)`,
    OWNER,
  ],
};
