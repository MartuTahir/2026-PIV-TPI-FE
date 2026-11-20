import * as THREE from 'three';

import { createStageTheme, readCasinoPalette } from './casino-stage';
import type { CasinoPalette, CasinoStage } from './casino-stage';
import { easeInOutQuad, easeOutCubic, tween, wait } from './tween';

/** Real poker-size card dimensions (63 mm x 88 mm at 1 unit = 100 mm). */
export const CARD_WIDTH = 0.63;
export const CARD_HEIGHT = 0.88;
export const CARD_THICKNESS = 0.008;
export const CARD_CORNER_RADIUS = 0.045;

/** Supported card decks. */
export type CardDeck = 'french' | 'spanish';

/** French deck rank character matching `BlackjackCard.java` (`A, 2-9, T, J, Q, K`). */
export type FrenchRank =
  'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'T' | 'J' | 'Q' | 'K';

/** French deck suit character matching `BlackjackCard.java` (`S, H, D, C`). */
export type FrenchSuit = 'S' | 'H' | 'D' | 'C';

/** Parsed French playing card. */
export interface ParsedFrenchCard {
  readonly deck: 'french';
  readonly code: string;
  readonly rank: FrenchRank;
  readonly suit: FrenchSuit;
  /** Human-readable rank printed on the card (`'T'` -> `'10'`). */
  readonly displayRank: string;
  readonly color: 'red' | 'black';
  /** Base Blackjack points counting Ace as 1 (`1..10`). */
  readonly points: number;
  readonly isAce: boolean;
}

/** Spanish 40-card deck numbers matching `TrucoCard.java` (no 8 or 9). */
export type SpanishNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 10 | 11 | 12;

/** Spanish deck suit character matching `TrucoCard.java` (`E` espada, `B` basto, `O` oro, `C` copa). */
export type SpanishSuit = 'E' | 'B' | 'O' | 'C';

/** Parsed Spanish 40-card playing card. */
export interface ParsedSpanishCard {
  readonly deck: 'spanish';
  readonly code: string;
  readonly number: SpanishNumber;
  readonly suit: SpanishSuit;
  /** True for Sota (10), Caballo (11), and Rey (12). */
  readonly isFigure: boolean;
}

/** Union of either parsed deck card. */
export type ParsedCard = ParsedFrenchCard | ParsedSpanishCard;

/** Computed Blackjack hand total matching `BlackjackHand.java`. */
export interface BlackjackTotal {
  /** Best total (aces count 11 while total <= 21). */
  readonly total: number;
  /** True when at least one ace is currently counted as 11. */
  readonly soft: boolean;
  /** True when total exceeds 21. */
  readonly bust: boolean;
  /** True for a 2-card 21 (caller still checks `!fromSplit` for natural payout). */
  readonly blackjack: boolean;
}

/** Options for {@link createCard}. */
export interface CreateCardOptions {
  /**
   * Explicit deck (`'french'` for Blackjack, `'spanish'` for Truco).
   * Always pass `deck` when known because codes `2C`–`7C` exist in both decks.
   */
  readonly deck?: CardDeck;
  /** Stage palette; falls back to reading CSS tokens from `documentElement`. */
  readonly palette?: CasinoPalette;
  /** Overrides initial orientation (`true` when `code !== null`, `false` when `code === null`). */
  readonly faceUp?: boolean;
}

/** Common animation options for card helpers. */
export interface CardAnimationOptions {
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

/** Options for {@link flip}. */
export interface FlipCardOptions extends CardAnimationOptions {
  /** Target face-up state (defaults to toggling `card.faceUp`). */
  readonly faceUp?: boolean;
  /** Optional card code to reveal on the face as the card flips up (e.g. dealer hole card). */
  readonly code?: string;
  /** Deck to use when `code` is passed (defaults to `card.deck`). */
  readonly deck?: CardDeck;
  /** Lift height during the flip (default `0.16`). */
  readonly liftHeight?: number;
}

/** Options for {@link dealTo}. */
export interface DealCardOptions extends CardAnimationOptions {
  /** Whether to flip the card face up during or at the end of the slide (default `false`). */
  readonly flip?: boolean;
  /** Optional code to reveal when `flip` is true. */
  readonly code?: string;
  /** Target Y rotation in radians (defaults to current `card.rotation.y`). */
  readonly targetRotationY?: number;
  /** Slight arc height above the felt while sliding (default `0.14`). */
  readonly arcHeight?: number;
}

/** Options for {@link moveTo}. */
export interface MoveCardOptions extends CardAnimationOptions {
  /** Target Y rotation in radians (defaults to current `card.rotation.y`). */
  readonly targetRotationY?: number;
  /** Slight arc height above the felt (default `0.12`). */
  readonly arcHeight?: number;
}

/**
 * 3D playing card object (`THREE.Group`) with thin rounded geometry, cached face/back
 * CanvasTextures, and an optional golden glow outline for selectable/active cards.
 */
export class CardMesh extends THREE.Group {
  cardCode: string | null;
  deck: CardDeck;
  faceUp: boolean;
  highlighted = false;
  readonly palette: CasinoPalette;
  readonly bodyMesh: THREE.Mesh;
  readonly faceMaterial: THREE.MeshStandardMaterial;
  readonly backMaterial: THREE.MeshStandardMaterial;
  readonly edgeMaterial: THREE.MeshStandardMaterial;
  readonly highlightMesh: THREE.Mesh;
  /** Base Y elevation when not lifted by highlight. */
  baseY = 0;

  constructor(
    code: string | null,
    deck: CardDeck,
    faceUp: boolean,
    palette: CasinoPalette,
    bodyMesh: THREE.Mesh,
    faceMaterial: THREE.MeshStandardMaterial,
    backMaterial: THREE.MeshStandardMaterial,
    edgeMaterial: THREE.MeshStandardMaterial,
    highlightMesh: THREE.Mesh,
  ) {
    super();
    this.name = code ? `card-${deck}-${code}` : `card-${deck}-back`;
    this.cardCode = code;
    this.deck = deck;
    this.faceUp = faceUp;
    this.palette = palette;
    this.bodyMesh = bodyMesh;
    this.faceMaterial = faceMaterial;
    this.backMaterial = backMaterial;
    this.edgeMaterial = edgeMaterial;
    this.highlightMesh = highlightMesh;
    this.add(bodyMesh, highlightMesh);
    this.rotation.z = faceUp ? 0 : Math.PI;
  }
}

const FRENCH_RANKS = 'A23456789TJQK';
const FRENCH_SUITS = 'SHDC';
const SPANISH_NUMBERS = new Set<number>([1, 2, 3, 4, 5, 6, 7, 10, 11, 12]);
const SPANISH_SUITS = 'EBOC';

const TEX_W = 256;
const TEX_H = Math.round((TEX_W * CARD_HEIGHT) / CARD_WIDTH); // 358 px (63:88 poker ratio)

const textureCache = new Map<string, THREE.CanvasTexture>();
let sharedCardGeometry: THREE.BufferGeometry | null = null;
let sharedHighlightGeometry: THREE.BufferGeometry | null = null;
let fallbackPalette: CasinoPalette | null = null;

/**
 * Parses a French playing card code matching `BlackjackCard.java` (`"AS"`, `"TD"`, `"7H"`, `"QC"`).
 * Returns `null` when the code is not a valid French card.
 */
export function parseFrenchCard(code: string): ParsedFrenchCard | null {
  if (typeof code !== 'string') return null;
  const trimmed = code.trim().toUpperCase();
  if (trimmed.length !== 2) return null;
  const rank = trimmed[0];
  const suit = trimmed[1];
  const rankIdx = FRENCH_RANKS.indexOf(rank);
  if (rankIdx < 0 || !FRENCH_SUITS.includes(suit)) return null;

  return {
    deck: 'french',
    code: trimmed,
    rank: rank as FrenchRank,
    suit: suit as FrenchSuit,
    displayRank: rank === 'T' ? '10' : rank,
    color: suit === 'H' || suit === 'D' ? 'red' : 'black',
    points: Math.min(rankIdx + 1, 10),
    isAce: rank === 'A',
  };
}

/**
 * Parses a 40-card Spanish deck code matching `TrucoCard.java` (`"1E"`, `"7O"`, `"12B"`, `"3C"`).
 * Rejects 8 and 9 and any invalid suit. Returns `null` when invalid.
 */
export function parseSpanishCard(code: string): ParsedSpanishCard | null {
  if (typeof code !== 'string') return null;
  const trimmed = code.trim().toUpperCase();
  if (trimmed.length < 2 || trimmed.length > 3) return null;

  const suit = trimmed[trimmed.length - 1];
  if (!SPANISH_SUITS.includes(suit)) return null;

  const numPart = trimmed.slice(0, -1);
  if (!/^\d+$/.test(numPart)) return null;
  const num = Number(numPart);
  if (!SPANISH_NUMBERS.has(num)) return null;

  return {
    deck: 'spanish',
    code: `${num}${suit}`,
    number: num as SpanishNumber,
    suit: suit as SpanishSuit,
    isFigure: num >= 10,
  };
}

/**
 * Computes the best Blackjack total for an array of French card codes.
 * Matches `BlackjackHand.java` (`total`, `soft`, `bust`, and 2-card `blackjack`).
 * Unrecognized codes are skipped safely.
 */
export function blackjackTotal(cards: readonly string[]): BlackjackTotal {
  let hard = 0;
  let anyAce = false;
  let validCount = 0;

  for (const code of cards) {
    const parsed = parseFrenchCard(code);
    if (!parsed) continue;
    validCount++;
    hard += parsed.points;
    if (parsed.isAce) anyAce = true;
  }

  const soft = anyAce && hard + 10 <= 21;
  const total = soft ? hard + 10 : hard;
  return {
    total,
    soft,
    bust: total > 21,
    blackjack: validCount === 2 && total === 21,
  };
}

/**
 * Creates a 3D playing card mesh (`CardMesh`).
 * Pass `code = null` for a face-down card (e.g. dealer hole card or opponent hand).
 * Pass `options.deck = 'spanish'` for Truco so codes `2C`–`7C` render as Copas, not Clubs.
 */
export function createCard(code: string | null, options: CreateCardOptions = {}): CardMesh {
  const palette = options.palette ?? getDefaultPalette();
  const deck = options.deck ?? inferDeck(code);
  const faceUp = options.faceUp ?? code !== null;

  const faceTexture = getFaceTexture(code, deck, palette);
  const backTexture = getBackTexture(palette);

  const faceMaterial = new THREE.MeshStandardMaterial({
    map: faceTexture,
    roughness: 0.42,
    metalness: 0.04,
  });
  const backMaterial = new THREE.MeshStandardMaterial({
    map: backTexture,
    roughness: 0.45,
    metalness: 0.06,
  });
  const edgeMaterial = new THREE.MeshStandardMaterial({
    color: palette.ivory,
    roughness: 0.72,
    metalness: 0.02,
  });

  const bodyMesh = new THREE.Mesh(getSharedCardGeometry(), [
    faceMaterial,
    backMaterial,
    edgeMaterial,
  ]);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;

  const highlightMat = new THREE.MeshBasicMaterial({
    color: palette.gold,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
  });
  const highlightMesh = new THREE.Mesh(getSharedHighlightGeometry(), highlightMat);
  highlightMesh.position.y = -CARD_THICKNESS * 0.45;
  highlightMesh.visible = false;

  return new CardMesh(
    code,
    deck,
    faceUp,
    palette,
    bodyMesh,
    faceMaterial,
    backMaterial,
    edgeMaterial,
    highlightMesh,
  );
}

/** Updates the card's front face texture (cached) without recreating its mesh. */
export function setFace(card: CardMesh, code: string | null, deck?: CardDeck): void {
  const resolvedDeck = deck ?? (code ? card.deck : card.deck);
  card.deck = resolvedDeck;
  card.cardCode = code;
  card.name = code ? `card-${resolvedDeck}-${code}` : `card-${resolvedDeck}-back`;
  card.faceMaterial.map = getFaceTexture(code, resolvedDeck, card.palette);
  card.faceMaterial.needsUpdate = true;
}

/**
 * Flips a card smoothly with a short lift above the felt.
 * If `options.code` is supplied, reveals that card face cleanly at the flip midpoint.
 */
export async function flip(card: CardMesh, options: FlipCardOptions = {}): Promise<void> {
  const targetFaceUp = options.faceUp ?? !card.faceUp;
  const startRotZ = card.rotation.z;
  const endRotZ = targetFaceUp ? 0 : Math.PI;
  const baseY = card.position.y;
  const lift = options.liftHeight ?? 0.16;
  const duration = options.duration ?? 280;
  let swapped = false;

  const applyCode = (): void => {
    if (swapped || options.code === undefined) return;
    swapped = true;
    setFace(card, options.code, options.deck ?? card.deck);
  };

  if (options.reducedMotion || options.stage?.reducedMotion) {
    applyCode();
    card.rotation.z = endRotZ;
    card.position.y = baseY;
    card.faceUp = targetFaceUp;
    options.stage?.requestRender();
    return;
  }

  await runCardTween(options, {
    from: 0,
    to: 1,
    duration,
    delay: options.delay,
    ease: easeInOutQuad,
    onUpdate: t => {
      if (t >= 0.45) applyCode();
      card.rotation.z = startRotZ + (endRotZ - startRotZ) * t;
      card.position.y = baseY + Math.sin(t * Math.PI) * lift;
    },
    onComplete: () => {
      applyCode();
      card.rotation.z = endRotZ;
      card.position.y = baseY;
      card.faceUp = targetFaceUp;
    },
  });
}

/**
 * Deals a card from `from` (e.g. blackjack shoe or Truco dealer hand) to `to`,
 * sliding flat over the felt with a subtle arc and optional mid-flight flip.
 */
export async function dealTo(
  card: CardMesh,
  from: THREE.Vector3Like,
  to: THREE.Vector3Like,
  options: DealCardOptions = {},
): Promise<void> {
  const duration = options.duration ?? 360;
  const delay = options.delay ?? 0;
  const arcHeight = options.arcHeight ?? 0.14;
  const startRotY = card.rotation.y;
  const endRotY = options.targetRotationY ?? startRotY;
  const shouldFlip = options.flip ?? false;
  const reduced = options.reducedMotion ?? options.stage?.reducedMotion ?? false;

  if (options.code !== undefined) {
    setFace(card, options.code, card.deck);
  }

  if (reduced) {
    card.position.set(to.x, to.y, to.z);
    card.baseY = to.y;
    card.rotation.y = endRotY;
    if (shouldFlip) {
      card.rotation.z = 0;
      card.faceUp = true;
    }
    options.stage?.requestRender();
    return;
  }

  if (delay > 0) {
    if (options.stage) {
      await options.stage.tweens.wait(delay);
    } else {
      await wait(delay, { reducedMotion: false, signal: options.signal });
    }
    if (options.signal?.aborted || options.stage?.isDisposed) return;
  }

  card.position.set(from.x, from.y, from.z);
  const startRotZ = shouldFlip ? Math.PI : card.rotation.z;
  const endRotZ = shouldFlip ? 0 : card.rotation.z;
  if (shouldFlip) {
    card.rotation.z = Math.PI;
    card.faceUp = false;
  }

  await runCardTween(options, {
    from: 0,
    to: 1,
    duration,
    ease: easeOutCubic,
    onUpdate: t => {
      card.position.set(
        from.x + (to.x - from.x) * t,
        from.y + (to.y - from.y) * t + Math.sin(t * Math.PI) * arcHeight,
        from.z + (to.z - from.z) * t,
      );
      card.rotation.y = startRotY + (endRotY - startRotY) * t;
      if (shouldFlip) {
        // Flip smoothly during the second half of the slide so it lands face up cleanly.
        const flipT = Math.max(0, Math.min(1, (t - 0.35) / 0.55));
        card.rotation.z = startRotZ + (endRotZ - startRotZ) * easeInOutQuad(flipT);
      }
    },
    onComplete: () => {
      card.position.set(to.x, to.y, to.z);
      card.baseY = to.y;
      card.rotation.y = endRotY;
      if (shouldFlip) {
        card.rotation.z = 0;
        card.faceUp = true;
      }
    },
  });
}

/** Smoothly slides/arcs a card from its current world position to `to`. */
export async function moveTo(
  card: CardMesh,
  to: THREE.Vector3Like,
  options: MoveCardOptions = {},
): Promise<void> {
  const from = { x: card.position.x, y: card.position.y, z: card.position.z };
  await dealTo(card, from, to, {
    ...options,
    arcHeight: options.arcHeight ?? 0.12,
    flip: false,
  });
}

/**
 * Toggles a crisp golden glow border and slight vertical lift on a playable or selected card.
 * Uses both outline shape and elevation (never color alone).
 */
export function highlight(card: CardMesh, on: boolean): void {
  if (card.highlighted === on) return;
  card.highlighted = on;
  card.highlightMesh.visible = on;
  if (on) {
    card.baseY = card.position.y;
    card.position.y = card.baseY + 0.028;
  } else {
    card.position.y = card.baseY;
  }
}

/**
 * Raycasts a pointer or mouse event against a list of `CardMesh` instances and returns
 * the closest hit card (or `null` if none was clicked).
 */
export function pickCard(
  event: Pick<PointerEvent, 'clientX' | 'clientY' | 'currentTarget'>,
  camera: THREE.Camera,
  cards: readonly CardMesh[],
  domElement?: HTMLElement,
): CardMesh | null {
  if (cards.length === 0) return null;
  const element = domElement ?? (event.currentTarget as HTMLElement | null);
  if (!element) return null;

  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  const ndc = new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1,
  );
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(ndc, camera);

  const targets = cards.map(card => card.bodyMesh);
  const hits = raycaster.intersectObjects(targets, false);
  if (hits.length === 0) return null;

  const hitMesh = hits[0].object;
  return cards.find(card => card.bodyMesh === hitMesh) ?? null;
}

/**
 * Disposes per-card materials (preserving the shared card geometry and cached face/back textures).
 */
export function disposeCard(card: CardMesh): void {
  card.faceMaterial.dispose();
  card.backMaterial.dispose();
  card.edgeMaterial.dispose();
  if (card.highlightMesh.material instanceof THREE.Material) {
    card.highlightMesh.material.dispose();
  }
}

/** Frees all cached card textures and shared geometries (e.g. on full feature teardown). */
export function clearCardTextureCache(): void {
  for (const texture of textureCache.values()) {
    texture.dispose();
  }
  textureCache.clear();
  sharedCardGeometry?.dispose();
  sharedCardGeometry = null;
  sharedHighlightGeometry?.dispose();
  sharedHighlightGeometry = null;
}

function runCardTween(
  options: CardAnimationOptions,
  tweenParams: {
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
      ...tweenParams,
      reducedMotion: options.reducedMotion,
      signal: options.signal,
    });
  }
  return tween({
    ...tweenParams,
    reducedMotion: options.reducedMotion,
    signal: options.signal,
  });
}

function inferDeck(code: string | null): CardDeck {
  if (!code) return 'french';
  const trimmed = code.trim().toUpperCase();
  const last = trimmed[trimmed.length - 1];
  if (last === 'E' || last === 'B' || last === 'O') return 'spanish';
  if (trimmed.length === 3 && last === 'C') return 'spanish';
  if (trimmed.startsWith('1') && last === 'C') return 'spanish';
  return 'french';
}

function getDefaultPalette(): CasinoPalette {
  fallbackPalette ??= readCasinoPalette(createStageTheme());
  return fallbackPalette;
}

/**
 * Builds a single shared rounded-corner card BufferGeometry lying flat in XZ (`+Y` face, `-Y` back)
 * with 3 material groups: `0 = top face`, `1 = bottom back`, `2 = thin paper rim`.
 */
function getSharedCardGeometry(): THREE.BufferGeometry {
  if (sharedCardGeometry) return sharedCardGeometry;

  const halfW = CARD_WIDTH / 2;
  const halfH = CARD_HEIGHT / 2;
  const halfT = CARD_THICKNESS / 2;
  const perimeter = sampleRoundedRectPerimeter(halfW, halfH, CARD_CORNER_RADIUS, 4);
  const n = perimeter.length;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Group 0: Top face (+Y), center vertex + ring.
  const topCenterIdx = 0;
  positions.push(0, halfT, 0);
  normals.push(0, 1, 0);
  uvs.push(0.5, 0.5);

  for (const [x, z] of perimeter) {
    positions.push(x, halfT, z);
    normals.push(0, 1, 0);
    uvs.push(x / CARD_WIDTH + 0.5, 0.5 - z / CARD_HEIGHT);
  }
  const topStart = indices.length;
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    // Counter-clockwise when viewed from +Y: (center, next, current) in XZ where +Z is down.
    indices.push(topCenterIdx, topCenterIdx + 1 + next, topCenterIdx + 1 + i);
  }
  const topCount = indices.length - topStart;

  // Group 1: Bottom back (-Y), center vertex + ring (horizontally mirrored UV so upright when flipped).
  const botCenterIdx = positions.length / 3;
  positions.push(0, -halfT, 0);
  normals.push(0, -1, 0);
  uvs.push(0.5, 0.5);

  for (const [x, z] of perimeter) {
    positions.push(x, -halfT, z);
    normals.push(0, -1, 0);
    uvs.push(0.5 - x / CARD_WIDTH, 0.5 - z / CARD_HEIGHT);
  }
  const botStart = indices.length;
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    indices.push(botCenterIdx, botCenterIdx + 1 + i, botCenterIdx + 1 + next);
  }
  const botCount = indices.length - botStart;

  // Group 2: Side rim quad strip around the perimeter.
  const sideBaseIdx = positions.length / 3;
  for (let i = 0; i < n; i++) {
    const [x, z] = perimeter[i];
    const len = Math.hypot(x, z) || 1;
    const nx = x / len;
    const nz = z / len;
    positions.push(x, halfT, z, x, -halfT, z);
    normals.push(nx, 0, nz, nx, 0, nz);
    uvs.push(i / n, 1, i / n, 0);
  }
  const sideStart = indices.length;
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    const a = sideBaseIdx + i * 2;
    const b = sideBaseIdx + i * 2 + 1;
    const c = sideBaseIdx + next * 2;
    const d = sideBaseIdx + next * 2 + 1;
    indices.push(a, c, b, b, c, d);
  }
  const sideCount = indices.length - sideStart;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.addGroup(topStart, topCount, 0);
  geo.addGroup(botStart, botCount, 1);
  geo.addGroup(sideStart, sideCount, 2);

  sharedCardGeometry = geo;
  return geo;
}

/** Shared flat glowing border ring slightly wider than the card silhouette. */
function getSharedHighlightGeometry(): THREE.BufferGeometry {
  if (sharedHighlightGeometry) return sharedHighlightGeometry;
  const pad = 0.036;
  const outer = buildRoundedRectShape(
    CARD_WIDTH / 2 + pad,
    CARD_HEIGHT / 2 + pad,
    CARD_CORNER_RADIUS + pad * 0.6,
  );
  const inner = buildRoundedRectShape(
    CARD_WIDTH / 2 - 0.004,
    CARD_HEIGHT / 2 - 0.004,
    CARD_CORNER_RADIUS,
  );
  outer.holes.push(inner);
  const geo = new THREE.ShapeGeometry(outer, 16);
  geo.rotateX(-Math.PI / 2);
  sharedHighlightGeometry = geo;
  return geo;
}

function buildRoundedRectShape(hw: number, hh: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function sampleRoundedRectPerimeter(
  halfW: number,
  halfH: number,
  radius: number,
  cornerSegments: number,
): [number, number][] {
  const pts: [number, number][] = [];
  const corners: [number, number, number, number][] = [
    [halfW - radius, -halfH + radius, -Math.PI / 2, 0],
    [halfW - radius, halfH - radius, 0, Math.PI / 2],
    [-halfW + radius, halfH - radius, Math.PI / 2, Math.PI],
    [-halfW + radius, -halfH + radius, Math.PI, Math.PI * 1.5],
  ];
  for (const [cx, cz, startA, endA] of corners) {
    for (let s = 0; s <= cornerSegments; s++) {
      const a = startA + ((endA - startA) * s) / cornerSegments;
      pts.push([cx + Math.cos(a) * radius, cz + Math.sin(a) * radius]);
    }
  }
  return pts;
}

function getFaceTexture(
  code: string | null,
  deck: CardDeck,
  palette: CasinoPalette,
): THREE.CanvasTexture {
  const key = `face:${palette.signature}:${deck}:${code ?? 'blank'}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    paintCardStockBase(ctx, palette);
    if (code) {
      if (deck === 'spanish') {
        const parsed = parseSpanishCard(code);
        if (parsed) paintSpanishCardFace(ctx, parsed, palette);
      } else {
        const parsed = parseFrenchCard(code);
        if (parsed) paintFrenchCardFace(ctx, parsed, palette);
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  textureCache.set(key, texture);
  return texture;
}

function getBackTexture(palette: CasinoPalette): THREE.CanvasTexture {
  const key = `back:${palette.signature}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    paintCardBack(ctx, palette);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  textureCache.set(key, texture);
  return texture;
}

function paintCardStockBase(ctx: CanvasRenderingContext2D, palette: CasinoPalette): void {
  const ivory = `#${palette.ivory.getHexString()}`;
  const border = `#${palette.ivory.clone().lerp(palette.ink, 0.14).getHexString()}`;

  ctx.fillStyle = ivory;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  // Subtle thin outer border framing the card stock.
  ctx.strokeStyle = border;
  ctx.lineWidth = 3;
  drawRoundedRectPath(ctx, 5, 5, TEX_W - 10, TEX_H - 10, 16);
  ctx.stroke();
}

/** Paints a European casino card back: crisp white border, double gold frame, lattice & rosette. */
function paintCardBack(ctx: CanvasRenderingContext2D, palette: CasinoPalette): void {
  const ivory = `#${palette.ivory.getHexString()}`;
  const backField = `#${palette.danger.clone().lerp(palette.bg, 0.42).getHexString()}`;
  const backDeep = `#${palette.danger.clone().lerp(palette.bg, 0.65).getHexString()}`;
  const gold = `#${palette.gold.getHexString()}`;

  ctx.fillStyle = ivory;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  const m = 15;
  ctx.fillStyle = backField;
  drawRoundedRectPath(ctx, m, m, TEX_W - m * 2, TEX_H - m * 2, 11);
  ctx.fill();

  // Subtle diagonal diamond lattice clipped to the inner panel.
  ctx.save();
  drawRoundedRectPath(ctx, m + 6, m + 6, TEX_W - (m + 6) * 2, TEX_H - (m + 6) * 2, 7);
  ctx.clip();

  ctx.strokeStyle = backDeep;
  ctx.lineWidth = 2;
  const step = 16;
  for (let i = -TEX_H; i < TEX_W + TEX_H; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + TEX_H, TEX_H);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i, TEX_H);
    ctx.lineTo(i + TEX_H, 0);
    ctx.stroke();
  }
  ctx.restore();

  // Double gold casino frame.
  ctx.strokeStyle = gold;
  ctx.lineWidth = 3;
  drawRoundedRectPath(ctx, m + 5, m + 5, TEX_W - (m + 5) * 2, TEX_H - (m + 5) * 2, 8);
  ctx.stroke();

  ctx.lineWidth = 1.4;
  drawRoundedRectPath(ctx, m + 11, m + 11, TEX_W - (m + 11) * 2, TEX_H - (m + 11) * 2, 5);
  ctx.stroke();

  // Center casino medallion rosette.
  const cx = TEX_W / 2;
  const cy = TEX_H / 2;
  ctx.fillStyle = backDeep;
  ctx.beginPath();
  ctx.arc(cx, cy, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = gold;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const outerR = i % 2 === 0 ? 28 : 16;
    const px = cx + Math.cos(a) * outerR;
    const py = cy + Math.sin(a) * outerR;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = gold;
  ctx.fill();

  ctx.fillStyle = backDeep;
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fill();
}

/** Paints a classic European poker-proportion French card with corner indices & authentic pips. */
function paintFrenchCardFace(
  ctx: CanvasRenderingContext2D,
  card: ParsedFrenchCard,
  palette: CasinoPalette,
): void {
  const colorHex = `#${(card.color === 'red' ? palette.danger : palette.ink).getHexString()}`;
  const goldHex = `#${palette.gold.getHexString()}`;

  // Corner indices: top-left & rotated 180° bottom-right.
  paintFrenchCornerIndex(ctx, card, colorHex, palette.fontDisplay);
  ctx.save();
  ctx.translate(TEX_W, TEX_H);
  ctx.rotate(Math.PI);
  paintFrenchCornerIndex(ctx, card, colorHex, palette.fontDisplay);
  ctx.restore();

  if (card.rank === 'J' || card.rank === 'Q' || card.rank === 'K') {
    paintFrenchCourtBox(ctx, card, colorHex, goldHex, palette.fontDisplay);
    return;
  }

  if (card.rank === 'A') {
    if (card.suit === 'S') {
      // Ornate gold inner halo for the Ace of Spades.
      ctx.save();
      ctx.strokeStyle = goldHex;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(TEX_W / 2, TEX_H / 2, 56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    drawFrenchSuit(ctx, card.suit, TEX_W / 2, TEX_H / 2, 46, colorHex);
    return;
  }

  // Authentic pip layout for numbers 2..10 (bottom half inverted 180°).
  const pips = FRENCH_PIP_LAYOUT[card.rank] ?? [];
  const pipSize = card.rank === 'T' || card.rank === '9' ? 19 : 22;
  for (const [nx, ny, inverted] of pips) {
    const px = 54 + nx * (TEX_W - 108);
    const py = 62 + ny * (TEX_H - 124);
    ctx.save();
    ctx.translate(px, py);
    if (inverted) ctx.rotate(Math.PI);
    drawFrenchSuit(ctx, card.suit, 0, 0, pipSize, colorHex);
    ctx.restore();
  }
}

function paintFrenchCornerIndex(
  ctx: CanvasRenderingContext2D,
  card: ParsedFrenchCard,
  colorHex: string,
  fontDisplay: string,
): void {
  ctx.save();
  ctx.fillStyle = colorHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const fontSize = card.displayRank === '10' ? 28 : 32;
  ctx.font = `700 ${fontSize}px ${fontDisplay}`;
  ctx.fillText(card.displayRank, 28, 18);
  drawFrenchSuit(ctx, card.suit, 28, 62, 11, colorHex);
  ctx.restore();
}

function paintFrenchCourtBox(
  ctx: CanvasRenderingContext2D,
  card: ParsedFrenchCard,
  colorHex: string,
  goldHex: string,
  fontDisplay: string,
): void {
  const bx = 52;
  const by = 48;
  const bw = TEX_W - 104;
  const bh = TEX_H - 96;

  ctx.save();
  // Tinted framed inner court panel.
  ctx.fillStyle = goldHex;
  ctx.globalAlpha = 0.12;
  ctx.fillRect(bx, by, bw, bh);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = goldHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(bx, by, bw, bh);
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(bx + 5, by + 5, bw - 10, bh - 10);

  // Crown emblem at top and mirrored at bottom.
  paintCrownMotif(ctx, TEX_W / 2, by + 36, card.rank, goldHex, colorHex);
  ctx.save();
  ctx.translate(TEX_W, TEX_H);
  ctx.rotate(Math.PI);
  paintCrownMotif(ctx, TEX_W / 2, by + 36, card.rank, goldHex, colorHex);
  ctx.restore();

  // Center court monogram + suit pips.
  ctx.fillStyle = colorHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 66px ${fontDisplay}`;
  ctx.fillText(card.rank, TEX_W / 2, TEX_H / 2);

  drawFrenchSuit(ctx, card.suit, bx + 26, by + 28, 13, colorHex);
  drawFrenchSuit(ctx, card.suit, bx + bw - 26, by + bh - 28, 13, colorHex);
  ctx.restore();
}

function paintCrownMotif(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rank: FrenchRank,
  goldHex: string,
  accentHex: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = goldHex;
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-24, 10);
  ctx.lineTo(-28, -8);
  ctx.lineTo(-10, 0);
  ctx.lineTo(0, rank === 'K' ? -15 : -11);
  ctx.lineTo(10, 0);
  ctx.lineTo(28, -8);
  ctx.lineTo(24, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Draws a crisp French suit glyph centered at `(cx, cy)` with radius `size`. */
function drawFrenchSuit(
  ctx: CanvasRenderingContext2D,
  suit: FrenchSuit,
  cx: number,
  cy: number,
  size: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;

  if (suit === 'D') {
    ctx.beginPath();
    ctx.moveTo(0, -size * 1.08);
    ctx.quadraticCurveTo(size * 0.45, -size * 0.35, size * 0.85, 0);
    ctx.quadraticCurveTo(size * 0.45, size * 0.35, 0, size * 1.08);
    ctx.quadraticCurveTo(-size * 0.45, size * 0.35, -size * 0.85, 0);
    ctx.quadraticCurveTo(-size * 0.45, -size * 0.35, 0, -size * 1.08);
    ctx.closePath();
    ctx.fill();
  } else if (suit === 'H') {
    ctx.beginPath();
    ctx.moveTo(0, size * 0.95);
    ctx.bezierCurveTo(
      -size * 1.15,
      size * 0.25,
      -size * 1.05,
      -size * 0.85,
      -size * 0.45,
      -size * 0.85,
    );
    ctx.bezierCurveTo(-size * 0.12, -size * 0.85, 0, -size * 0.48, 0, -size * 0.38);
    ctx.bezierCurveTo(0, -size * 0.48, size * 0.12, -size * 0.85, size * 0.45, -size * 0.85);
    ctx.bezierCurveTo(size * 1.05, -size * 0.85, size * 1.15, size * 0.25, 0, size * 0.95);
    ctx.closePath();
    ctx.fill();
  } else if (suit === 'S') {
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.bezierCurveTo(size * 1.1, -size * 0.15, size * 0.95, size * 0.65, size * 0.3, size * 0.52);
    ctx.bezierCurveTo(size * 0.12, size * 0.48, size * 0.06, size * 0.35, size * 0.08, size * 0.45);
    ctx.lineTo(size * 0.28, size * 0.96);
    ctx.lineTo(-size * 0.28, size * 0.96);
    ctx.lineTo(-size * 0.08, size * 0.45);
    ctx.bezierCurveTo(
      -size * 0.06,
      size * 0.35,
      -size * 0.12,
      size * 0.48,
      -size * 0.3,
      size * 0.52,
    );
    ctx.bezierCurveTo(-size * 0.95, size * 0.65, -size * 1.1, -size * 0.15, 0, -size);
    ctx.closePath();
    ctx.fill();
  } else {
    // Club: three circular lobes + flared stem.
    const r = size * 0.42;
    ctx.beginPath();
    ctx.arc(0, -size * 0.42, r, 0, Math.PI * 2);
    ctx.arc(-size * 0.46, size * 0.12, r, 0, Math.PI * 2);
    ctx.arc(size * 0.46, size * 0.12, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-size * 0.1, size * 0.15);
    ctx.lineTo(size * 0.1, size * 0.15);
    ctx.lineTo(size * 0.26, size * 0.95);
    ctx.lineTo(-size * 0.26, size * 0.95);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Paints a 40-card Spanish deck face (`1–7`, `10–12`) with authentic "pinta" cuts
 * in the top & bottom borders:
 * - Oros (`O`): 0 cuts (solid line)
 * - Copas (`C`): 1 cut
 * - Espadas (`E`): 2 cuts
 * - Bastos (`B`): 3 cuts
 */
function paintSpanishCardFace(
  ctx: CanvasRenderingContext2D,
  card: ParsedSpanishCard,
  palette: CasinoPalette,
): void {
  const frameColor = spanishSuitColor(card.suit, palette);
  const ink = `#${palette.ink.getHexString()}`;
  const gold = `#${palette.gold.getHexString()}`;

  // Authentic Spanish "pinta" rectangular frame.
  const fx = 18;
  const fy = 18;
  const fw = TEX_W - 36;
  const fh = TEX_H - 36;
  const cuts = SPANISH_PINTA_CUTS[card.suit];

  ctx.save();
  ctx.strokeStyle = frameColor;
  ctx.lineWidth = 4;

  // Vertical left and right sides are always continuous.
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  ctx.lineTo(fx, fy + fh);
  ctx.moveTo(fx + fw, fy);
  ctx.lineTo(fx + fw, fy + fh);
  ctx.stroke();

  // Horizontal top & bottom borders carry the pinta cuts.
  drawPintaBorderLine(ctx, fx, fx + fw, fy, cuts);
  drawPintaBorderLine(ctx, fx, fx + fw, fy + fh, cuts);

  // Corner numbers (top-left & bottom-right).
  ctx.fillStyle = ink;
  ctx.font = `700 30px ${palette.fontDisplay}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(String(card.number), fx + 10, fy + 10);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillText(String(card.number), fx + fw - 10, fy + fh - 10);

  if (card.isFigure) {
    paintSpanishFigure(ctx, card, frameColor, gold, ink, palette);
  } else if (card.number === 1) {
    // Dramatic single emblem for the Aces (Ancho de Espadas / Bastos / Oro / Copa).
    drawSpanishSuitGlyph(ctx, card.suit, TEX_W / 2, TEX_H / 2, 58, palette);
  } else {
    const positions = SPANISH_PIP_LAYOUT[card.number] ?? [];
    const size = card.number >= 6 ? 25 : 29;
    for (const [nx, ny] of positions) {
      const px = 64 + nx * (TEX_W - 128);
      const py = 74 + ny * (TEX_H - 148);
      drawSpanishSuitGlyph(ctx, card.suit, px, py, size, palette);
    }
  }

  ctx.restore();
}

function drawPintaBorderLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  y: number,
  cuts: number,
): void {
  if (cuts === 0) {
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
    return;
  }

  const gap = 16;
  const totalLen = x2 - x1;
  const segLen = (totalLen - cuts * gap) / (cuts + 1);
  let cursor = x1;
  for (let i = 0; i <= cuts; i++) {
    ctx.beginPath();
    ctx.moveTo(cursor, y);
    ctx.lineTo(cursor + segLen, y);
    ctx.stroke();
    cursor += segLen + gap;
  }
}

function paintSpanishFigure(
  ctx: CanvasRenderingContext2D,
  card: ParsedSpanishCard,
  suitHex: string,
  goldHex: string,
  inkHex: string,
  palette: CasinoPalette,
): void {
  const bx = 46;
  const by = 54;
  const bw = TEX_W - 92;
  const bh = TEX_H - 108;

  ctx.save();
  ctx.fillStyle = suitHex;
  ctx.globalAlpha = 0.1;
  ctx.fillRect(bx, by, bw, bh);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = goldHex;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(bx, by, bw, bh);

  // Heraldic crest: crown for 12 (Rey), chevron/shield for 11 (Caballo), plume/diamond for 10 (Sota).
  if (card.number === 12) {
    paintCrownMotif(ctx, TEX_W / 2, by + 34, 'K', goldHex, inkHex);
  } else if (card.number === 11) {
    ctx.strokeStyle = suitHex;
    ctx.fillStyle = goldHex;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(TEX_W / 2, by + 18);
    ctx.lineTo(TEX_W / 2 + 24, by + 34);
    ctx.lineTo(TEX_W / 2, by + 50);
    ctx.lineTo(TEX_W / 2 - 24, by + 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = suitHex;
    ctx.beginPath();
    ctx.arc(TEX_W / 2, by + 34, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Prominent suit emblem at center.
  drawSpanishSuitGlyph(ctx, card.suit, TEX_W / 2, TEX_H / 2 + 10, 44, palette);

  // Bold number banner at bottom of the court box.
  ctx.fillStyle = inkHex;
  ctx.font = `700 32px ${palette.fontDisplay}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(card.number), TEX_W / 2, by + bh - 26);
  ctx.restore();
}

/** Draws a recognizable Spanish suit glyph (Oro, Copa, Espada, Basto) using canvas paths. */
function drawSpanishSuitGlyph(
  ctx: CanvasRenderingContext2D,
  suit: SpanishSuit,
  cx: number,
  cy: number,
  size: number,
  palette: CasinoPalette,
): void {
  const gold = `#${palette.gold.getHexString()}`;
  const yellow = `#${palette.yellow.getHexString()}`;
  const red = `#${palette.danger.getHexString()}`;
  const blue = `#${palette.primary.getHexString()}`;
  const green = `#${palette.success.getHexString()}`;
  const wood = `#${palette.rail.getHexString()}`;
  const ink = `#${palette.ink.getHexString()}`;

  ctx.save();
  ctx.translate(cx, cy);

  if (suit === 'O') {
    // Oro: ornate golden coin with concentric ring and 8-point sunburst.
    ctx.fillStyle = yellow;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.78, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = gold;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.56, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = gold;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = i % 2 === 0 ? size * 0.44 : size * 0.2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  } else if (suit === 'C') {
    // Copa: crimson & gold ceremonial chalice.
    ctx.fillStyle = red;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    // Bowl.
    ctx.beginPath();
    ctx.moveTo(-size * 0.58, -size * 0.78);
    ctx.lineTo(size * 0.58, -size * 0.78);
    ctx.quadraticCurveTo(size * 0.56, 0, 0, size * 0.16);
    ctx.quadraticCurveTo(-size * 0.56, 0, -size * 0.58, -size * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gold rim highlight.
    ctx.fillStyle = gold;
    ctx.fillRect(-size * 0.62, -size * 0.84, size * 1.24, size * 0.16);
    ctx.strokeRect(-size * 0.62, -size * 0.84, size * 1.24, size * 0.16);

    // Stem + knob + flared foot.
    ctx.fillStyle = gold;
    ctx.fillRect(-size * 0.12, size * 0.14, size * 0.24, size * 0.48);
    ctx.beginPath();
    ctx.arc(0, size * 0.34, size * 0.19, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-size * 0.48, size * 0.82);
    ctx.quadraticCurveTo(0, size * 0.52, size * 0.48, size * 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (suit === 'E') {
    // Espada: double-edged steel blade + golden crossguard & pommel.
    ctx.fillStyle = blue;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -size * 1.05);
    ctx.lineTo(size * 0.22, -size * 0.65);
    ctx.lineTo(size * 0.18, size * 0.35);
    ctx.lineTo(-size * 0.18, size * 0.35);
    ctx.lineTo(-size * 0.22, -size * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Center blade fuller line.
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.88);
    ctx.lineTo(0, size * 0.28);
    ctx.stroke();

    // Crossguard + grip + pommel.
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.roundRect(-size * 0.58, size * 0.3, size * 1.16, size * 0.18, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = red;
    ctx.fillRect(-size * 0.11, size * 0.48, size * 0.22, size * 0.34);
    ctx.strokeRect(-size * 0.11, size * 0.48, size * 0.22, size * 0.34);

    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.arc(0, size * 0.9, size * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Basto: tapered knotted wooden cudgel with green leaf buds.
    ctx.fillStyle = green;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-size * 0.28, -size * 0.92);
    ctx.quadraticCurveTo(0, -size * 1.06, size * 0.28, -size * 0.92);
    ctx.lineTo(size * 0.18, size * 0.86);
    ctx.quadraticCurveTo(0, size * 0.96, -size * 0.18, size * 0.86);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Wood-brown diagonal bands & knot buds.
    ctx.fillStyle = wood;
    ctx.fillRect(-size * 0.22, -size * 0.3, size * 0.44, size * 0.16);
    ctx.fillRect(-size * 0.19, size * 0.22, size * 0.38, size * 0.16);

    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.ellipse(-size * 0.32, -size * 0.45, size * 0.12, size * 0.08, -0.4, 0, Math.PI * 2);
    ctx.ellipse(size * 0.3, 0.02 * size, size * 0.12, size * 0.08, 0.4, 0, Math.PI * 2);
    ctx.ellipse(-size * 0.26, size * 0.45, size * 0.11, size * 0.07, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function spanishSuitColor(suit: SpanishSuit, palette: CasinoPalette): string {
  switch (suit) {
    case 'O':
      return `#${palette.gold.getHexString()}`;
    case 'C':
      return `#${palette.danger.getHexString()}`;
    case 'E':
      return `#${palette.primary.getHexString()}`;
    case 'B':
      return `#${palette.success.getHexString()}`;
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Authentic Spanish deck border cuts ("pinta") per suit. */
const SPANISH_PINTA_CUTS: Record<SpanishSuit, number> = {
  O: 0,
  C: 1,
  E: 2,
  B: 3,
};

/** Classic French pip coordinates `[nx, ny, inverted]` normalized in `[0..1]`. */
const FRENCH_PIP_LAYOUT: Record<string, readonly (readonly [number, number, boolean])[]> = {
  '2': [
    [0.5, 0.08, false],
    [0.5, 0.92, true],
  ],
  '3': [
    [0.5, 0.08, false],
    [0.5, 0.5, false],
    [0.5, 0.92, true],
  ],
  '4': [
    [0.18, 0.08, false],
    [0.82, 0.08, false],
    [0.18, 0.92, true],
    [0.82, 0.92, true],
  ],
  '5': [
    [0.18, 0.08, false],
    [0.82, 0.08, false],
    [0.5, 0.5, false],
    [0.18, 0.92, true],
    [0.82, 0.92, true],
  ],
  '6': [
    [0.18, 0.08, false],
    [0.82, 0.08, false],
    [0.18, 0.5, false],
    [0.82, 0.5, false],
    [0.18, 0.92, true],
    [0.82, 0.92, true],
  ],
  '7': [
    [0.18, 0.08, false],
    [0.82, 0.08, false],
    [0.5, 0.29, false],
    [0.18, 0.5, false],
    [0.82, 0.5, false],
    [0.18, 0.92, true],
    [0.82, 0.92, true],
  ],
  '8': [
    [0.18, 0.08, false],
    [0.82, 0.08, false],
    [0.5, 0.29, false],
    [0.18, 0.5, false],
    [0.82, 0.5, false],
    [0.5, 0.71, true],
    [0.18, 0.92, true],
    [0.82, 0.92, true],
  ],
  '9': [
    [0.18, 0.06, false],
    [0.82, 0.06, false],
    [0.18, 0.35, false],
    [0.82, 0.35, false],
    [0.5, 0.5, false],
    [0.18, 0.65, true],
    [0.82, 0.65, true],
    [0.18, 0.94, true],
    [0.82, 0.94, true],
  ],
  T: [
    [0.18, 0.06, false],
    [0.82, 0.06, false],
    [0.5, 0.21, false],
    [0.18, 0.35, false],
    [0.82, 0.35, false],
    [0.18, 0.65, true],
    [0.82, 0.65, true],
    [0.5, 0.79, true],
    [0.18, 0.94, true],
    [0.82, 0.94, true],
  ],
};

/** Balanced Spanish pip positions for numbers 2..7 normalized in `[0..1]`. */
const SPANISH_PIP_LAYOUT: Record<number, readonly (readonly [number, number])[]> = {
  2: [
    [0.5, 0.2],
    [0.5, 0.8],
  ],
  3: [
    [0.5, 0.14],
    [0.5, 0.5],
    [0.5, 0.86],
  ],
  4: [
    [0.2, 0.18],
    [0.8, 0.18],
    [0.2, 0.82],
    [0.8, 0.82],
  ],
  5: [
    [0.2, 0.16],
    [0.8, 0.16],
    [0.5, 0.5],
    [0.2, 0.84],
    [0.8, 0.84],
  ],
  6: [
    [0.2, 0.14],
    [0.8, 0.14],
    [0.2, 0.5],
    [0.8, 0.5],
    [0.2, 0.86],
    [0.8, 0.86],
  ],
  7: [
    [0.2, 0.13],
    [0.8, 0.13],
    [0.5, 0.34],
    [0.2, 0.52],
    [0.8, 0.52],
    [0.2, 0.87],
    [0.8, 0.87],
  ],
};
