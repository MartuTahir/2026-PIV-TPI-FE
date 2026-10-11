// Characters of the moon world (space biome): one guards each challenge of the section, hands the
// student its annexes (there are no chests on the moon) and sends them to the challenge; a librarian
// keeps every annex already read. Pure data and functions, no Angular nor 3D.

/**
 * Model family: decides scale and clip names in the 3D engine. The kit ones come from the space
 * kit; an adventurer is built like the student's avatar (KayKit modular characters).
 */
export type NpcKind = 'alien' | 'astronaut' | 'mech' | 'adventurer';

export interface NpcCharacter {
  name: string;
  kind: NpcKind;
  /** File in the space decoration folder (gltf/decoration/space/); empty for an adventurer. */
  file: string;
  emoji: string;
  /** How it opens every conversation. */
  greeting: string;
  /** Color multiplied over its texture, to tell apart characters sharing a model. */
  tint?: number;
  /** Size relative to the rest of its family (1 = default). */
  size?: number;
}

/**
 * Who guards the first, second, third... challenge of a section. Cycles through the
 * families so two neighbours never look alike. Only 5 model files (repo/download weight): the
 * characters sharing one are told apart by a tint and/or size.
 */
export const NPC_CAST: readonly NpcCharacter[] = [
  { name: 'Zorg', kind: 'alien', file: 'alien_npc.glb', emoji: '👽', greeting: '¡Bzzt bzzt!' },
  {
    name: 'Comandante Nova',
    kind: 'astronaut',
    file: 'astronaut_1.glb',
    emoji: '🧑‍🚀',
    greeting: '¡Hola, cadete!',
  },
  { name: 'R0-B1', kind: 'mech', file: 'mech_1.glb', emoji: '🤖', greeting: 'BIP-BOP. Saludos.' },
  {
    name: 'Blip',
    kind: 'alien',
    file: 'alien_npc.glb',
    emoji: '👾',
    greeting: '¡Blip blip!',
    tint: 0xb98cff,
    size: 0.85,
  },
  {
    name: 'Teniente Vega',
    kind: 'astronaut',
    file: 'astronaut_2.glb',
    emoji: '🧑‍🚀',
    greeting: 'Aquí Vega, ¿me copiás?',
  },
  {
    name: 'K-9000',
    kind: 'mech',
    file: 'mech_2.glb',
    emoji: '🤖',
    greeting: 'ZZZT. Unidad activa.',
  },
  {
    name: 'Quorx',
    kind: 'alien',
    file: 'alien_npc.glb',
    emoji: '👽',
    greeting: '¡Grrblx! Digo... ¡hola!',
    tint: 0xffa860,
    size: 1.15,
  },
  {
    name: 'Doctora Luna',
    kind: 'astronaut',
    file: 'astronaut_1.glb',
    emoji: '🧑‍🚀',
    greeting: '¡Qué bueno verte por mi laboratorio!',
    tint: 0x9fd8ff,
  },
  {
    name: 'Z3-TA',
    kind: 'mech',
    file: 'mech_1.glb',
    emoji: '🤖',
    greeting: 'BEEP. Te detecté.',
    tint: 0x9cffb0,
  },
  {
    name: 'Atlas',
    kind: 'mech',
    file: 'mech_2.glb',
    emoji: '🤖',
    greeting: 'CLANK. Hola, humano.',
    tint: 0xffd27a,
    size: 1.15,
  },
];

/** Character guarding the n-th challenge of a section (wraps around the cast). */
export function castFor(index: number): NpcCharacter {
  return NPC_CAST[index % NPC_CAST.length];
}

/**
 * Keeps the annexes already read, at the Biblioteca next to the start of the road, and hands loose
 * ones. Always the same character, a mage in the style of the student's own avatar (built by the
 * 3D engine with the modular avatar, not from the space kit: `file` is unused).
 */
export const LIBRARIAN: NpcCharacter = {
  name: 'Archibaldo',
  kind: 'adventurer',
  file: '',
  emoji: '🧙',
  greeting: '¡Pasá, pasá!',
};

/** Where the librarian waits, as the other characters say it. */
const LIBRARY_PLACE = 'en la Biblioteca, al principio del camino';

/** Kind of challenge a character guards. */
export type NpcChallengeKind = 'theoretical' | 'practical';

/** An annex (content node) a character hands, and whether the student already read it. */
export interface NpcAnnex {
  id: string;
  title: string;
  emoji: string;
  read: boolean;
}

/** How far the student is in the whole unit (section). */
export interface NpcUnitProgress {
  annexesRead: number;
  annexesTotal: number;
  challengesPassed: number;
  challengesTotal: number;
}

/** Where the student stands with the challenge a character guards, and with the unit. */
export interface NpcChallengeContext {
  character: NpcCharacter;
  sectionTitle: string;
  challengeTitle: string;
  challenge: NpcChallengeKind;
  passed: boolean;
  /** Annexes of this challenge's stretch: they unlock it. */
  annexes: NpcAnnex[];
  unit: NpcUnitProgress;
}

/** What picking an option does: continue, go to the challenge, leave, or open an annex. */
export type NpcAction = 'next' | 'go' | 'bye' | `annex:${string}`;

export interface NpcLine {
  text: string;
  options: { id: NpcAction; label: string }[];
}

const NEXT = { id: 'next', label: 'Seguir ▶' } as const;
const BYE = { id: 'bye', label: 'Chau 👋' } as const;

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Option that opens an annex. */
export const annexOption = (
  a: NpcAnnex,
  label = `${a.emoji} ${a.title}`,
): NpcLine['options'][0] => ({
  id: `annex:${a.id}`,
  label,
});

/** Annex id behind an option, or null for any other option. */
export function annexIdOf(action: string): string | null {
  return action.startsWith('annex:') ? action.slice('annex:'.length) : null;
}

/** What is left of the unit, or that it is done. */
function unitLine(ctx: NpcChallengeContext): string {
  const u = ctx.unit;
  const annexesLeft = u.annexesTotal - u.annexesRead;
  const challengesLeft = u.challengesTotal - u.challengesPassed;
  const done = `En «${ctx.sectionTitle}» llevás ${u.annexesRead}/${u.annexesTotal} anexos leídos y ${u.challengesPassed}/${u.challengesTotal} desafíos superados.`;
  if (annexesLeft <= 0 && challengesLeft <= 0) {
    return `${done} ¡Completaste la unidad! El castillo del final te espera. 🏰`;
  }
  const left = [
    annexesLeft > 0 ? plural(annexesLeft, 'anexo', 'anexos') : '',
    challengesLeft > 0 ? plural(challengesLeft, 'desafío', 'desafíos') : '',
  ]
    .filter(Boolean)
    .join(' y ');
  return `${done} Para completarla te ${annexesLeft + challengesLeft === 1 ? 'falta' : 'faltan'} ${left}. 📊`;
}

/**
 * Where the talk ends: the annexes still unread of this challenge (one option each), then the
 * challenge itself: the theoretical one is taken from here, the practical one at its tower.
 */
function challengeStep(ctx: NpcChallengeContext): NpcLine {
  const unread = ctx.annexes.filter(a => !a.read);
  if (unread.length > 0) {
    const text =
      unread.length === 1
        ? 'Antes del desafío tenés que ver este anexo. Tocalo y te lo abro:'
        : `Antes del desafío tenés que ver estos ${unread.length} anexos. Elegí uno y te lo abro:`;
    return { text, options: [...unread.map(a => annexOption(a)), { id: 'bye', label: 'Después' }] };
  }
  if (ctx.challenge === 'practical') {
    return ctx.passed
      ? { text: `Ya superaste la torre «${ctx.challengeTitle}». ¡Bien hecho! 🏅`, options: [BYE] }
      : {
          text: `Ya viste todo lo que necesitás. La torre «${ctx.challengeTitle}» está abierta: ¡andá a resolverla! ⚔️`,
          options: [{ id: 'bye', label: 'Voy a la torre ⚔️' }],
        };
  }
  return ctx.passed
    ? {
        text: 'Mi desafío ya lo superaste. ¡Bien hecho! Si querés, podés intentarlo de nuevo.',
        options: [{ id: 'go', label: 'Intentarlo de nuevo 🔁' }, BYE],
      }
    : {
        text: `Ya viste todo lo que necesitás. ¿Te animás a resolver «${ctx.challengeTitle}»?`,
        options: [
          { id: 'go', label: 'Ir al desafío 🚀' },
          { id: 'bye', label: 'Todavía no' },
        ],
      };
}

/**
 * The conversation, one line per step: who the character is, what is left of the unit, and then
 * its challenge (its annexes first). Every line but the last just continues.
 */
export function challengeTalk(ctx: NpcChallengeContext): NpcLine[] {
  const kind = ctx.challenge === 'theoretical' ? 'teórico' : 'práctico';
  const intro: NpcLine = {
    text: `${ctx.character.greeting} Soy ${ctx.character.name} y custodio el desafío ${kind} «${ctx.challengeTitle}».`,
    options: [NEXT],
  };
  return [intro, { text: unitLine(ctx), options: [NEXT] }, challengeStep(ctx)];
}

/** Back from reading an annex: where to see it again, and what comes next. */
export function afterReadingLine(ctx: NpcChallengeContext, annexTitle: string): NpcLine {
  const next = challengeStep(ctx);
  return {
    text: `¡Listo! Guardé «${annexTitle}» en la Biblioteca: podés volver a verlo cuando quieras con ${LIBRARIAN.name}, ${LIBRARY_PLACE}. 📚 ${next.text}`,
    options: next.options,
  };
}

/** Last words before sending the student to the challenge (no choices: the page moves on). */
export function departureLine(ctx: Pick<NpcChallengeContext, 'challengeTitle'>): NpcLine {
  return { text: `¡Así me gusta! Te llevo al desafío «${ctx.challengeTitle}»... 🚀`, options: [] };
}

/** What the librarian knows: the annexes read in the unit and the ones of no challenge it holds. */
export interface LibrarianContext {
  character?: NpcCharacter;
  sectionTitle: string;
  /** Every annex of the unit already read: they can be opened again. */
  read: NpcAnnex[];
  /** Annexes of a section without challenges, which the librarian hands itself (moon only). */
  held: NpcAnnex[];
  /** The world still has chests (every biome but the moon): annexes come from them. */
  fromChests: boolean;
}

/** The librarian's talk: who it is, then the annexes to hand and the ones to see again. */
export function librarianTalk(ctx: LibrarianContext): NpcLine[] {
  const name = ctx.character?.name ?? LIBRARIAN.name;
  const greeting = ctx.character?.greeting ?? LIBRARIAN.greeting;
  const intro: NpcLine = {
    text: `${greeting} Soy ${name} y esta es la Biblioteca 📚. Guardo todos los anexos de «${ctx.sectionTitle}» que vas leyendo.`,
    options: [NEXT],
  };
  const pending = ctx.held.filter(a => !a.read);
  const again = ctx.read.map(a => annexOption(a, `🔁 ${a.emoji} ${a.title}`));
  if (pending.length === 0 && again.length === 0) {
    return [
      intro,
      {
        text: ctx.fromChests
          ? 'Todavía no leíste ningún anexo. Abrí los cofres del camino: lo que leas, yo te lo guardo acá.'
          : 'Todavía no leíste ningún anexo. Hablá con los guardianes de cada desafío: lo que te den, yo te lo guardo acá.',
        options: [BYE],
      },
    ];
  }
  const parts = [
    pending.length > 0
      ? `Tengo ${plural(pending.length, 'anexo', 'anexos')} de la unidad para vos.`
      : '',
    again.length > 0
      ? `${again.length === 1 ? 'Tenés guardado' : 'Tenés guardados'} ${plural(again.length, 'anexo', 'anexos')}: ¿cuál querés volver a ver?`
      : '',
  ].filter(Boolean);
  return [
    intro,
    { text: parts.join(' '), options: [...pending.map(a => annexOption(a)), ...again, BYE] },
  ];
}

/** Hint of a practical tower whose annexes are still unread: who has them. */
export function towerHint(keeper: NpcCharacter): string {
  return `Primero hablá con ${keeper.name} ${keeper.emoji}: tiene los anexos de este desafío.`;
}
