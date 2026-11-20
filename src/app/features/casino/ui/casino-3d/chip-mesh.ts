import * as THREE from 'three';

import { createStageTheme, readCasinoPalette } from './casino-stage';
import type { CasinoPalette, CasinoStage } from './casino-stage';
import { easeChipSettle, easeInOutQuad, easeOutCubic, parallel, tween, wait } from './tween';

/**
 * Real European clay-chip dimensions (39 mm diameter x 3.3 mm thickness at 1 unit = 100 mm;
 * diameter-to-thickness ratio ~= 11.82x).
 */
export const CHIP_DIAMETER = 0.39;
export const CHIP_RADIUS = CHIP_DIAMETER / 2;
export const CHIP_THICKNESS = 0.033;

/** Default maximum chips stacked in one vertical column before splitting like a croupier. */
export const DEFAULT_MAX_CHIPS_PER_COLUMN = 10;

/** Standard casino chip denominations (1 white, 5 red, 25 green, 100 black, 500 purple, 1000 orange/yellow). */
export const STANDARD_CHIP_DENOMINATIONS: readonly number[] = [1, 5, 25, 100, 500, 1000];

/** One denomination count returned by {@link splitIntoChips}. */
export interface ChipBreakdownItem {
  readonly denomination: number;
  readonly count: number;
}

/** Placement of one individual chip inside a multi-column croupier stack. */
export interface ChipPlacement {
  readonly denomination: number;
  readonly column: number;
  readonly row: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotationY: number;
}

/** Options for {@link createChipStack}. */
export interface ChipStackOptions {
  /** Stage palette; falls back to resolving CSS tokens from `documentElement`. */
  readonly palette?: CasinoPalette;
  /** Maximum chips per vertical column before splitting into adjacent columns (default `10`). */
  readonly maxPerColumn?: number;
  /** Subtle organic XZ jitter radius in world units (default `0.008`, i.e. ~0.8 mm). */
  readonly jitter?: number;
}

/** Common options for chip animations. */
export interface ChipAnimationOptions {
  /** Stage providing `reducedMotion`, `requestRender()`, and cancellation on `dispose()`. */
  readonly stage?: CasinoStage;
  /** Duration in milliseconds. */
  readonly duration?: number;
  /** Delay before starting, in milliseconds. */
  readonly delay?: number;
  /** Explicit reduced-motion override when no `stage` is provided. */
  readonly reducedMotion?: boolean;
  /** Explicit abort signal when no `stage` is provided. */
  readonly signal?: AbortSignal;
}

/** Options for {@link tossChips}. */
export interface TossChipsOptions extends ChipAnimationOptions {
  /** Parabolic arc height above the felt (default `0.42`). */
  readonly arcHeight?: number;
}

/** Options for {@link payWinningChips}. */
export interface PayChipsOptions extends ChipAnimationOptions {
  /** Pause in ms after placing the payout beside the original bet before sliding both (default `180`). */
  readonly beatMs?: number;
  /** Drop height for the croupier placing the payout stack (default `0.24`). */
  readonly dropHeight?: number;
  /** Lateral offset direction (`1` = right, `-1` = left, default `1`). */
  readonly side?: 1 | -1;
}

/** Options for {@link collectChips}. */
export interface CollectChipsOptions extends ChipAnimationOptions {
  /** Stagger delay between multiple stacks swept together (default `45` ms). */
  readonly staggerMs?: number;
  /** If true, hides each stack once swept to the dealer side (default `false`). */
  readonly hideOnComplete?: boolean;
}

interface ChipColorScheme {
  readonly body: THREE.Color;
  readonly spot: THREE.Color;
  readonly spotSecondary?: THREE.Color;
  readonly spotCount: number;
}

const chipFaceCache = new Map<string, THREE.CanvasTexture>();
const chipRimCache = new Map<string, THREE.CanvasTexture>();
let sharedChipGeometry: THREE.CylinderGeometry | null = null;
let fallbackPalette: CasinoPalette | null = null;

/**
 * Greedily splits `amount` into the fewest casino chips using `denominations`
 * (defaults to {@link STANDARD_CHIP_DENOMINATIONS}: `[1, 5, 25, 100, 500, 1000]`).
 *
 * Returns items ordered from highest denomination to lowest.
 * Returns `[]` for non-positive amounts or empty/invalid denominations.
 */
export function splitIntoChips(
  amount: number,
  denominations: readonly number[] = STANDARD_CHIP_DENOMINATIONS,
): ChipBreakdownItem[] {
  if (!Number.isFinite(amount) || amount <= 0) return [];
  const validDenoms = [...new Set(denominations.filter(d => Number.isFinite(d) && d > 0))]
    .map(d => Math.floor(d))
    .filter(d => d > 0)
    .sort((a, b) => b - a);

  if (validDenoms.length === 0) return [];

  let remaining = Math.floor(amount);
  const result: ChipBreakdownItem[] = [];

  for (const denom of validDenoms) {
    if (remaining < denom) continue;
    const count = Math.floor(remaining / denom);
    if (count > 0) {
      result.push({ denomination: denom, count });
      remaining -= count * denom;
    }
    if (remaining === 0) break;
  }

  return result;
}

/**
 * Plans neat, slightly jittered multi-column croupier placements for an ordered list
 * of chip denominations (highest denomination placed at the bottom of the first column).
 * Pure function suitable for unit testing without WebGL.
 */
export function planChipColumns(
  breakdown: readonly ChipBreakdownItem[],
  options: { readonly maxPerColumn?: number; readonly jitter?: number } = {},
): readonly ChipPlacement[] {
  const maxPerColumn = Math.max(
    1,
    Math.floor(options.maxPerColumn ?? DEFAULT_MAX_CHIPS_PER_COLUMN),
  );
  const jitter = Math.max(0, options.jitter ?? 0.008);

  const flatChips: number[] = [];
  for (const item of breakdown) {
    for (let i = 0; i < item.count; i++) {
      flatChips.push(item.denomination);
    }
  }
  if (flatChips.length === 0) return [];

  const columnCount = Math.ceil(flatChips.length / maxPerColumn);
  const colSpacing = CHIP_DIAMETER * 1.12;
  const placements: ChipPlacement[] = [];

  for (let idx = 0; idx < flatChips.length; idx++) {
    const column = Math.floor(idx / maxPerColumn);
    const row = idx % maxPerColumn;
    const colOffset = columnOffset(column, columnCount, colSpacing);

    // Deterministic subtle hand-stacked micro-jitter (no Math.random flicker between renders).
    const jx = row === 0 ? 0 : Math.sin(idx * 2.17 + column * 1.3) * jitter;
    const jz = row === 0 ? 0 : Math.cos(idx * 1.73 + column * 2.1) * jitter;
    const rotationY = (idx * 1.19 + column * 0.77) % (Math.PI * 2);

    placements.push({
      denomination: flatChips[idx],
      column,
      row,
      x: roundZero(colOffset.x + jx),
      y: CHIP_THICKNESS / 2 + row * CHIP_THICKNESS,
      z: roundZero(colOffset.z + jz),
      rotationY,
    });
  }

  return placements;
}

/**
 * Creates one clay casino chip mesh with real 39 mm x 3.3 mm proportions,
 * 6–8 edge spots around the rim, an inner clay mold ring, and center denomination inlay.
 */
export function createChip(denomination: number, palette?: CasinoPalette): THREE.Mesh {
  const pal = palette ?? getDefaultPalette();
  const faceTexture = getChipFaceTexture(denomination, pal);
  const rimTexture = getChipRimTexture(denomination, pal);

  const rimMat = new THREE.MeshStandardMaterial({
    map: rimTexture,
    roughness: 0.55,
    metalness: 0.08,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTexture,
    roughness: 0.46,
    metalness: 0.06,
  });

  // CylinderGeometry material slots: 0 = side rim, 1 = top cap, 2 = bottom cap.
  const mesh = new THREE.Mesh(getSharedChipGeometry(), [rimMat, faceMat, faceMat]);
  mesh.name = `chip-${denomination}`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Splits `amount` greedily into the fewest chips and arranges them into neat,
 * slightly jittered croupier columns sitting flush on `y = 0`.
 */
export function createChipStack(
  amount: number,
  denominations: readonly number[] = STANDARD_CHIP_DENOMINATIONS,
  options: ChipStackOptions = {},
): THREE.Group {
  const palette = options.palette ?? getDefaultPalette();
  const breakdown = splitIntoChips(amount, denominations);
  const placements = planChipColumns(breakdown, {
    maxPerColumn: options.maxPerColumn,
    jitter: options.jitter,
  });

  const group = new THREE.Group();
  group.name = `chip-stack-${Math.floor(amount)}`;

  for (const slot of placements) {
    const chip = createChip(slot.denomination, palette);
    chip.position.set(slot.x, slot.y, slot.z);
    chip.rotation.y = slot.rotationY;
    group.add(chip);
  }

  return group;
}

/**
 * Places a chip or stack onto `target` with a short drop and a crisp clay-chip
 * click-like settle (tiny bounce, no rubbery overshoot).
 */
export async function dropChipStack(
  stack: THREE.Object3D,
  target: THREE.Vector3Like,
  options: ChipAnimationOptions & { readonly dropHeight?: number } = {},
): Promise<void> {
  const dropHeight = options.dropHeight ?? 0.22;
  const duration = options.duration ?? 210;
  const reduced = options.reducedMotion ?? options.stage?.reducedMotion ?? false;

  if (reduced) {
    stack.position.set(target.x, target.y, target.z);
    options.stage?.requestRender();
    return;
  }

  stack.position.set(target.x, target.y + dropHeight, target.z);
  await runChipTween(options, {
    from: 0,
    to: 1,
    duration,
    delay: options.delay,
    ease: easeChipSettle,
    onUpdate: settled => {
      stack.position.set(target.x, target.y + dropHeight * (1 - settled), target.z);
    },
    onComplete: () => {
      stack.position.set(target.x, target.y, target.z);
    },
  });
}

/**
 * Tosses chips along a gentle parabolic arc from `from` to `to`, finishing with
 * a crisp click-like settle on the felt.
 */
export async function tossChips(
  chips: THREE.Object3D,
  from: THREE.Vector3Like,
  to: THREE.Vector3Like,
  options: TossChipsOptions = {},
): Promise<void> {
  const duration = options.duration ?? 380;
  const arcHeight = options.arcHeight ?? 0.42;
  const reduced = options.reducedMotion ?? options.stage?.reducedMotion ?? false;

  if (reduced) {
    chips.position.set(to.x, to.y, to.z);
    chips.rotation.z = 0;
    options.stage?.requestRender();
    return;
  }

  chips.position.set(from.x, from.y, from.z);

  await runChipTween(options, {
    from: 0,
    to: 1,
    duration,
    delay: options.delay,
    ease: easeOutCubic,
    onUpdate: t => {
      const x = from.x + (to.x - from.x) * t;
      const z = from.z + (to.z - from.z) * t;
      // Parabolic flight for first 82%, then crisp micro-click settle in the last 18%.
      let yOffset: number;
      if (t < 0.82) {
        const flight = t / 0.82;
        yOffset = Math.sin(flight * Math.PI) * arcHeight;
      } else {
        const bounce = (t - 0.82) / 0.18;
        yOffset = Math.sin(bounce * Math.PI) * 0.024;
      }
      chips.position.set(x, from.y + (to.y - from.y) * t + yOffset, z);
      chips.rotation.z = Math.sin(t * Math.PI) * 0.16;
    },
    onComplete: () => {
      chips.position.set(to.x, to.y, to.z);
      chips.rotation.z = 0;
    },
  });
}

/**
 * Authentic European croupier payout animation:
 * 1. Places `payoutStack` neatly NEXT to the original `betStack` with a crisp drop.
 * 2. Holds for a brief readable beat.
 * 3. Slides both stacks together smoothly to `playerTarget`.
 */
export async function payWinningChips(
  betStack: THREE.Object3D,
  payoutStack: THREE.Object3D,
  playerTarget: THREE.Vector3Like,
  options: PayChipsOptions = {},
): Promise<void> {
  const side = options.side ?? 1;
  const besideOffset = CHIP_DIAMETER * 1.18 * side;
  const besidePos = {
    x: betStack.position.x + besideOffset,
    y: betStack.position.y,
    z: betStack.position.z,
  };
  const reduced = options.reducedMotion ?? options.stage?.reducedMotion ?? false;

  if (reduced) {
    betStack.position.set(playerTarget.x, playerTarget.y, playerTarget.z);
    payoutStack.position.set(playerTarget.x + besideOffset, playerTarget.y, playerTarget.z);
    options.stage?.requestRender();
    return;
  }

  // Step 1: Croupier drops the payout stack right beside the winning bet.
  await dropChipStack(payoutStack, besidePos, {
    ...options,
    duration: Math.min(options.duration ?? 220, 240),
    dropHeight: options.dropHeight ?? 0.24,
  });
  if (options.signal?.aborted || options.stage?.isDisposed) return;

  // Step 2: Brief beat so the student clearly sees the 1:1 / 3:2 / 35:1 payout beside their bet.
  const beatMs = options.beatMs ?? 180;
  if (beatMs > 0) {
    if (options.stage) {
      await options.stage.tweens.wait(beatMs);
    } else {
      await wait(beatMs, { reducedMotion: false, signal: options.signal });
    }
  }
  if (options.signal?.aborted || options.stage?.isDisposed) return;

  // Step 3: Slide both stacks smoothly toward the player.
  const betStart = betStack.position.clone();
  const payStart = payoutStack.position.clone();
  const slideDuration = options.duration ?? 420;

  await runChipTween(options, {
    from: 0,
    to: 1,
    duration: slideDuration,
    ease: easeInOutQuad,
    onUpdate: t => {
      betStack.position.set(
        betStart.x + (playerTarget.x - betStart.x) * t,
        betStart.y + (playerTarget.y - betStart.y) * t,
        betStart.z + (playerTarget.z - betStart.z) * t,
      );
      payoutStack.position.set(
        payStart.x + (playerTarget.x + besideOffset - payStart.x) * t,
        payStart.y + (playerTarget.y - payStart.y) * t,
        payStart.z + (playerTarget.z - payStart.z) * t,
      );
    },
    onComplete: () => {
      betStack.position.set(playerTarget.x, playerTarget.y, playerTarget.z);
      payoutStack.position.set(playerTarget.x + besideOffset, playerTarget.y, playerTarget.z);
    },
  });
}

/**
 * Croupier rake/sweep: slides one or more losing chip stacks flat across the felt
 * toward `target` (typically the dealer chip rack).
 */
export async function collectChips(
  chips: THREE.Object3D | readonly THREE.Object3D[],
  target: THREE.Vector3Like,
  options: CollectChipsOptions = {},
): Promise<void> {
  const list: readonly THREE.Object3D[] = chips instanceof THREE.Object3D ? [chips] : chips;
  if (list.length === 0) return;

  const duration = options.duration ?? 360;
  const staggerMs = options.staggerMs ?? 45;
  const hideOnComplete = options.hideOnComplete ?? false;
  const reduced = options.reducedMotion ?? options.stage?.reducedMotion ?? false;

  if (reduced) {
    for (const item of list) {
      item.position.set(target.x, target.y, target.z);
      if (hideOnComplete) item.visible = false;
    }
    options.stage?.requestRender();
    return;
  }

  await parallel(
    list.map((item, idx) => async (): Promise<void> => {
      const start = item.position.clone();
      await runChipTween(options, {
        from: 0,
        to: 1,
        duration,
        delay: (options.delay ?? 0) + idx * staggerMs,
        ease: easeInOutQuad,
        onUpdate: t => {
          item.position.set(
            start.x + (target.x - start.x) * t,
            start.y + (target.y - start.y) * t,
            start.z + (target.z - start.z) * t,
          );
        },
        onComplete: () => {
          item.position.set(target.x, target.y, target.z);
          if (hideOnComplete) item.visible = false;
        },
      });
    }),
  );
}

/** Frees per-stack materials while preserving the shared chip geometry and texture caches. */
export function disposeChipStack(stack: THREE.Object3D): void {
  stack.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of materials) {
      mat.dispose();
    }
  });
}

/** Frees all cached chip textures and the shared cylinder geometry. */
export function clearChipTextureCache(): void {
  for (const tex of chipFaceCache.values()) tex.dispose();
  for (const tex of chipRimCache.values()) tex.dispose();
  chipFaceCache.clear();
  chipRimCache.clear();
  sharedChipGeometry?.dispose();
  sharedChipGeometry = null;
}

function runChipTween(
  options: ChipAnimationOptions,
  params: {
    readonly from: number;
    readonly to: number;
    readonly duration: number;
    readonly delay?: number;
    readonly ease?: (t: number) => number;
    readonly onUpdate: (value: number) => void;
    readonly onComplete?: () => void;
  },
): Promise<void> {
  if (options.stage) {
    return options.stage.tween({
      ...params,
      reducedMotion: options.reducedMotion,
      signal: options.signal,
    });
  }
  return tween({
    ...params,
    reducedMotion: options.reducedMotion,
    signal: options.signal,
  });
}

/** Maps standard casino denominations to palette colors sourced strictly from CSS tokens. */
function chipSchemeFor(denomination: number, palette: CasinoPalette): ChipColorScheme {
  if (denomination >= 1000) {
    return {
      body: palette.orange,
      spot: palette.yellow,
      spotSecondary: palette.ink,
      spotCount: 8,
    };
  }
  if (denomination >= 500) {
    return {
      body: palette.secondary,
      spot: palette.ivory,
      spotSecondary: palette.gold,
      spotCount: 8,
    };
  }
  if (denomination >= 100) {
    return {
      body: palette.ink,
      spot: palette.gold,
      spotSecondary: palette.ivory,
      spotCount: 8,
    };
  }
  if (denomination >= 25) {
    return {
      body: palette.success,
      spot: palette.gold,
      spotCount: 6,
    };
  }
  if (denomination >= 5) {
    return {
      body: palette.danger,
      spot: palette.ivory,
      spotCount: 6,
    };
  }
  return {
    body: palette.ivory,
    spot: palette.primary,
    spotCount: 6,
  };
}

function getSharedChipGeometry(): THREE.CylinderGeometry {
  sharedChipGeometry ??= new THREE.CylinderGeometry(CHIP_RADIUS, CHIP_RADIUS, CHIP_THICKNESS, 32);
  return sharedChipGeometry;
}

function getDefaultPalette(): CasinoPalette {
  fallbackPalette ??= readCasinoPalette(createStageTheme());
  return fallbackPalette;
}

/** Paints the top/bottom chip face: clay body, radial edge-spot ticks, dashed mold ring, center inlay. */
function getChipFaceTexture(denomination: number, palette: CasinoPalette): THREE.CanvasTexture {
  const key = `chip-face:${palette.signature}:${denomination}`;
  const cached = chipFaceCache.get(key);
  if (cached) return cached;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const scheme = chipSchemeFor(denomination, palette);
    const bodyHex = `#${scheme.body.getHexString()}`;
    const spotHex = `#${scheme.spot.getHexString()}`;
    const spot2Hex = scheme.spotSecondary ? `#${scheme.spotSecondary.getHexString()}` : spotHex;
    const ivoryHex = `#${palette.ivory.getHexString()}`;
    const inkHex = `#${palette.ink.getHexString()}`;
    const goldHex = `#${palette.gold.getHexString()}`;
    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2 - 2;

    // Outer clay body.
    ctx.fillStyle = bodyHex;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // 6–8 edge-spot inserts reaching inward from the rim.
    for (let i = 0; i < scheme.spotCount; i++) {
      const a = (i / scheme.spotCount) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle = i % 2 === 0 ? spotHex : spot2Hex;
      ctx.fillRect(r * 0.72, -6, r * 0.28, 12);
      ctx.restore();
    }

    // Subtle recessed dashed inner clay-mold ring.
    ctx.save();
    ctx.strokeStyle = denomination === 1 ? inkHex : ivoryHex;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Crisp ivory center inlay disc with fine accent border.
    ctx.fillStyle = ivoryHex;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.54, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = denomination >= 100 ? goldHex : bodyHex;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    // Denomination label centered inside the inlay.
    const label = formatChipLabel(denomination);
    const fontSize = label.length >= 4 ? 22 : label.length === 3 ? 25 : 29;
    ctx.fillStyle = inkHex;
    ctx.font = `700 ${fontSize}px ${palette.fontDisplay}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy + 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  chipFaceCache.set(key, texture);
  return texture;
}

/** Paints the cylindrical rim with 6–8 crisp rectangular clay edge-spot inserts. */
function getChipRimTexture(denomination: number, palette: CasinoPalette): THREE.CanvasTexture {
  const key = `chip-rim:${palette.signature}:${denomination}`;
  const cached = chipRimCache.get(key);
  if (cached) return cached;

  const width = 256;
  const height = 24;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const scheme = chipSchemeFor(denomination, palette);
    const bodyHex = `#${scheme.body.getHexString()}`;
    const spotHex = `#${scheme.spot.getHexString()}`;
    const spot2Hex = scheme.spotSecondary ? `#${scheme.spotSecondary.getHexString()}` : spotHex;
    const edgeShade = `#${scheme.body.clone().lerp(palette.ink, 0.22).getHexString()}`;

    ctx.fillStyle = bodyHex;
    ctx.fillRect(0, 0, width, height);

    // Subtle top/bottom bevel darkening on the clay edge.
    ctx.fillStyle = edgeShade;
    ctx.fillRect(0, 0, width, 3);
    ctx.fillRect(0, height - 3, width, 3);

    const step = width / scheme.spotCount;
    const spotW = Math.round(step * 0.34);
    for (let i = 0; i < scheme.spotCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? spotHex : spot2Hex;
      ctx.fillRect(Math.round(i * step + (step - spotW) / 2), 1, spotW, height - 2);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  chipRimCache.set(key, texture);
  return texture;
}

function formatChipLabel(denomination: number): string {
  if (denomination >= 1000 && denomination % 1000 === 0 && denomination >= 10000) {
    return `${denomination / 1000}K`;
  }
  return String(denomination);
}

/** Arranges 1..N croupier columns tightly around `(0, 0)` (row for 2–3, compact cluster for 4+). */
function columnOffset(
  column: number,
  totalColumns: number,
  spacing: number,
): { readonly x: number; readonly z: number } {
  if (totalColumns <= 1) return { x: 0, z: 0 };
  if (totalColumns <= 3) {
    return { x: (column - (totalColumns - 1) / 2) * spacing, z: 0 };
  }
  const colsPerRow = Math.ceil(Math.sqrt(totalColumns));
  const row = Math.floor(column / colsPerRow);
  const col = column % colsPerRow;
  const rows = Math.ceil(totalColumns / colsPerRow);
  return {
    x: (col - (colsPerRow - 1) / 2) * spacing,
    z: (row - (rows - 1) / 2) * spacing,
  };
}

function roundZero(n: number): number {
  return Math.abs(n) < 1e-10 ? 0 : n;
}
