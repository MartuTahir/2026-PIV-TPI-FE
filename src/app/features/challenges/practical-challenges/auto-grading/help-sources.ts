import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { AUTO_GRADING_HELP_TOPICS } from './help-topics';

/** Document the definitions rest on, at the commit they were checked against. */
const DOC = 'tpi-sandbox@77b60bd5:doc-sandbox/arquitectura/11-frontend-configuracion-desafios.md';

/** The definitions were reviewed and approved by the owner of the topic. */
const OWNER = 'defined by Martin Lantieri (G08), 2026-10-19';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic and each entry for at
 * least one source: a help without evidence does not compile.
 */
export const AUTO_GRADING_HELP_SOURCES: Readonly<
  Record<keyof typeof AUTO_GRADING_HELP_TOPICS, HelpSources>
> = {
  profile: [`${DOC} (L258, section 4, row "Perfil")`, OWNER],
  image: [`${DOC} (L259, section 4, row "Imagen"; decision 14)`, OWNER],
};
