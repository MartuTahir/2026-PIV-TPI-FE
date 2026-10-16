import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/** Accounting document the definitions rest on, at the commit they were checked against. */
const MODEL = 'tpi-accounting@a95634c9:docs/accounting-modelo.md';

/** The definitions were written and approved by the owner of the topic. */
const OWNER = 'definido por Julieta Abadin Arce (Grupo 12, Accounting), 2026-10-16';

/** Where the screen builds the lists of items, which is what the items help says about them. */
const ITEM_LISTS =
  '2026-PIV-TPI-FE:src/app/features/accounting/data-access/accounting-http/accounting-mapper.ts (itemsByStatus)';

/**
 * Help of each concept of the economy screens (wallet and inventory). The texts live in the
 * `accounting.help.*` dictionaries; XP has no help because Accounting does not handle it.
 */
export const ACCOUNTING_HELP_TOPICS: Readonly<
  Record<'coins' | 'lives' | 'movements' | 'items', HelpTopic>
> = {
  coins: {
    id: 'coins',
    titleKey: 'accounting.help.coins.title',
    stepKeys: [
      'accounting.help.coins.step1',
      'accounting.help.coins.step2',
      'accounting.help.coins.step3',
    ],
    sources: [`${MODEL} (L13, L57, L400-402)`, OWNER],
  },
  lives: {
    id: 'lives',
    titleKey: 'accounting.help.lives.title',
    stepKeys: [
      'accounting.help.lives.step1',
      'accounting.help.lives.step2',
      'accounting.help.lives.step3',
    ],
    sources: [`${MODEL} (L61, L193, L1080-1090)`, OWNER],
  },
  movements: {
    id: 'movements',
    titleKey: 'accounting.help.movements.title',
    stepKeys: [
      'accounting.help.movements.step1',
      'accounting.help.movements.step2',
      'accounting.help.movements.step3',
    ],
    sources: [
      `${MODEL} (L400-406, L566-570)`,
      'tpi-accounting@a95634c9:CLAUDE.md (reglas del dinero)',
      OWNER,
    ],
  },
  items: {
    id: 'items',
    titleKey: 'accounting.help.items.title',
    stepKeys: [
      'accounting.help.items.step1',
      'accounting.help.items.step2',
      'accounting.help.items.step3',
    ],
    sources: [`${MODEL} (L238, L265-269, L688, L1204)`, ITEM_LISTS, OWNER],
  },
};
