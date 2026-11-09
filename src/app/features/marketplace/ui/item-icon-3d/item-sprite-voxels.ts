import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

<<<<<<< HEAD
import {
  ITEM_SPRITES,
  applyItemVariant,
  type ItemIconVariant,
  type ItemKind,
} from '@2026-p4-fe/ui';

import type { IconModel } from '../../../roadmap/ui/icon-3d/icon-3d.component';
=======
import type { ItemKind } from '@2026-p4-fe/ui';

import type { IconModel } from '../../../roadmap/ui/icon-3d/icon-3d.component';
import type { ItemIconColor } from '../../data-access/item-icon';
import { SPRITE_GRID, itemSpriteMarkup, parsePixelRuns } from './item-sprite';
>>>>>>> origin/develop

// The kit's pixel-art items given volume: every pixel of the sprite becomes a small cube of the
// same colour, a few pixels deep, so the icon the professor picked turns on the arcade stage of
// the roadmap and still is, from the front, the very sprite the rest of the platform draws.

<<<<<<< HEAD
/** The sprites are drawn on a 20 by 20 grid (`viewBox="0 0 20 20"`). */
const GRID = 20;
=======
>>>>>>> origin/develop
/** Thickness of the voxel slab, in pixels: enough to read as a solid when seen edge on. */
const DEPTH = 3;
/**
 * A camera in front of the sprite, a little above and far enough with a narrow lens that its
 * perspective leaves the verticals of the pixels straight; the picker's close, high camera
 * leans them.
 */
const SPRITE_CAMERA = { position: new THREE.Vector3(0, 0.45, 2.6), fov: 24 } as const;
<<<<<<< HEAD
/** Shapes the tiered kinds grow through, as the kit draws them. */
const MAX_TIER: Readonly<Partial<Record<ItemKind, number>>> = {
  shield: 4,
  heart: 3,
  'xp-boost': 3,
  'coins-boost': 3,
};

/** One run of pixels of the sprite: a filled rectangle of one colour. */
export interface PixelRun {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly color: string;
}

/**
 * The sprite markup the kit draws for an item, recoloured for its variant: the kit's own catalog
 * and rules (tier clamped to the kind's range; chest kinds ignore it). Nothing for a kind the
 * kit has no sprite for.
 */
export function itemSpriteMarkup(
  kind: ItemKind,
  tier: number,
  variant: ItemIconVariant,
): string | undefined {
  const max = MAX_TIER[kind];
  const shape = max ? Math.min(max, Math.max(1, Math.round(tier) || 1)) : undefined;
  const sprite = ITEM_SPRITES[shape ? `${kind}${shape}` : kind];
  return sprite ? applyItemVariant(sprite, kind, variant) : undefined;
}

/**
 * Reads the pixel runs of a sprite. The kit writes each colour as one path of `M x y h w v h H x z`
 * rectangles, one per horizontal run of pixels.
 */
export function parsePixelRuns(markup: string): PixelRun[] {
  const runs: PixelRun[] = [];
  for (const path of markup.matchAll(/<path d="([^"]+)" fill="(#[0-9a-f]{6})"/gi)) {
    const [, d, color] = path;
    for (const rect of d.matchAll(/M(\d+) (\d+)h(\d+)v(\d+)H\d+z/g)) {
      runs.push({
        x: Number(rect[1]),
        y: Number(rect[2]),
        width: Number(rect[3]),
        height: Number(rect[4]),
        color: color.toLowerCase(),
      });
    }
  }
  return runs;
}

=======
>>>>>>> origin/develop
/**
 * Builds the voxel slab of a sprite, face-first along +z, one unit wide: one mesh per colour,
 * its runs merged, so an icon costs a handful of draw calls however many pixels it has.
 */
export function buildSpriteVoxels(markup: string): THREE.Group {
  const group = new THREE.Group();
  const runs = parsePixelRuns(markup);
  // Centred on the pixels themselves, not on the grid: a sprite drawn off the middle of its
  // grid (a cluster of hearts) would otherwise turn around a point beside it.
  const left = Math.min(...runs.map(run => run.x));
  const right = Math.max(...runs.map(run => run.x + run.width));
  const top = Math.min(...runs.map(run => run.y));
  const bottom = Math.max(...runs.map(run => run.y + run.height));
  const centerX = (left + right) / 2;
  const centerY = (top + bottom) / 2;
  const byColor = new Map<string, THREE.BufferGeometry[]>();
  for (const run of runs) {
    const box = new THREE.BoxGeometry(run.width, run.height, DEPTH);
    // The sprite's y grows downward; the stage's y grows upward.
    box.translate(run.x + run.width / 2 - centerX, centerY - run.y - run.height / 2, 0);
    const list = byColor.get(run.color) ?? [];
    list.push(box);
    byColor.set(run.color, list);
  }
  for (const [color, boxes] of byColor) {
    const merged = mergeGeometries(boxes);
    for (const box of boxes) box.dispose();
    if (!merged) continue;
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      roughness: 0.85,
      metalness: 0,
    });
    group.add(new THREE.Mesh(merged, material));
  }
<<<<<<< HEAD
  group.scale.setScalar(1 / GRID);
=======
  group.scale.setScalar(1 / SPRITE_GRID);
>>>>>>> origin/develop
  return group;
}

/**
 * The voxel model of an item for the 3D icon, or nothing when the kit has no sprite for the kind.
 */
export function itemSpriteModel(
  kind: ItemKind,
  tier: number,
<<<<<<< HEAD
  variant: ItemIconVariant,
): IconModel | undefined {
  const markup = itemSpriteMarkup(kind, tier, variant);
  if (!markup) return undefined;
  return {
    key: `sprite_${kind}_${tier}_${variant}`,
=======
  color: ItemIconColor,
): IconModel | undefined {
  const markup = itemSpriteMarkup(kind, tier, color);
  if (!markup) return undefined;
  return {
    key: `sprite_${kind}_${tier}_${color}`,
>>>>>>> origin/develop
    build: () => buildSpriteVoxels(markup),
    faceCamera: true,
    camera: SPRITE_CAMERA,
  };
}
