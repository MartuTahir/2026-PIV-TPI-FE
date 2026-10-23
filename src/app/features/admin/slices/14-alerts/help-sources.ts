import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { ALERTS_HELP_TOPICS } from './help-topics';

/** Definition of indicators, thresholds and alerts in reporting models. */
const MODELS =
  '2026-PIV-TPI-FE:src/app/features/admin/slices/14-alerts/data-access/alerts.models.ts (AlertIndicator, AlertThreshold, Alert)';

/** Endpoints and services handling threshold configuration and alert notifications. */
const SERVICE =
  '2026-PIV-TPI-FE:src/app/features/admin/slices/14-alerts/data-access/alerts.service.ts';

/** Notification modal displaying affected students and allowing teachers/admins to send notices. */
const NOTIFY_MODAL =
  '2026-PIV-TPI-FE:src/app/features/admin/slices/14-alerts/ui/alert-notify-modal/alert-notify-modal.component.ts';

/** The definition was written and approved for Group 06. */
const OWNER = 'defined by Regina Cerasulo (Group 06, Backoffice), 2026-10-22';

/**
 * Evidence behind the text of each help topic in 14-alerts.
 * Only the spec and the documentation read this file, so nothing here travels in the bundle.
 * The type asks for one entry per topic of `ALERTS_HELP_TOPICS` and each entry for at least one
 * source: a help without evidence does not compile.
 */
export const ALERTS_HELP_SOURCES: Readonly<Record<keyof typeof ALERTS_HELP_TOPICS, HelpSources>> = {
  overview: [MODELS, SERVICE, NOTIFY_MODAL, OWNER],
};
