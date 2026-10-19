import type { HelpSources } from '../../core/ui/help-hint/help-hint.models';
import type { PROFILE_HELP_TOPICS } from './help-topics';

/** The texts are drafts taken from what the screen already says; the owner still has to approve them. */
const DRAFT = 'draft from existing profile copy, pending review by the profile owner';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle.
 */
export const PROFILE_HELP_SOURCES: Readonly<Record<keyof typeof PROFILE_HELP_TOPICS, HelpSources>> =
  {
    password: [DRAFT],
    google: [DRAFT],
    secondaryEmail: [DRAFT],
    totp: [DRAFT],
    sessions: [DRAFT],
    colorblind: [DRAFT],
    dyslexia: [
      'profile.appearance.dyslexiaHint from es.json and en.json; copied verbatim and pending profile owner approval',
    ],
    notifications: [DRAFT],
    signOut: [DRAFT],
  };
