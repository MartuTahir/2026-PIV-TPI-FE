import { InventoryItem, UserInventory } from './inventory.models';

const ANGULAR_ITEMS = {
  scroll: { id: 'ang-1', quantity: 1, name: 'Pergamino de pistas', icon: 'scroll' },
  star: {
    id: 'ang-2',
    quantity: 2,
    name: 'Estrella de bonus',
    icon: 'star',
    remainingUses: 2,
    maxCharges: 2,
  },
  clock: { id: 'ang-3', quantity: 1, name: 'Reloj de prórroga', icon: 'clock' },
  chat: { id: 'ang-4', quantity: 1, name: 'Megáfono', icon: 'chat' },
  medal: { id: 'ang-5', quantity: 1, name: 'Medalla de oratoria', icon: 'medal' },
  book: {
    id: 'ang-6',
    quantity: 1,
    name: 'Libro de Signals',
    icon: 'pdf',
    description: 'Material extra',
  },
  chest: { id: 'ang-7', quantity: 1, name: 'Cofre sorpresa', icon: 'chest' },
  potion: {
    id: 'ang-8',
    quantity: 3,
    name: 'Poción de vida',
    icon: 'heart',
    description: 'Recupera 1 vida',
  },
} satisfies Record<string, InventoryItem>;

const NODE_ITEMS = {
  shield: {
    id: 'node-1',
    quantity: 1,
    name: 'Escudo de entrega',
    icon: 'lock',
    remainingUses: 1,
    maxCharges: 2,
  },
  fire: { id: 'node-2', quantity: 2, name: 'Racha de fuego', icon: 'fire' },
  search: { id: 'node-3', quantity: 1, name: 'Lupa de depuración', icon: 'search' },
  trophy: { id: 'node-4', quantity: 1, name: 'Trofeo de API', icon: 'trophy' },
  link: { id: 'node-5', quantity: 2, name: 'Enlace rápido', icon: 'link' },
} satisfies Record<string, InventoryItem>;

const QA_ITEMS = {
  check: { id: 'qa-1', quantity: 1, name: 'Check doble', icon: 'check' },
  bell: { id: 'qa-2', quantity: 1, name: 'Campana de alerta', icon: 'bell' },
  medal: { id: 'qa-3', quantity: 1, name: 'Medalla QA', icon: 'medal' },
  replay: { id: 'qa-4', quantity: 1, name: 'Replay', icon: 'video' },
  folder: { id: 'qa-5', quantity: 2, name: 'Carpeta de casos', icon: 'folder' },
} satisfies Record<string, InventoryItem>;

/**
 * Temporary mock used by `BankService` until the real inventory endpoints exist.
 * `unlockedItems` is everything the student owns (`quantity` = owned units);
 * each equipped slot uses one unit of one of those items. Remove it once `BankService.userInventory` is backed by HTTP.
 */
export const USER_INVENTORY_MOCK: UserInventory = {
  userId: '7b1d6c1e-4d7a-4f4e-9a55-0c2f1d3b8a10',
  name: 'Melina A.',
  level: 7,
  coins: 1620,
  lives: 4,
  maxLives: 5,
  totalXp: 2100,
  courses: [
    {
      courseId: 'course-angular-advanced',
      courseName: 'Angular Avanzado',
      level: 8,
      coins: 450,
      lives: 4,
      maxLives: 5,
      currentXp: 340,
      levelXp: 700,
      challengeTypes: ['practical', 'theoretical', 'llm'],
      backpack: { tone: 'red', emblemText: 'A' },
      equippedItems: [
        { challengeType: 'practical', slots: [ANGULAR_ITEMS.scroll, ANGULAR_ITEMS.star, null] },
        { challengeType: 'theoretical', slots: [ANGULAR_ITEMS.clock, null, null] },
        { challengeType: 'llm', slots: [ANGULAR_ITEMS.chat, ANGULAR_ITEMS.medal, null] },
      ],
      unlockedItems: Object.values(ANGULAR_ITEMS),
    },
    {
      courseId: 'course-node-api',
      courseName: 'Node API',
      level: 6,
      coins: 820,
      lives: 3,
      maxLives: 5,
      currentXp: 510,
      levelXp: 600,
      challengeTypes: ['practical', 'theoretical', 'llm'],
      backpack: { tone: 'green', emblemText: 'JS' },
      equippedItems: [
        { challengeType: 'practical', slots: [NODE_ITEMS.shield, NODE_ITEMS.fire, null] },
        { challengeType: 'theoretical', slots: [NODE_ITEMS.search, null, null] },
        { challengeType: 'llm', slots: [null, null, null] },
      ],
      unlockedItems: Object.values(NODE_ITEMS),
    },
    {
      courseId: 'course-testing-qa',
      courseName: 'Testing QA',
      level: 5,
      coins: 350,
      lives: 5,
      maxLives: 5,
      currentXp: 120,
      levelXp: 500,
      challengeTypes: ['practical', 'theoretical', 'llm'],
      backpack: { tone: 'cyan', emblemIcon: 'check' },
      equippedItems: [
        { challengeType: 'practical', slots: [QA_ITEMS.check, QA_ITEMS.bell, QA_ITEMS.medal] },
        { challengeType: 'theoretical', slots: [QA_ITEMS.replay, null, null] },
        { challengeType: 'llm', slots: [null, null, null] },
      ],
      unlockedItems: Object.values(QA_ITEMS),
    },
  ],
};
