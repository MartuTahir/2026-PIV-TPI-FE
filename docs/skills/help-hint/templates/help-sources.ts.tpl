import type { HelpSources } from '../../core/ui/help-hint/help-hint.models';
import type { <FEATURE>_HELP_TOPICS } from './help-topics';

/** Document the definitions rest on, at the commit they were checked against. */
const DOC = '<repo>@<sha>:<path/to/doc.md>';

/** The definitions were written and approved by the owner of the topic. */
const OWNER = 'defined by <Name Surname> (<Group>), <yyyy-mm-dd>';

/**
 * Evidence behind the text of each help. Only the spec and the documentation read this file, so
 * nothing here travels in the bundle. The type asks for one entry per topic and each entry for at
 * least one source: a help without evidence does not compile.
 */
export const <FEATURE>_HELP_SOURCES: Readonly<
  Record<keyof typeof <FEATURE>_HELP_TOPICS, HelpSources>
> = {
  // At least one source per topic. Cite the doc with its lines, and who defined the text.
  <topicA>: [`${DOC} (L<n>, L<n>)`, OWNER],
  <topicB>: [OWNER],
};
