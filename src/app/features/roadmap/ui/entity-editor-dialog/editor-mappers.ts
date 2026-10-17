import type { Biome as EditorBiome } from '../../domain/world-gen/world-types';
import type { Biome as RoadmapBiome } from '../../data-access/roadmap/biomes';
import type {
  Activity,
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
function isChallengeType(type: NodeType): boolean {
  return type === 'theoretical-challenge' || type === 'practical-challenge';
}

/** Trims a dialog field and normalizes a blank input to `undefined`. */
function trimmedOrUndefined(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return trimmed;
}

/**
 * New node from the dialog: one retry by default (tech-debt D10). Mandatory reading (HU-11,
 * T-11.4) is only configurable for content nodes — the dialog's checkbox; other types stay
 * mandatory, unrelated to this HU. The lives policy (T-41.3) only applies to challenge nodes
 * (the backend rejects it elsewhere); new nodes are available unless unchecked.
 */
export function newNodeFromEditor(r: EditorResult): NewActivity {
  const nodeType = r.nodeType ?? 'theory';
  return {
    name: r.title.trim(),
    type: nodeType,
    isMandatory: nodeType === 'theory' ? (r.isMandatory ?? true) : true,
    allowedRetries: isChallengeType(nodeType) ? (r.allowedRetries ?? 1) : 1,
    description: r.description,
    difficulty: isChallengeType(nodeType) ? r.difficulty : undefined,
    resourceUrl: nodeType === 'theory' ? r.url : undefined,
    challengeId: isChallengeType(nodeType) ? trimmedOrUndefined(r.challengeId) : undefined,
    livesPolicy: isChallengeType(nodeType) ? r.livesPolicy : undefined,
    available: r.available ?? true,
    iconKey: isChallengeType(nodeType) ? r.iconKey : undefined,
    contentId: nodeType === 'theory' ? r.contentId : undefined,
    baseXp: isChallengeType(nodeType) ? r.baseXp : undefined,
    rewardCoins: isChallengeType(nodeType) ? r.rewardCoins : undefined,
    allowedItems: isChallengeType(nodeType) ? r.allowedItems : undefined,
    startDate: r.startDate,
    endDate: r.endDate,
    timeLimitMinutes: isChallengeType(nodeType) ? r.timeLimitMinutes : undefined,
    isExam: isChallengeType(nodeType) ? r.isExam : undefined,
  };
}

/** Edited node: maps dialog fields while preserving current properties if omitted. */
export function editedNodeFromEditor(r: EditorResult, current: Activity): NewActivity {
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
    isMandatory:
      nodeType === 'theory' ? (r.isMandatory ?? current.isMandatory) : current.isMandatory,
    allowedRetries: isChallengeType(nodeType)
      ? (r.allowedRetries ?? current.allowedRetries)
      : current.allowedRetries,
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
    baseXp: isChallengeType(nodeType) ? (r.baseXp ?? current.baseXp) : undefined,
    rewardCoins: isChallengeType(nodeType) ? (r.rewardCoins ?? current.rewardCoins) : undefined,
    allowedItems: isChallengeType(nodeType) ? (r.allowedItems ?? current.allowedItems) : undefined,
    startDate: r.startDate ?? current.startDate,
    endDate: r.endDate ?? current.endDate,
    timeLimitMinutes: isChallengeType(nodeType)
      ? (r.timeLimitMinutes ?? current.timeLimitMinutes)
      : undefined,
    isExam: isChallengeType(nodeType) ? (r.isExam ?? current.isExam) : undefined,
  };
}
