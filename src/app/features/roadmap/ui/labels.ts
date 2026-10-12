import type { BadgeOrigin } from '../data-access/badges/badges.models';
import type {
  Difficulty,
  IconKey,
  LivesPolicy,
  NodeBlockReason,
  NodeType,
} from '../data-access/roadmap/roadmap.models';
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
  Japan: { icon: '⛩️', label: 'Japón' },
  Zombie: { icon: '🧟', label: 'Zombie' },
  Cyberpunk: { icon: '🌃', label: 'Cyberpunk' },
  Cemetery: { icon: '🪦', label: 'Cementerio' },
  pirate: { icon: '🏴‍☠️', label: 'Isla pirata' },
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

/** Lives policy of a challenge node (T-41.3), as the teacher sees it in the node editor. */
export const LIVES_POLICY_LABEL: Record<LivesPolicy, string> = {
  STANDARD: 'Común (exige vidas)',
  RECOVERY: 'Recuperación de vida',
  LLM: 'LLM (sin vidas)',
};

/** Icon of a challenge node (HU-43, T-43.3), as the teacher sees it in the icon picker. */
export const ICON_KEY_LABEL: Record<IconKey, string> = {
  generic_star: 'Estrella',
  generic_gem: 'Gema',
  generic_sword: 'Espada',
  generic_book: 'Libro',
  generic_lightning: 'Rayo',
  generic_medal: 'Medalla',
  generic_key: 'Llave',
  generic_skull: 'Calavera',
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

/**
 * Spanish names of the material types Courses reports today (T-42.3). The type is an opaque text
 * (it can be any other), so an unknown one is shown as Courses sent it instead of being rejected.
 */
const MATERIAL_TYPE_LABEL: Record<string, string> = {
  FILE: 'Archivo',
  LINK: 'Enlace',
  GITHUB_REPO: 'Repositorio de GitHub',
  QUIZ: 'Cuestionario',
};

export function materialTypeLabel(type: string): string {
  return MATERIAL_TYPE_LABEL[type] ?? type;
}
