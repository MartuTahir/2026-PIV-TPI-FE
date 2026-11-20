import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/** Ids of the helps of the room editor, one per step plus the page. */
export type CasinoHelpTopicId =
  | 'roomEditor'
  | 'roomGame'
  | 'roomData'
  | 'roomCoins'
  | 'roomCoinsTruco'
  | 'roomRules'
  | 'roomReview';

const topic = (id: CasinoHelpTopicId): HelpTopic => ({
  id,
  titleKey: `casino.help.${id}.title`,
  stepKeys: [`casino.help.${id}.step1`],
});

/**
 * Help topics of the casino room editor: the page and each of its steps. The texts live in the
 * `casino.help.*` dictionaries; the evidence behind each one is in `help-sources.ts`.
 */
export const CASINO_HELP_TOPICS: Readonly<Record<CasinoHelpTopicId, HelpTopic>> = {
  roomEditor: topic('roomEditor'),
  roomGame: topic('roomGame'),
  roomData: topic('roomData'),
  roomCoins: topic('roomCoins'),
  roomCoinsTruco: topic('roomCoinsTruco'),
  roomRules: topic('roomRules'),
  roomReview: topic('roomReview'),
};
