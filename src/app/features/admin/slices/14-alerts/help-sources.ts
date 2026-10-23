import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { ALERTS_HELP_TOPICS } from './help-topics';

/** When a value is out of range, and how an active alert is resolved when it comes back. */
const ENGINE =
  'tpi-backoffice@ebdf19a0:src/main/java/ar/edu/utn/frc/tup/p4/reporting/services/impl/AlertEvaluationEngine.java';

/** The periodic evaluation (every 15 minutes by default), which skips disabled thresholds. */
const EVALUATOR =
  'tpi-backoffice@ebdf19a0:src/main/java/ar/edu/utn/frc/tup/p4/reporting/services/impl/AlertEvaluatorServiceImpl.java';

/** Disabling or deleting a threshold resolves its active alerts. */
const THRESHOLDS =
  'tpi-backoffice@ebdf19a0:src/main/java/ar/edu/utn/frc/tup/p4/reporting/services/impl/AlertThresholdServiceImpl.java';

/** Where the screen draws the thresholds: indicator, course or platform, range and state. */
const TABLE =
  '2026-PIV-TPI-FE@b32a6925:src/app/features/admin/slices/14-alerts/ui/alert-threshold-table/alert-threshold-table.component.html';

/** An alert as a card or a table row: its state, the notify button and the notice once sent. */
const CARDS =
  '2026-PIV-TPI-FE@b32a6925:src/app/features/admin/slices/14-alerts/ui/active-alerts-list/active-alerts-list.component.html';

/** Owner of the screen who defined and approved the texts. */
const OWNER = 'defined by Bruno Gianoli (Group 06, Backoffice), 2026-10-22';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic of
 * `ALERTS_HELP_TOPICS` and each entry for at least one source: a help without evidence does not
 * compile.
 */
export const ALERTS_HELP_SOURCES: Readonly<Record<keyof typeof ALERTS_HELP_TOPICS, HelpSources>> = {
  thresholds: [
    `${TABLE} (L28-46)`,
    `${ENGINE} (L35-63)`,
    `${EVALUATOR} (L82-85, L106-107, L166-170)`,
    `${THRESHOLDS} (L112-118, L139-142, L191-204)`,
    OWNER,
  ],
  alerts: [
    `${CARDS} (L72-74, L104-135, L149-172)`,
    `${ENGINE} (L73-126, L153-166)`,
    `${THRESHOLDS} (L112-118, L191-204)`,
    `${EVALUATOR} (L209-245)`,
    OWNER,
  ],
};
