import type { BadgeOrigin } from '../data-access/badges/badges.models';
import type { Difficulty, NodeBlockReason, NodeType } from '../data-access/roadmap/roadmap.models';
import type { AttachmentType } from '../domain/world-gen/world-types';
import type { Biome } from '../data-access/roadmap/biomes';

/** Biome of a section (3D world setting), as the teacher sees it in the list editor. */
export const BIOME_LABEL: Record<Biome, { icon: string; label: string }> = {
  Desert: { icon: '🏜️', label: 'Desierto' },
  Forest: { icon: '🌲', label: 'Bosque' },
  Sandstone: { icon: '🏰', label: 'Arenisca' },
  Snow: { icon: '❄️', label: 'Nieve' },
  Nether: { icon: '🌋', label: 'Lava' },
  Space: { icon: '🚀', label: 'Espacio' },
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  BASIC: 'BASIC',
  MEDIUM: 'MEDIUM',
  ADVANCED: 'ADVANCED',
};

export const ATTACHMENT_TYPE_LABEL: Record<AttachmentType, string> = {
  document: 'document',
  video: 'video',
  link: 'link',
  image: 'image',
  exercise: 'exercise',
};

export const BADGE_ORIGIN_LABEL: Record<BadgeOrigin, string> = {
  SYSTEM: 'SYSTEM',
  TEACHER: 'TEACHER',
};

export const ENTITY_KIND_LABEL: Record<string, string> = {
  subject: 'asignatura',
  section: 'unidad',
  module: 'módulo',
  attachment: 'anexo',
  node: 'nodo',
};

export const NODE_TYPE_LABEL: Record<NodeType, string> = {
  theory: 'Contenido',
  'theoretical-challenge': 'Desafío teórico',
  'practical-challenge': 'Desafío práctico',
  boss: 'Examen final',
  milestone: 'Hito',
};

/** Why a locked node cannot be entered, as the student reads it (HU-14). Single place to edit the copy. */
export const NODE_BLOCK_REASON_LABEL: Record<NodeBlockReason, string> = {
  prerequisite_pending: 'Te falta completar un nodo previo',
  content_not_read: 'Te falta leer el material obligatorio de la unidad',
  no_lives: 'No tenés vidas disponibles',
  node_unavailable: 'Este nodo no está disponible',
  course_archived: 'El curso está archivado',
  not_enrolled: 'No estás inscripto en este curso',
  unknown: 'No disponible por ahora',
};
