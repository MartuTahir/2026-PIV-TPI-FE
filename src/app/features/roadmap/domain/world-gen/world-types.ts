/**
 * World shapes drawn by the student worlds (archipelago, hexagonal map, 3D).
 * Moved here from the deleted legacy subject model (phase 5): the
 * worlds keep drawing these exact shapes, only the import path changed.
 * `from-nodes.ts` translates node-model sections into these types.
 */

import type { IconKey } from '../../data-access/roadmap/roadmap.models';

export type AttachmentType = 'document' | 'video' | 'link' | 'image' | 'exercise';

export type Biome =
  | 'meadow'
  | 'desert'
  | 'snow'
  | 'lava'
  | 'space'
  | 'japan'
  | 'zombie'
  | 'cemetery'
  | 'cyberpunk'
  | 'pirate';

/** Kind of challenge a tower stands for (a boss counts as practical). */
export type ChallengeKind = 'theoretical' | 'practical';

export interface Attachment {
  id: string;
  title: string;
  type: AttachmentType;
  description?: string;
  /**
   * Nodes this chest waits for (`Roadmap.connections` origins). Absent when it has no rule of its
   * own, so the world keeps revealing it with its tower.
   */
  prerequisites?: readonly string[];
  /**
   * Whether those prerequisites are met, from the graph and the student's progress. Presentation
   * only: the backend status remains the authority over what can be attempted or read.
   */
  open?: boolean;
}

export interface Module {
  id: string;
  title: string;
  description: string;
  order: number;
  attachments: Attachment[];
  estimatedDuration?: number;
  objectives?: string[];
  /** Icon of the challenge node this tower represents (HU-43, T-43.4) — chosen or type default. */
  iconKey: IconKey;
  /**
   * Kind of challenge the tower is; absent for the synthetic "unit content" tower of a section
   * without challenges. In the space biome a character guards every challenge.
   */
  challenge?: ChallengeKind;
  /**
   * Nodes this tower waits for (`Roadmap.connections` origins). Absent when it has no rule of its
   * own and keeps the linear reveal.
   */
  prerequisites?: readonly string[];
  /**
   * Whether those prerequisites are met, from the graph and the student's progress. Presentation
   * only: the backend status remains the authority over what can be attempted or read.
   */
  open?: boolean;
}

export interface Section {
  id: string;
  title: string;
  description: string;
  order: number;
  modules: Module[];
  color?: string;
  biome?: Biome; // absent = meadow
}

export interface Subject {
  id: string;
  name: string;
  description: string;
  sections: Section[];
  creationDate: string; // ISO string for direct JSON
  modificationDate: string;
}
