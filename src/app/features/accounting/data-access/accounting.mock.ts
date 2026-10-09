import { AccountingItem, UserAccounting } from './accounting.models';

const ANGULAR_ITEMS = {
  scroll: {
    id: 'ang-1',
    type: 'general',
    quantity: 1,
    name: 'Pergamino de pistas',
    icon: 'scroll',
  },
  star: {
    id: 'ang-2',
    type: 'general',
    quantity: 2,
    name: 'Estrella de bonus',
    icon: 'star',
    remainingUses: 2,
    maxCharges: 2,
  },
  clock: {
    id: 'ang-3',
    type: 'theoretical',
    quantity: 1,
    name: 'Reloj de prórroga',
    icon: 'clock',
  },
  chat: { id: 'ang-4', type: 'llm', quantity: 1, name: 'Megáfono', icon: 'chat' },
  medal: { id: 'ang-5', type: 'general', quantity: 1, name: 'Medalla de oratoria', icon: 'medal' },
  book: {
    id: 'ang-6',
    type: 'theoretical',
    quantity: 1,
    name: 'Libro de Signals',
    icon: 'pdf',
    description: 'Material extra',
  },
  chest: { id: 'ang-7', type: 'general', quantity: 1, name: 'Cofre sorpresa', icon: 'chest' },
  potion: {
    id: 'ang-8',
    type: 'general',
    quantity: 3,
    name: 'Poción de vida',
    icon: 'heart',
    kind: 'LIFE',
    description: 'Recupera 1 vida',
  },
  shield: { id: 'ang-9', type: 'general', quantity: 1, name: 'Escudo', icon: 'lock' },
  checklist: { id: 'ang-10', type: 'practical', quantity: 1, name: 'Checklist', icon: 'check' },
  toolbox: {
    id: 'ang-11',
    type: 'practical',
    quantity: 2,
    name: 'Caja de herramientas',
    icon: 'folder',
  },
  target: { id: 'ang-12', type: 'practical', quantity: 1, name: 'Objetivo', icon: 'trophy' },
  practiceBonus: {
    id: 'ang-13',
    type: 'practical',
    quantity: 1,
    name: 'Bonus de práctica',
    icon: 'fire',
  },
  notes: { id: 'ang-14', type: 'theoretical', quantity: 1, name: 'Apunte', icon: 'scroll' },
  prompt: { id: 'ang-15', type: 'llm', quantity: 1, name: 'Prompt maestro', icon: 'quiz' },
  bot: { id: 'ang-16', type: 'llm', quantity: 1, name: 'Bot asistente', icon: 'user' },
} satisfies Record<string, AccountingItem>;

const NODE_ITEMS = {
  shield: {
    id: 'node-1',
    type: 'general',
    quantity: 1,
    name: 'Escudo de entrega',
    icon: 'lock',
    remainingUses: 1,
    maxCharges: 2,
  },
  fire: { id: 'node-2', type: 'practical', quantity: 2, name: 'Racha de fuego', icon: 'fire' },
  search: {
    id: 'node-3',
    type: 'theoretical',
    quantity: 1,
    name: 'Lupa de depuración',
    icon: 'search',
  },
  trophy: { id: 'node-4', type: 'practical', quantity: 1, name: 'Trofeo de API', icon: 'trophy' },
  link: { id: 'node-5', type: 'llm', quantity: 2, name: 'Enlace rápido', icon: 'link' },
} satisfies Record<string, AccountingItem>;

const QA_ITEMS = {
  check: { id: 'qa-1', type: 'practical', quantity: 1, name: 'Check doble', icon: 'check' },
  bell: { id: 'qa-2', type: 'general', quantity: 1, name: 'Campana de alerta', icon: 'bell' },
  medal: { id: 'qa-3', type: 'general', quantity: 1, name: 'Medalla QA', icon: 'medal' },
  replay: { id: 'qa-4', type: 'theoretical', quantity: 1, name: 'Replay', icon: 'video' },
  folder: { id: 'qa-5', type: 'practical', quantity: 2, name: 'Carpeta de casos', icon: 'folder' },
} satisfies Record<string, AccountingItem>;

/**
 * Base data of `AccountingService`: courses, names, XP and backpacks come from here, and
 * balance, lives and inventory too while Accounting does not answer for a course.
 * `unlockedItems` is everything the student owns (`quantity` = owned units);
 * each equipped slot uses one unit of one of those items.
 */
export const USER_ACCOUNTING_MOCK: UserAccounting = {
  userId: '7b1d6c1e-4d7a-4f4e-9a55-0c2f1d3b8a10',
  name: 'Melina A.',
  level: 7,
  lives: 4,
  maxLives: 5,
  courses: [
    {
      courseId: 'course-angular-advanced',
      courseName: 'Angular Avanzado',
      level: 8,
      coins: 450,
      lives: 4,
      maxLives: 5,
      totalXp: 4540,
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
      totalXp: 3510,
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
      totalXp: 2120,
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
