/**
 * World shapes drawn by the student worlds (archipelago, hexagonal map, 3D).
 * Moved here from the deleted legacy subject model (phase 5): the
 * worlds keep drawing these exact shapes, only the import path changed.
 * `from-nodes.ts` translates node-model sections into these types.
 */

export type AttachmentType = 'document' | 'video' | 'link' | 'image' | 'exercise';

export type Biome = 'meadow' | 'desert' | 'snow' | 'lava';

export interface Attachment {
  id: string;
  title: string;
  type: AttachmentType;
  description?: string;
  url?: string;
}

export interface Module {
  id: string;
  title: string;
  description: string;
  order: number;
  attachments: Attachment[];
  estimatedDuration?: number;
  objectives?: string[];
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
