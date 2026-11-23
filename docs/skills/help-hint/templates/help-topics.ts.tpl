import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/**
 * Help of each concept of the <feature> screens. The texts live in the `<feature>.help.*`
 * dictionaries. A concept this feature does not own has no help here. The evidence behind each
 * text is in `help-sources.ts`, which only the spec reads, so it does not travel in the bundle.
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
    // Optional: a short text for staff, who read the help in one tooltip (see SKILL.md, "What staff
    // sees"). Without it they read every step joined. Add the key in es.json and en.json too.
    // staffKey: '<feature>.help.<topicA>.staff',
  },
  <topicB>: {
    id: '<topicB>',
    titleKey: '<feature>.help.<topicB>.title',
    stepKeys: ['<feature>.help.<topicB>.step1', '<feature>.help.<topicB>.step2'],
  },
};
