import type { WorldLayout } from './world-gen';

/** Anything the world draws with a fog of its own: a section attachment or a placed marker. */
export interface FogNodeOwner {
  /** Id of the node (world attachment). */
  readonly id?: string;
  /** Id of the node on a placed marker, where the world attachment's `id` becomes this one. */
  readonly attachmentId?: string;
  readonly prerequisites?: readonly string[];
}

/**
 * Node whose open state reveals a chest: its own rule when it has one, so its fog follows the node
 * it waits for and not automatically its tower; otherwise the tower it is drawn with.
 */
export function fogNodeOf(attachment: FogNodeOwner, towerId: string): string {
  const ownId = attachment.id ?? attachment.attachmentId;
  return attachment.prerequisites && attachment.prerequisites.length > 0 && ownId ? ownId : towerId;
}

/** A node under the fog, where the engine draws its puffs. */
export interface FogAnchor {
  /** Node the fog follows (a tower id, or a chest id when the chest has its own rule). */
  readonly nodeId: string;
  /** Tower or chest drawn at this spot (`moduleId` or `attachmentId`). */
  readonly placementId: string;
  readonly q: number;
  readonly r: number;
  readonly ox: number;
  readonly oz: number;
  /** Dense over a blocked tower, lighter over the chests that travel with it. */
  readonly dense: boolean;
}

/**
 * Nodes the fog covers, without walling the road: every stretch stays visible and walkable, and the
 * fog only marks the towers whose prerequisites are still pending (dense) and the chests hidden
 * with them (lighter). A chest with its own rule is evaluated by its own node id, so it can be
 * revealed while its tower is not, or stay fogged after the tower opened.
 */
export function fogAnchorsOf(
  layout: Pick<WorldLayout, 'modules' | 'attachments'>,
  isOpen: (nodeId: string) => boolean,
): FogAnchor[] {
  const anchors: FogAnchor[] = [];
  for (const module of layout.modules) {
    // Start, market, flag and the unit-content stretch are never fogged.
    if (module.moduleId.startsWith('__') || isOpen(module.moduleId)) continue;
    anchors.push({
      nodeId: module.moduleId,
      placementId: module.moduleId,
      q: module.q,
      r: module.r,
      ox: module.ox,
      oz: module.oz,
      dense: true,
    });
  }
  for (const attachment of layout.attachments) {
    const nodeId = fogNodeOf(attachment, attachment.moduleId);
    if (isOpen(nodeId)) continue;
    anchors.push({
      nodeId,
      placementId: attachment.attachmentId,
      q: attachment.q,
      r: attachment.r,
      ox: attachment.ox,
      oz: attachment.oz,
      dense: false,
    });
  }
  return anchors;
}
