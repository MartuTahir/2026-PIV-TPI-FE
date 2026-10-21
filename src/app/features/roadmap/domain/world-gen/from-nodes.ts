import type {
  Attachment,
  AttachmentType,
  Biome as WorldBiome,
  Module,
  Section as WorldSection,
} from './world-types';
import type { Biome } from '../../data-access/roadmap/biomes';
import {
  defaultIconKeyOf,
  type Activity,
  type IconKey,
  type NodeType,
  type Section,
} from '../../data-access/roadmap/roadmap.models';

// Phase 4b of the move to nodes: the student worlds (archipelago and hexagonal world) keep their
// game and their generator, and only this translates a section of nodes into the towers and chests
// they draw. The world types live in `world-types.ts` next to it.

/** Node types that are a tower (a challenge to beat); the rest are chests (material to read). */
const TOWER_TYPES: ReadonlySet<NodeType> = new Set([
  'theoretical-challenge',
  'practical-challenge',
  'boss',
]);

/** Roadmap biome (3D asset folder) to the palette of the worlds; the rest look like meadow. */
export function worldBiomeOf(biome: Biome | undefined): WorldBiome {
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

/**
 * Prefix of the id of the stretch that holds the chests of a unit without challenges. It starts
 * with `__` like the start and end stretches: the engine keeps those always open and never treats
 * them as towers, and the generator draws their road and chests but no tower.
 */
export const CONTENT_STRETCH_PREFIX = '__content_';

/** Whether a module is the tower-less stretch of a unit without challenges. */
export function isContentStretch(moduleId: string): boolean {
  return moduleId.startsWith(CONTENT_STRETCH_PREFIX);
}

/**
 * A section of nodes as the world draws it: every challenge is a tower, and the contents before
 * it (in the section's order) are its chests. Contents after the last challenge go with the last
 * tower; a section without challenges gets a single stretch with its chests and no tower. Towers and
 * chests keep the node ids, so the student's progress is saved per node. `milestone` nodes (the
 * section's non-evaluated opening marker, e.g. "Fundamentos") get no chest at all: they have no
 * material to read and the backend's `/read` only accepts CONTENT nodes — a chest for one would
 * 409 as soon as the student tried to "read" it.
 */
export function worldSectionOf(section: Section): WorldSection {
  const modules: Module[] = [];
  let pending: Attachment[] = [];
  for (const node of section.activities) {
    if (node.type === 'milestone') {
      continue;
    }
    if (TOWER_TYPES.has(node.type)) {
      const iconKey = node.iconKey ?? defaultIconKeyOf(node.type);
      const t = tower(node.id, node.name, node.description, modules.length, pending, iconKey);
      t.challenge = node.type === 'theoretical-challenge' ? 'theoretical' : 'practical';
      modules.push(t);
      pending = [];
    } else {
      pending.push(chest(node));
    }
  }
  if (pending.length > 0) {
    const last = modules.at(-1);
    if (last) last.attachments.push(...pending);
    else
      modules.push(
        tower(
          `${CONTENT_STRETCH_PREFIX}${section.id}`,
          'Contenido de la unidad',
          '',
          0,
          pending,
          'generic_book',
        ),
      );
  }
  return {
    id: section.id,
    title: section.name,
    description: '',
    order: section.order,
    modules,
    biome: worldBiomeOf(section.biome),
  };
}

function tower(
  id: string,
  title: string,
  description: string | undefined,
  order: number,
  attachments: Attachment[],
  iconKey: IconKey,
): Module {
  return { id, title, description: description ?? '', order, attachments, iconKey };
}

function chest(node: Activity): Attachment {
  return {
    id: node.id,
    title: node.name,
    type: chestType(node),
    description: node.description,
  };
}

function chestType(node: Activity): AttachmentType {
  if (node.resourceType === 'video') return 'video';
  if (node.resourceType === 'pdf' || node.resourceType === 'ppt') return 'document';
  return 'document';
}
