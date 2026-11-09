import type { HelpSources } from '../../core/ui/help-hint/help-hint.models';

import type { PRIVACY_HELP_TOPICS } from './help-topics';

const PLAN = 'ARCO plan (comencemos-con-la-planificacion-zazzy-sketch)';
const TERMS = 'tpi-legal/legal-output/tyc-v1.0.0/secciones (clause 9, data protection)';
const CONTRACT = 'tpi-users openapi-privacy.json (feature/privacy-erasure)';
const PENDING = 'draft written by Claude from these sources, pending approval of the course staff';

/** Where each definition comes from; read only by the spec, so it does not travel in the bundle. */
export const PRIVACY_HELP_SOURCES: Readonly<Record<keyof typeof PRIVACY_HELP_TOPICS, HelpSources>> =
  {
    deadline: [`${PLAN} sections 5.1 and 5.2`, `${TERMS}`, PENDING],
    categories: [`${PLAN} section 4`, PENDING],
    objections: [`${PLAN} section 3.3`, PENDING],
    aiConsent: [`${PLAN} section 3.3 (inferred for the exact wording)`, PENDING],
    elevation: [`${PLAN} section 8`, PENDING],
    retention: [`${PLAN} sections 4 and 10.2`, PENDING],
    batches: [`${PLAN} section 5.4`, `${CONTRACT}`, PENDING],
    sweep: [`${CONTRACT}`, PENDING],
  };
