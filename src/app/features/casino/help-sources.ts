import type { HelpSources } from '../../core/ui/help-hint/help-hint.models';
import type { CasinoHelpTopicId } from './help-topics';

const OWNER = 'defined by Patricio Fernandez, 2026-11-18 (task #14351, approved mockup)';
const CASINO_DOC = 'tpi-market:docs/app_doc/features/casino.md';

export const CASINO_HELP_SOURCES: Readonly<Record<CasinoHelpTopicId, HelpSources>> = {
  roomEditor: [OWNER],
  roomGame: [CASINO_DOC, OWNER],
  roomData: [CASINO_DOC, OWNER],
  roomCoins: [
    CASINO_DOC,
    'tpi-market:CasinoRoomManageServiceImpl#requireBankCovers (develop)',
    OWNER,
  ],
  roomCoinsTruco: [CASINO_DOC, OWNER],
  roomRules: [CASINO_DOC, OWNER],
  roomReview: [CASINO_DOC, OWNER],
};
