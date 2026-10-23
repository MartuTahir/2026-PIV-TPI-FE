import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { ALERTS_HELP_TOPICS } from './help-topics';

/** Backend services of the alerts, at the commit the definitions were read. */
const BE = 'tpi-backoffice@68991dc8:src/main/java/ar/edu/utn/frc/tup/p4/reporting/services/impl';

/** Breach out of the range, Activa while it lasts, Inactiva when the value comes back. */
const ENGINE = `${BE}/AlertEvaluationEngine.java`;

/** Only the enabled thresholds; a platform threshold is measured in each course. */
const SYSTEM_EVALUATOR = `${BE}/AlertSystemEvaluatorImpl.java`;

/** The scheduled evaluation, every 15 minutes. */
const EVALUATOR = `${BE}/AlertEvaluatorServiceImpl.java`;

/** Default of the schedule. */
const PROPERTIES = 'tpi-backoffice@68991dc8:src/main/resources/application.properties (L225)';

/** Screen code, at the commit the definitions were checked against. */
const SLICE = '2026-PIV-TPI-FE@c3f5fa7d0:src/app/features/admin/slices/14-alerts';

/** "Notificar Alumnos" only on an active alert of a course not notified yet. */
const ALERTS_LIST = `${SLICE}/ui/active-alerts-list/active-alerts-list.component.ts`;

/** The definitions were written by the person who implements the screen's help. */
const OWNER = 'defined by Máximo Cerquatti (Group 06, Backoffice), 2026-10-22';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic of
 * `ALERTS_HELP_TOPICS` and each entry for at least one source: a help without evidence does not
 * compile.
 */
export const ALERTS_HELP_SOURCES: Readonly<Record<keyof typeof ALERTS_HELP_TOPICS, HelpSources>> = {
  // The configured duration is validated and stored, but the engine does not read it.
  alertsAndThresholds: [
    `${ENGINE} (L35-63, L101-126)`,
    `${SYSTEM_EVALUATOR} (L81-110)`,
    `${EVALUATOR} (L167-173)`,
    PROPERTIES,
    `${ALERTS_LIST} (L283-292, L301-308)`,
    OWNER,
  ],
};
