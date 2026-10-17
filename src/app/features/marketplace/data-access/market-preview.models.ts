import type { ItemKind } from '@2026-p4-fe/ui';

export type PreviewOfferType = 'SHIELD' | 'BOOST_XP' | 'BOOST_COINS' | 'LIFE';

export interface PreviewOffer {
  readonly id: number;

  readonly type: PreviewOfferType;

  readonly kind: ItemKind;

  readonly nameKey: string;

  readonly effectKey: string;

  readonly price: number;

  /** Mock of a time-limited discount: the kit card has no slot for it yet. */
  readonly discount?: { readonly was: number; readonly endsInHours: number };
}

export interface PreviewInventorySlot {
  readonly id: number;

  readonly offer: PreviewOffer | null;
}

export const PREVIEW_OFFERS: readonly PreviewOffer[] = [
  {
    id: 1,

    type: 'SHIELD',

    kind: 'shield',

    nameKey: 'shield',

    effectKey: 'shieldEffect',

    price: 120,
  },

  {
    id: 2,

    type: 'BOOST_XP',

    kind: 'xp-boost',

    nameKey: 'xpBoost',

    effectKey: 'xpBoostEffect',

    price: 180,

    discount: { was: 225, endsInHours: 2 },
  },

  {
    id: 3,

    type: 'BOOST_COINS',

    kind: 'coins-boost',

    nameKey: 'coinBoost',

    effectKey: 'coinBoostEffect',

    price: 210,
  },

  { id: 4, type: 'LIFE', kind: 'heart', nameKey: 'life', effectKey: 'lifeEffect', price: 90 },

  {
    id: 5,

    type: 'SHIELD',

    kind: 'shield',

    nameKey: 'strongShield',

    effectKey: 'strongShieldEffect',

    price: 320,
  },

  {
    id: 6,

    type: 'BOOST_XP',

    kind: 'xp-boost',

    nameKey: 'doubleXp',

    effectKey: 'doubleXpEffect',

    price: 420,
  },
];

export interface PreviewCourse {
  id: string;
  name: string;
  balance: number;
  lives: number;
}

/** Courses the student can switch between; each keeps its own coins and lives. */
export const PREVIEW_COURSES: readonly PreviewCourse[] = [
  { id: 'COURSE_PROG4_2026', name: 'Programación IV · 2026', balance: 480, lives: 3 },
  { id: 'COURSE_LAB4_2026', name: 'Laboratorio IV · 2026', balance: 260, lives: 5 },
  { id: 'COURSE_DB2_2026', name: 'Bases de Datos II · 2026', balance: 95, lives: 1 },
];

/** An offer of the full store mock: names come as data, like the backend sends them. */
export interface PreviewStoreOffer {
  readonly id: number;
  readonly type: PreviewOfferType;
  readonly kind: ItemKind;
  readonly name: string;
  readonly effect: string;
  readonly price: number;
  /** Units left; `null` means unlimited. */
  readonly stock: number | null;
  readonly discount?: { readonly was: number; readonly endsInHours: number };
}

export const PREVIEW_STORE_OFFERS: readonly PreviewStoreOffer[] = [
  {
    id: 101,
    type: 'SHIELD',
    kind: 'shield',
    name: 'Escudo guardián',
    effect: 'Absorbe 1 fallo',
    price: 120,
    stock: null,
  },
  {
    id: 102,
    type: 'SHIELD',
    kind: 'shield',
    name: 'Escudo reforzado',
    effect: 'Absorbe 2 fallos',
    price: 320,
    stock: 8,
  },
  {
    id: 103,
    type: 'SHIELD',
    kind: 'shield',
    name: 'Escudo rúnico de laboratorio',
    effect: 'Absorbe 2 fallos en prácticos',
    price: 350,
    stock: 10,
  },
  {
    id: 104,
    type: 'SHIELD',
    kind: 'shield',
    name: 'Égida',
    effect: 'Absorbe 3 fallos',
    price: 540,
    stock: 3,
    discount: { was: 680, endsInHours: 5 },
  },
  {
    id: 105,
    type: 'BOOST_XP',
    kind: 'xp-boost',
    name: 'Impulso de XP',
    effect: 'XP x1.25 durante 60 min',
    price: 180,
    stock: null,
    discount: { was: 225, endsInHours: 2 },
  },
  {
    id: 106,
    type: 'BOOST_XP',
    kind: 'xp-boost',
    name: 'Elixir de sabiduría',
    effect: 'XP x1.5 durante 120 min',
    price: 400,
    stock: null,
  },
  {
    id: 107,
    type: 'BOOST_XP',
    kind: 'xp-boost',
    name: 'Doble XP',
    effect: 'Duplica el XP de un desafío',
    price: 420,
    stock: 12,
  },
  {
    id: 108,
    type: 'BOOST_XP',
    kind: 'xp-boost',
    name: 'Pergamino del aprendiz',
    effect: 'XP x1.1 durante 30 min',
    price: 60,
    stock: null,
  },
  {
    id: 109,
    type: 'BOOST_XP',
    kind: 'xp-boost',
    name: 'Tónico de estudio',
    effect: 'XP x1.25 en el próximo quiz',
    price: 140,
    stock: 20,
  },
  {
    id: 110,
    type: 'BOOST_COINS',
    kind: 'coins-boost',
    name: 'Multiplicador de monedas',
    effect: 'Monedas x1.25 durante 60 min',
    price: 210,
    stock: null,
  },
  {
    id: 111,
    type: 'BOOST_COINS',
    kind: 'coins-boost',
    name: 'Imán de monedas doble',
    effect: 'Monedas x2 por 3 intentos',
    price: 300,
    stock: 5,
  },
  {
    id: 112,
    type: 'BOOST_COINS',
    kind: 'coins-boost',
    name: 'Fiebre del oro',
    effect: 'Monedas x2 en un desafío',
    price: 380,
    stock: 4,
    discount: { was: 450, endsInHours: 20 },
  },
  {
    id: 113,
    type: 'BOOST_COINS',
    kind: 'coins-boost',
    name: 'Bolsa del mercader',
    effect: 'Monedas x1.1 durante 30 min',
    price: 75,
    stock: null,
  },
  {
    id: 114,
    type: 'LIFE',
    kind: 'heart',
    name: 'Vida extra',
    effect: 'Recupera 1 vida',
    price: 90,
    stock: null,
  },
  {
    id: 115,
    type: 'LIFE',
    kind: 'heart',
    name: 'Poción de reanimación',
    effect: 'Recupera 1 vida',
    price: 500,
    stock: null,
  },
  {
    id: 116,
    type: 'LIFE',
    kind: 'heart',
    name: 'Corazón doble',
    effect: 'Recupera 2 vidas',
    price: 170,
    stock: 15,
  },
  {
    id: 117,
    type: 'LIFE',
    kind: 'heart',
    name: 'Vida completa',
    effect: 'Recupera todas tus vidas',
    price: 260,
    stock: 6,
  },
  {
    id: 118,
    type: 'SHIELD',
    kind: 'shield',
    name: 'Escudo de práctica',
    effect: 'Absorbe 1 fallo en prácticos',
    price: 45,
    stock: null,
  },
];

/**
 * A community goal of the mock ("Meta colectiva" proposal, not approved yet): students pool
 * coins for an item the professor set; reaching the target gives it to every contributor.
 */
export interface PreviewGoal {
  readonly id: number;
  readonly type: Exclude<PreviewOfferType, 'LIFE'>;
  readonly kind: ItemKind;
  readonly name: string;
  readonly effect: string;
  readonly target: number;
  readonly collected: number;
  readonly contributors: number;
  readonly minContributors: number;
  readonly minContribution: number;
  readonly maxPerStudent: number;
  readonly myContribution: number;
  readonly closesInHours: number;
  /** Share of each contribution lost if the target is not reached. */
  readonly forfeitPercent: number;
}

export interface PreviewClosedGoal {
  readonly id: number;
  readonly kind: ItemKind;
  readonly name: string;
  readonly target: number;
  readonly collected: number;
  readonly reached: boolean;
  readonly closedDaysAgo: number;
}

export const PREVIEW_GOALS: readonly PreviewGoal[] = [
  {
    id: 201,
    type: 'SHIELD',
    kind: 'shield',
    name: 'Escudo grupal',
    effect: 'Absorbe 1 fallo para cada aportante',
    target: 1200,
    collected: 720,
    contributors: 14,
    minContributors: 10,
    minContribution: 20,
    maxPerStudent: 150,
    myContribution: 40,
    closesInHours: 52,
    forfeitPercent: 100,
  },
  {
    id: 202,
    type: 'BOOST_XP',
    kind: 'xp-boost',
    name: 'Semana de XP doble',
    effect: 'XP x2 durante 7 días para cada aportante',
    target: 2000,
    collected: 1750,
    contributors: 23,
    minContributors: 15,
    minContribution: 30,
    maxPerStudent: 200,
    myContribution: 0,
    closesInHours: 5,
    forfeitPercent: 50,
  },
  {
    id: 203,
    type: 'BOOST_COINS',
    kind: 'coins-boost',
    name: 'Lluvia de monedas',
    effect: 'Monedas x1.5 durante 3 días',
    target: 900,
    collected: 180,
    contributors: 4,
    minContributors: 8,
    minContribution: 25,
    maxPerStudent: 100,
    myContribution: 0,
    closesInHours: 230,
    forfeitPercent: 100,
  },
  {
    id: 204,
    type: 'SHIELD',
    kind: 'shield',
    name: 'Muralla del curso',
    effect: 'Absorbe 2 fallos para cada aportante',
    target: 1500,
    collected: 1020,
    contributors: 18,
    minContributors: 12,
    minContribution: 20,
    maxPerStudent: 120,
    myContribution: 120,
    closesInHours: 30,
    forfeitPercent: 100,
  },
  {
    id: 205,
    type: 'BOOST_XP',
    kind: 'xp-boost',
    name: 'Impulso de examen',
    effect: 'XP x1.5 en el próximo parcial',
    target: 1000,
    collected: 410,
    contributors: 9,
    minContributors: 10,
    minContribution: 15,
    maxPerStudent: 80,
    myContribution: 0,
    closesInHours: 76,
    forfeitPercent: 75,
  },
];

export const PREVIEW_CLOSED_GOALS: readonly PreviewClosedGoal[] = [
  {
    id: 191,
    kind: 'shield',
    name: 'Escudo de parcial',
    target: 800,
    collected: 800,
    reached: true,
    closedDaysAgo: 3,
  },
  {
    id: 192,
    kind: 'xp-boost',
    name: 'Maratón de XP',
    target: 1500,
    collected: 960,
    reached: false,
    closedDaysAgo: 9,
  },
  {
    id: 193,
    kind: 'coins-boost',
    name: 'Bonus de monedas',
    target: 600,
    collected: 600,
    reached: true,
    closedDaysAgo: 15,
  },
  {
    id: 194,
    kind: 'shield',
    name: 'Escudo de recuperatorio',
    target: 700,
    collected: 700,
    reached: true,
    closedDaysAgo: 21,
  },
  {
    id: 195,
    kind: 'xp-boost',
    name: 'Doble XP de TP',
    target: 1200,
    collected: 830,
    reached: false,
    closedDaysAgo: 26,
  },
  {
    id: 196,
    kind: 'coins-boost',
    name: 'Cofre de monedas',
    target: 500,
    collected: 500,
    reached: true,
    closedDaysAgo: 30,
  },
  {
    id: 197,
    kind: 'shield',
    name: 'Barrera grupal',
    target: 900,
    collected: 410,
    reached: false,
    closedDaysAgo: 34,
  },
  {
    id: 198,
    kind: 'xp-boost',
    name: 'Racha de XP',
    target: 1000,
    collected: 1000,
    reached: true,
    closedDaysAgo: 41,
  },
  {
    id: 199,
    kind: 'coins-boost',
    name: 'Monedas extra',
    target: 400,
    collected: 250,
    reached: false,
    closedDaysAgo: 47,
  },
  {
    id: 200,
    kind: 'shield',
    name: 'Escudo de práctica',
    target: 600,
    collected: 600,
    reached: true,
    closedDaysAgo: 52,
  },
  {
    id: 201,
    kind: 'xp-boost',
    name: 'Bonus de lectura',
    target: 800,
    collected: 800,
    reached: true,
    closedDaysAgo: 58,
  },
  {
    id: 202,
    kind: 'coins-boost',
    name: 'Tesoro del curso',
    target: 1500,
    collected: 980,
    reached: false,
    closedDaysAgo: 63,
  },
  {
    id: 203,
    kind: 'shield',
    name: 'Escudo final',
    target: 1000,
    collected: 1000,
    reached: true,
    closedDaysAgo: 70,
  },
  {
    id: 204,
    kind: 'xp-boost',
    name: 'Semana de repaso',
    target: 900,
    collected: 640,
    reached: false,
    closedDaysAgo: 77,
  },
];

/** A purchase of the mock, shaped like the real `StudentOrder` plus the item it bought. */
export interface PreviewOrder {
  readonly id: number;
  readonly kind: ItemKind;
  readonly name: string;
  readonly price: number;
  readonly status:
    'CONFIRMED' | 'PROCESSING' | 'REJECTED_INSUFFICIENT_FUNDS' | 'CANCELLED' | 'EXPIRED';
  /** Days before today; the mock builds the date from it. */
  readonly daysAgo: number;
}

export const PREVIEW_ORDERS: readonly PreviewOrder[] = [
  {
    id: 1048,
    kind: 'xp-boost',
    name: 'Impulso de XP',
    price: 180,
    status: 'PROCESSING',
    daysAgo: 0,
  },
  {
    id: 1047,
    kind: 'shield',
    name: 'Escudo guardián',
    price: 120,
    status: 'CONFIRMED',
    daysAgo: 1,
  },
  { id: 1046, kind: 'heart', name: 'Vida extra', price: 90, status: 'CONFIRMED', daysAgo: 2 },
  {
    id: 1045,
    kind: 'coins-boost',
    name: 'Fiebre del oro',
    price: 380,
    status: 'REJECTED_INSUFFICIENT_FUNDS',
    daysAgo: 3,
  },
  { id: 1044, kind: 'xp-boost', name: 'Doble XP', price: 420, status: 'CONFIRMED', daysAgo: 5 },
  {
    id: 1043,
    kind: 'shield',
    name: 'Escudo reforzado',
    price: 320,
    status: 'CANCELLED',
    daysAgo: 6,
  },
  {
    id: 1042,
    kind: 'coins-boost',
    name: 'Multiplicador de monedas',
    price: 210,
    status: 'CONFIRMED',
    daysAgo: 8,
  },
  { id: 1041, kind: 'heart', name: 'Corazón doble', price: 170, status: 'CONFIRMED', daysAgo: 9 },
  {
    id: 1040,
    kind: 'xp-boost',
    name: 'Pergamino del aprendiz',
    price: 60,
    status: 'EXPIRED',
    daysAgo: 11,
  },
  {
    id: 1039,
    kind: 'shield',
    name: 'Escudo de práctica',
    price: 45,
    status: 'CONFIRMED',
    daysAgo: 12,
  },
  {
    id: 1038,
    kind: 'coins-boost',
    name: 'Bolsa del mercader',
    price: 75,
    status: 'CONFIRMED',
    daysAgo: 15,
  },
  {
    id: 1037,
    kind: 'xp-boost',
    name: 'Tónico de estudio',
    price: 140,
    status: 'CONFIRMED',
    daysAgo: 17,
  },
  {
    id: 1036,
    kind: 'heart',
    name: 'Vida completa',
    price: 260,
    status: 'REJECTED_INSUFFICIENT_FUNDS',
    daysAgo: 20,
  },
  { id: 1035, kind: 'shield', name: 'Égida', price: 540, status: 'CONFIRMED', daysAgo: 24 },
  {
    id: 1034,
    kind: 'xp-boost',
    name: 'Elixir de sabiduría',
    price: 400,
    status: 'CONFIRMED',
    daysAgo: 27,
  },
  {
    id: 1033,
    kind: 'coins-boost',
    name: 'Imán de monedas doble',
    price: 300,
    status: 'CANCELLED',
    daysAgo: 31,
  },
];

/** Coins held by purchases still in progress. */
export const PREVIEW_ORDERS_RESERVED = PREVIEW_ORDERS.filter(
  order => order.status === 'PROCESSING',
).reduce((sum, order) => sum + order.price, 0);

/**
 * Auction modes of the mock. VISIBLE and BLIND come from the vault (DEC-014); DUTCH and UNITS
 * are new ideas still to decide (see the auctions context file).
 */
export type PreviewAuctionMode = 'VISIBLE' | 'BLIND' | 'DUTCH' | 'UNITS';

export interface PreviewAuction {
  readonly id: number;
  readonly type: PreviewOfferType;
  readonly kind: ItemKind;
  readonly name: string;
  readonly effect: string;
  readonly mode: PreviewAuctionMode;
  readonly closesInHours: number;
  readonly bidders: number;
  /** Lowest first bid the professor allows. */
  readonly base: number;
  /** VISIBLE only: a new bid must beat the best one by at least this much. */
  readonly minIncrement?: number;
  /** VISIBLE only: best bid; in the final blind phase, the last one shown before it. */
  readonly bestBid?: number;
  /** VISIBLE only: the last minutes hide the bids (anti-sniping). */
  readonly finalPhase?: boolean;
  /** The student's own bid (one per auction, it can only go up). */
  readonly myBid?: number;
  /** DUTCH only: current price, how it drops and its floor. */
  readonly dutch?: {
    /** Price it opened at; the bar runs from here down to the floor. */
    readonly start: number;
    readonly price: number;
    /** Minutes until the next drop. */
    readonly nextDropIn: number;
    readonly dropBy: number;
    readonly everyMinutes: number;
    readonly floor: number;
  };
  /** UNITS only: units on sale and the lowest bid that wins one today. */
  readonly units?: { readonly count: number; readonly cutoff: number };
}

export const PREVIEW_AUCTIONS: readonly PreviewAuction[] = [
  {
    id: 301,
    type: 'SHIELD',
    kind: 'shield',
    name: 'Égida legendaria',
    effect: 'Absorbe 3 fallos',
    mode: 'VISIBLE',
    closesInHours: 30,
    bidders: 7,
    base: 300,
    minIncrement: 20,
    bestBid: 540,
    myBid: 520,
  },
  {
    id: 302,
    type: 'BOOST_XP',
    kind: 'xp-boost',
    name: 'Doble XP de parcial',
    effect: 'XP x2 en el próximo parcial',
    mode: 'VISIBLE',
    closesInHours: 52,
    bidders: 4,
    base: 200,
    minIncrement: 10,
    bestBid: 260,
    myBid: 260,
  },
  {
    id: 303,
    type: 'BOOST_COINS',
    kind: 'coins-boost',
    name: 'Cofre del dragón',
    effect: 'Monedas x2 durante 3 días',
    mode: 'BLIND',
    closesInHours: 76,
    bidders: 9,
    base: 250,
    myBid: 310,
  },
  {
    id: 304,
    type: 'SHIELD',
    kind: 'shield',
    name: 'Escudo del guardián',
    effect: 'Absorbe 2 fallos',
    mode: 'VISIBLE',
    closesInHours: 2,
    bidders: 11,
    base: 150,
    minIncrement: 15,
    bestBid: 380,
    finalPhase: true,
  },
  {
    id: 305,
    type: 'BOOST_XP',
    kind: 'xp-boost',
    name: 'Pergamino ancestral',
    effect: 'XP x1.5 durante 5 días',
    mode: 'DUTCH',
    closesInHours: 8,
    bidders: 0,
    base: 0,
    dutch: { start: 600, price: 475, nextDropIn: 12, dropBy: 25, everyMinutes: 30, floor: 300 },
  },
  {
    id: 306,
    type: 'LIFE',
    kind: 'heart',
    name: 'Corazones del curso',
    effect: 'Recupera 2 vidas',
    mode: 'UNITS',
    closesInHours: 40,
    bidders: 8,
    base: 80,
    units: { count: 3, cutoff: 140 },
    myBid: 150,
  },
  {
    id: 307,
    type: 'BOOST_COINS',
    kind: 'coins-boost',
    name: 'Bolsa del tesorero',
    effect: 'Monedas x1.5 durante 2 días',
    mode: 'BLIND',
    closesInHours: 20,
    bidders: 5,
    base: 120,
  },
  {
    id: 308,
    type: 'SHIELD',
    kind: 'shield',
    name: 'Muralla de práctica',
    effect: 'Absorbe 2 fallos en prácticos',
    mode: 'VISIBLE',
    closesInHours: 1,
    bidders: 6,
    base: 100,
    minIncrement: 10,
    bestBid: 230,
    finalPhase: true,
    myBid: 210,
  },
  {
    id: 309,
    type: 'BOOST_XP',
    kind: 'xp-boost',
    name: 'Tónico del sabio',
    effect: 'XP x1.25 durante 7 días',
    mode: 'UNITS',
    closesInHours: 100,
    bidders: 2,
    base: 60,
    units: { count: 5, cutoff: 60 },
  },
  {
    id: 310,
    type: 'LIFE',
    kind: 'heart',
    name: 'Vida dorada',
    effect: 'Recupera todas tus vidas',
    mode: 'DUTCH',
    closesInHours: 26,
    bidders: 0,
    base: 0,
    dutch: { start: 700, price: 620, nextDropIn: 35, dropBy: 40, everyMinutes: 60, floor: 350 },
  },
];

/** How rare a chest prize is; it colours the prize and sets the chest's appeal. */
export type PreviewRarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';

/**
 * A prize inside a chest. ITEM gives one item; COINS and XP give an amount. Coins as a prize
 * clash with PRD RF-INT-01 in the vault proposal; the team chose to allow them in this mock.
 */
export interface PreviewChestPrize {
  readonly id: string;
  readonly reward: 'ITEM' | 'COINS' | 'XP';
  readonly kind: ItemKind;
  readonly name: string;
  readonly rarity: PreviewRarity;
  /** Relative chance; shown as a percentage of the chest's total. */
  readonly weight: number;
}

/**
 * A chest of the mock ("Cofres y nuevos ítems" proposal, not approved): opening it draws one
 * prize by weight.
 */
export interface PreviewChest {
  readonly id: number;
  readonly name: string;
  readonly rarity: PreviewRarity;
  readonly price: number;
  readonly prizes: readonly PreviewChestPrize[];
}

const item = (
  id: string,
  kind: ItemKind,
  name: string,
  rarity: PreviewRarity,
  weight: number,
): PreviewChestPrize => ({ id, reward: 'ITEM', kind, name, rarity, weight });
const coins = (amount: number, rarity: PreviewRarity, weight: number): PreviewChestPrize => ({
  id: `coins-${amount}`,
  reward: 'COINS',
  kind: 'coin',
  name: `${amount} monedas`,
  rarity,
  weight,
});
const xp = (amount: number, rarity: PreviewRarity, weight: number): PreviewChestPrize => ({
  id: `xp-${amount}`,
  reward: 'XP',
  kind: 'trophy',
  name: `${amount} XP`,
  rarity,
  weight,
});

const PREVIEW_CHESTS_BASE: readonly PreviewChest[] = [
  {
    id: 401,
    name: 'Cofre del aprendiz',
    rarity: 'COMMON',
    price: 80,
    prizes: [
      coins(40, 'COMMON', 30),
      xp(50, 'COMMON', 25),
      item('practice', 'shield', 'Escudo de práctica', 'COMMON', 20),
      item('life', 'heart', 'Vida extra', 'RARE', 15),
      item('xp-boost', 'xp-boost', 'Impulso de XP', 'RARE', 8),
      item('aegis', 'shield', 'Égida', 'LEGENDARY', 2),
    ],
  },
  {
    id: 402,
    name: 'Cofre del guardián',
    rarity: 'RARE',
    price: 220,
    prizes: [
      coins(120, 'COMMON', 28),
      item('strong', 'shield', 'Escudo reforzado', 'RARE', 24),
      xp(200, 'RARE', 20),
      item('double-heart', 'heart', 'Corazón doble', 'RARE', 15),
      coins(400, 'EPIC', 10),
      item('aegis', 'shield', 'Égida', 'LEGENDARY', 3),
    ],
  },
  {
    id: 403,
    name: 'Cofre del dragón',
    rarity: 'EPIC',
    price: 480,
    prizes: [
      coins(300, 'RARE', 26),
      xp(500, 'RARE', 24),
      item('double-xp', 'xp-boost', 'Doble XP', 'EPIC', 20),
      item('full-life', 'heart', 'Vida completa', 'EPIC', 15),
      item('gold-rush', 'coins-boost', 'Fiebre del oro', 'EPIC', 10),
      coins(1500, 'LEGENDARY', 5),
    ],
  },
  {
    id: 404,
    name: 'Cofre del tesoro',
    rarity: 'RARE',
    price: 150,
    prizes: [
      coins(60, 'COMMON', 35),
      coins(120, 'RARE', 30),
      coins(250, 'EPIC', 20),
      item('magnet', 'coins-boost', 'Imán de monedas doble', 'EPIC', 10),
      coins(800, 'LEGENDARY', 5),
    ],
  },
  {
    id: 405,
    name: 'Cofre del sabio',
    rarity: 'COMMON',
    price: 120,
    prizes: [
      xp(80, 'COMMON', 35),
      xp(160, 'RARE', 30),
      item('elixir', 'xp-boost', 'Elixir de sabiduría', 'EPIC', 20),
      xp(400, 'EPIC', 10),
      xp(1000, 'LEGENDARY', 5),
    ],
  },
  {
    id: 406,
    name: 'Cofre legendario',
    rarity: 'LEGENDARY',
    price: 900,
    prizes: [
      coins(500, 'RARE', 30),
      item('aegis', 'shield', 'Égida', 'EPIC', 25),
      xp(1200, 'EPIC', 20),
      item('full-life', 'heart', 'Vida completa', 'EPIC', 15),
      coins(3000, 'LEGENDARY', 7),
      item('dragon', 'coins-boost', 'Fiebre del oro', 'LEGENDARY', 3),
    ],
  },
];

const PREVIEW_CHESTS_EXTRA: readonly PreviewChest[] = [
  {
    id: 407,
    name: 'Cofre del escudero',
    rarity: 'COMMON',
    price: 60,
    prizes: [
      item('practice', 'shield', 'Escudo de práctica', 'COMMON', 45),
      coins(30, 'COMMON', 35),
      item('guard', 'shield', 'Escudo guardián', 'RARE', 17),
      item('strong', 'shield', 'Escudo reforzado', 'EPIC', 3),
    ],
  },
  {
    id: 408,
    name: 'Cofre de la vida',
    rarity: 'RARE',
    price: 180,
    prizes: [
      item('life', 'heart', 'Vida extra', 'COMMON', 40),
      item('double-heart', 'heart', 'Corazón doble', 'RARE', 30),
      xp(150, 'RARE', 20),
      item('full-life', 'heart', 'Vida completa', 'LEGENDARY', 10),
    ],
  },
  {
    id: 409,
    name: 'Cofre del mercader',
    rarity: 'EPIC',
    price: 350,
    prizes: [
      coins(200, 'RARE', 30),
      item('gold-rush', 'coins-boost', 'Fiebre del oro', 'EPIC', 25),
      item('magnet', 'coins-boost', 'Imán de monedas doble', 'EPIC', 25),
      coins(900, 'LEGENDARY', 20),
    ],
  },
  {
    id: 410,
    name: 'Cofre del maestro',
    rarity: 'LEGENDARY',
    price: 1200,
    prizes: [
      xp(1500, 'EPIC', 35),
      item('double-xp', 'xp-boost', 'Doble XP', 'EPIC', 30),
      coins(2000, 'LEGENDARY', 25),
      xp(4000, 'LEGENDARY', 10),
    ],
  },
];

/**
 * Mock of Accounting's `reserved_balance`: purchases in progress plus every open bid, the same
 * figure on every tab. The course balances above are already `available_balance` (total minus
 * reserved), as Accounting returns them, so nothing is subtracted again.
 */
export const PREVIEW_RESERVED_COINS =
  PREVIEW_ORDERS_RESERVED +
  PREVIEW_AUCTIONS.reduce((sum, auction) => sum + (auction.myBid ?? 0), 0);

/** Every chest of the mock course. */
export const PREVIEW_CHESTS: readonly PreviewChest[] = [
  ...PREVIEW_CHESTS_BASE,
  ...PREVIEW_CHESTS_EXTRA,
];

/** Recent openings of the student, newest first. */
export const PREVIEW_CHEST_HISTORY: readonly {
  readonly chest: string;
  readonly prize: PreviewChestPrize;
  readonly daysAgo: number;
}[] = [
  { chest: 'Cofre del aprendiz', prize: xp(50, 'COMMON', 0), daysAgo: 1 },
  {
    chest: 'Cofre del guardián',
    prize: item('strong', 'shield', 'Escudo reforzado', 'RARE', 0),
    daysAgo: 3,
  },
  { chest: 'Cofre del tesoro', prize: coins(250, 'EPIC', 0), daysAgo: 6 },
  { chest: 'Cofre del aprendiz', prize: coins(40, 'COMMON', 0), daysAgo: 9 },
];
