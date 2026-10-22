import type { HelpSources } from '../../../../core/ui/help-hint/help-hint.models';
import type { AUTO_GRADING_HELP_TOPICS } from './help-topics';

/** Document the definitions rest on, at the commit they were checked against. */
const DOC = 'tpi-sandbox@77b60bd5:doc-sandbox/arquitectura/11-frontend-configuracion-desafios.md';

/** The definitions were reviewed and approved by the owner of the topic. */
const OWNER = 'defined by Martin Lantieri (G08), 2026-10-19';

/** The same owner asked for these two on 2026-10-21. */
const OWNER_LATER = 'requested by Martin Lantieri (G08), 2026-10-21';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic and each entry for at
 * least one source: a help without evidence does not compile.
 */
export const AUTO_GRADING_HELP_SOURCES: Readonly<
  Record<keyof typeof AUTO_GRADING_HELP_TOPICS, HelpSources>
> = {
  profile: [`${DOC} (L258, section 4, row "Perfil")`, OWNER],
  limits: [`${DOC} (section 4, row "Límites de Ejecución")`, OWNER_LATER],
  target: [
    `${DOC} (section 3.3 and section 4, row "Destino de Ejecución (CI)": the assignment locks once real student submissions exist)`,
    OWNER_LATER,
  ],
  dryRun: [
    `${DOC} (section 3.2: dry-run is asynchronous, limited per challenge, and publishing needs 100/100)`,
    OWNER_LATER,
  ],
};
