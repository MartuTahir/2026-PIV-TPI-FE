import type { Biome as EditorBiome } from '../../domain/world-gen/world-types';
import type { Biome as RoadmapBiome } from '../../data-access/roadmap/biomes';
import type {
  EditableActivity,
  IconKey,
  LivesPolicy,
  NewActivity,
  NodeType,
} from '../../data-access/roadmap/roadmap.models';
import type { EditorResult } from './entity-editor-dialog.component';

// Shared by the teacher map and the list editor, so both save nodes and sections the same way.

/** Roadmap biomes (3D asset folders) predate the editor palette — map for the dialog only. */
export function toEditorBiome(biome: RoadmapBiome | undefined): EditorBiome {
  if (biome === 'Desert') return 'desert';
  if (biome === 'Snow') return 'snow';
  if (biome === 'Nether') return 'lava';
  if (biome === 'Space') return 'space';
  if (biome === 'Japan') return 'japan';
  if (biome === 'Zombie') return 'zombie';
  if (biome === 'Cyberpunk') return 'cyberpunk';
  if (biome === 'Cemetery') return 'cemetery';
  if (biome === 'pirate') return 'pirate';
  return 'meadow';
}

/** Dialog palette back to roadmap biomes. */
export function toRoadmapBiome(biome: EditorBiome): RoadmapBiome {
  if (biome === 'desert') return 'Desert';
  if (biome === 'snow') return 'Snow';
  if (biome === 'lava') return 'Nether';
  if (biome === 'space') return 'Space';
  if (biome === 'japan') return 'Japan';
  if (biome === 'zombie') return 'Zombie';
  if (biome === 'cyberpunk') return 'Cyberpunk';
  if (biome === 'cemetery') return 'Cemetery';
  if (biome === 'pirate') return 'pirate';
  return 'Forest';
}

/** Challenge-type nodes (theoretical/practical): the backend requires a challengeId. */
export function isChallengeType(type: NodeType): boolean {
  return type === 'theoretical-challenge' || type === 'practical-challenge';
}

/** Field value of a date and time (`'yyyy-mm-ddTHH:mm'`, local time) as an ISO-8601 instant. */
export function localDateTimeToIso(value: string): string | undefined {
  if (!value.trim()) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

/** ISO-8601 instant as the value of a date and time field (`'yyyy-mm-ddTHH:mm'`, local time). */
export function isoToLocalDateTime(value: string | undefined): string {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  const pad = (part: number): string => String(part).padStart(2, '0');
  return (
    `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}` +
    `T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`
  );
}

/**
 * Local `'yyyy-mm-ddTHH:mm'` of today at midnight: the opening a new node starts with (E-04), so the
 * teacher does not have to type a date the past only to make the node usable.
 */
export function todayLocalDateTime(now: Date = new Date()): string {
  const pad = (part: number): string => String(part).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T00:00`;
}

/**
 * Whether the availability window closes before it opens, as the backend refuses it. Both ends
 * are ISO-8601 instants; a missing end means no bound, so it never conflicts.
 */
export function windowClosesBeforeItOpens(
  availableFrom: string | undefined,
  availableUntil: string | undefined,
): boolean {
  if (!availableFrom || !availableUntil) return false;
  const from = new Date(availableFrom).getTime();
  const until = new Date(availableUntil).getTime();
  if (Number.isNaN(from) || Number.isNaN(until)) return false;
  return until <= from;
}

/** Attempts or time limit typed in a field: blank means clear the saved value. */
export function countOf(value: string): number | null {
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
}

/** Whether a count field holds something the backend rejects (not a whole number of 0 or more). */
export function countIsInvalid(value: string): boolean {
  const trimmed = value.trim();
  return trimmed !== '' && !/^\d+$/.test(trimmed);
}

/** Trims a dialog field and normalizes a blank input to `undefined`. */
function trimmedOrUndefined(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return trimmed;
}

/** Types whose "mandatory" the dialog edits: a reading (HU-11) and a challenge. */
function hasMandatoryChoice(type: NodeType): boolean {
  return type === 'theory' || isChallengeType(type);
}

/**
 * Availability window of the node, as the dialog holds it. Absent means no bound: the POST omits
 * it and the full PUT clears it, which is what emptying the fields means.
 */
function windowOf(r: EditorResult): Pick<NewActivity, 'availableFrom' | 'availableUntil'> {
  const window: Pick<NewActivity, 'availableFrom' | 'availableUntil'> = {};
  const from = r.availableFrom?.trim();
  if (from) window.availableFrom = from;
  const until = r.availableUntil?.trim();
  if (until) window.availableUntil = until;
  return window;
}

/**
 * Attempts override and time limit: only a challenge node carries them. Absent leaves the Motor
 * deciding the attempts (P-23) and the challenge without a time limit, so neither is defaulted.
 */
function limitsOf(
  type: NodeType,
  r: EditorResult,
  clearBlank = false,
): Pick<NewActivity, 'allowedRetries' | 'timeLimitMinutes'> {
  const limits: Pick<NewActivity, 'allowedRetries' | 'timeLimitMinutes'> = {};
  if (!isChallengeType(type)) return limits;
  if (typeof r.allowedRetries === 'number' && r.allowedRetries >= 0) {
    limits.allowedRetries = Math.floor(r.allowedRetries);
  } else if (clearBlank) {
    limits.allowedRetries = null;
  }
  if (typeof r.timeLimitMinutes === 'number' && r.timeLimitMinutes >= 0) {
    limits.timeLimitMinutes = Math.floor(r.timeLimitMinutes);
  } else if (clearBlank) {
    limits.timeLimitMinutes = null;
  }
  return limits;
}

/**
 * New node from the dialog: one retry by default (tech-debt D10). Mandatory is the dialog's
 * checkbox for a reading (HU-11, T-11.4) and a challenge; other types stay mandatory. The lives
 * policy (T-41.3) only applies to challenge nodes (the backend rejects it elsewhere); new nodes
 * are available unless unchecked.
 */
export function newNodeFromEditor(r: EditorResult): NewActivity {
  const nodeType = r.nodeType ?? 'theory';
  return {
    name: r.title.trim(),
    type: nodeType,
    isMandatory: hasMandatoryChoice(nodeType) ? (r.isMandatory ?? true) : true,
    description: r.description,
    difficulty: isChallengeType(nodeType) ? r.difficulty : undefined,
    resourceUrl: nodeType === 'theory' ? r.url : undefined,
    challengeId: isChallengeType(nodeType) ? trimmedOrUndefined(r.challengeId) : undefined,
    livesPolicy: isChallengeType(nodeType) ? r.livesPolicy : undefined,
    available: r.available ?? true,
    iconKey: isChallengeType(nodeType) ? r.iconKey : undefined,
    contentId: nodeType === 'theory' ? r.contentId : undefined,
    ...windowOf(r),
    ...limitsOf(nodeType, r),
    // The AI flag is not part of the node body: the store saves it on its own endpoint.
    usesAi: r.usesAi ?? false,
    ...(isChallengeType(nodeType) && r.allowedItemEffects !== undefined
      ? { allowedItemEffects: [...r.allowedItemEffects] }
      : {}),
  };
}

/**
 * Edited node: the dialog changes name, type, description, link, mandatory, the availability
 * window and, for a challenge, its attempts, time limit and difficulty; the rest is kept.
 * Only an {@link EditableActivity} can be edited — a start/end boundary (HU-64) is owned by the
 * system and the dialog never opens on one.
 */
export function editedNodeFromEditor(r: EditorResult, current: EditableActivity): NewActivity {
  const nodeType = r.nodeType ?? current.type;
  const livesPolicy: LivesPolicy = isChallengeType(nodeType)
    ? (r.livesPolicy ?? current.livesPolicy ?? 'STANDARD')
    : 'STANDARD';
  const iconKey: IconKey | undefined = isChallengeType(nodeType)
    ? (r.iconKey ?? current.iconKey)
    : undefined;
  return {
    name: r.title.trim() || current.name,
    type: nodeType,
    isMandatory: hasMandatoryChoice(nodeType)
      ? (r.isMandatory ?? current.isMandatory)
      : current.isMandatory,
    description: r.description,
    difficulty: isChallengeType(nodeType)
      ? (r.difficulty ?? current.difficulty)
      : current.difficulty,
    resourceUrl: nodeType === 'theory' ? r.url : undefined,
    resourceType: current.resourceType,
    challengeId: isChallengeType(nodeType)
      ? (trimmedOrUndefined(r.challengeId) ?? current.challengeId)
      : undefined,
    livesPolicy,
    available: r.available ?? current.available ?? true,
    iconKey,
    // Only reading nodes link a Courses material (HU-04); absent keeps the current one.
    contentId: nodeType === 'theory' ? r.contentId : undefined,
    ...windowOf(r),
    ...limitsOf(nodeType, r, true),
    ...(isChallengeType(nodeType)
      ? {
          allowedRetries: r.allowedRetries,
          timeLimitMinutes: r.timeLimitMinutes,
        }
      : {}),
  };
}
