import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';

import type { EVIDENCE_HELP_TOPICS } from './help-topics';

const REPO = '2026-PIV-TPI-FE@f547d95c8';
const OWNER = 'defined by the requesting user, 2026-10-19; Spanish and English explicitly approved';

/** Verified catalog and interpretation limits; this metadata is only imported by tests. */
export const EVIDENCE_HELP_SOURCES: Readonly<
  Record<keyof typeof EVIDENCE_HELP_TOPICS, HelpSources>
> = {
  capture: [
    `${REPO}:src/app/features/challenges/practical-challenges/evidence/evidence-catalog.ts (L18-60, L93-108)`,
    `${REPO}:docs/assessment-evidence-detail.md (L183-203)`,
    OWNER,
  ],
};
