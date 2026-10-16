import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/** Document the definitions rest on, at the commit they were checked against. */
const DOC = '<repo>@<sha>:<path/to/doc.md>';

/** The definitions were written and approved by the owner of the topic. */
const OWNER = 'definido por <Name Surname> (<Group>), <yyyy-mm-dd>';

/**
 * Help of each concept of the <feature> screens. The texts live in the `<feature>.help.*`
 * dictionaries. A concept this feature does not own has no help here.
 */
export const <FEATURE>_HELP_TOPICS: Readonly<Record<'<topicA>' | '<topicB>', HelpTopic>> = {
  <topicA>: {
    id: '<topicA>',
    titleKey: '<feature>.help.<topicA>.title',
    // From one to three steps: delete the ones the topic does not have.
    stepKeys: [
      '<feature>.help.<topicA>.step1',
      '<feature>.help.<topicA>.step2',
      '<feature>.help.<topicA>.step3',
    ],
    // At least one source. Cite the doc with its lines, and who defined the text.
    sources: [`${DOC} (L<n>, L<n>)`, OWNER],
  },
  <topicB>: {
    id: '<topicB>',
    titleKey: '<feature>.help.<topicB>.title',
    stepKeys: ['<feature>.help.<topicB>.step1', '<feature>.help.<topicB>.step2'],
    sources: [OWNER],
  },
};
