import * as THREE from 'three';

import { releaseRenderer } from '../../../../core/three/release-renderer';
import { layoutSemicircleTable } from './seat-layout';
import { TweenGroup } from './tween';
import type { TweenOptions } from './tween';

/**
 * Reads CSS design tokens (`--tpi-*`, `--accent-*`, `--category-*`, `--font-*`)
 * via `getComputedStyle`, mirroring `StageTheme` in `accounting/ui/item-viewer-3d/item-stage.ts`.
 */
export interface StageTheme {
  /** Resolves a CSS custom property into a `THREE.Color`. */
  color(token: string, fallbackHsl?: readonly [number, number, number]): THREE.Color;
  /** Resolves a CSS custom property into a CSS color string usable on 2D canvases. */
  cssColor(token: string, fallbackHsl?: readonly [number, number, number]): string;
  /** Resolves a font-family token (e.g. `--font-display`). */
  font(token: string): string;
}

/** Resolved European-casino palette built strictly from `@2026-p4-fe/ui` CSS tokens. */
export interface CasinoPalette {
  /** Baize table felt (rich casino green, derived from `--tpi-success` + dark backdrop). */
  readonly felt: THREE.Color;
  /** Deeper felt shade for subtle vignette / fabric weave. */
  readonly feltDark: THREE.Color;
  /** Varnished mahogany / walnut wood rail. */
  readonly rail: THREE.Color;
  /** Dark padded leather armrest bumper inside the wood rail. */
  readonly railLeather: THREE.Color;
  /** Warm casino gold for printed felt markings, trim, and card backs. */
  readonly gold: THREE.Color;
  /** Polished brass metallic tint for frets, deflectors, and rail studs. */
  readonly brass: THREE.Color;
  /** Casino crimson red (hearts, diamonds, 5-chips, red roulette pockets). */
  readonly danger: THREE.Color;
  /** Casino emerald green (25-chips, zero pocket, bastos accents). */
  readonly success: THREE.Color;
  /** Royal accent blue (1-chip spots, card back pattern, espadas). */
  readonly primary: THREE.Color;
  /** Royal purple (500-chips). */
  readonly secondary: THREE.Color;
  /** Bright casino orange (1000-chip body). */
  readonly orange: THREE.Color;
  /** Warm casino yellow (1000-chip accent / oro coin). */
  readonly yellow: THREE.Color;
  /** Warm ivory playing-card stock & white 1-chip body. */
  readonly ivory: THREE.Color;
  /** Deep charcoal ink (spades, clubs, 100-chips, black pockets). */
  readonly ink: THREE.Color;
  /** Foreground text token (`--tpi-text`). */
  readonly text: THREE.Color;
  /** Dark room backdrop behind the table (`--code-terminal-bg`). */
  readonly bg: THREE.Color;
  /** Display font family from `--font-display`. */
  readonly fontDisplay: string;
  /** Body font family from `--font-body`. */
  readonly fontBody: string;
  /** Monospace font family from `--font-mono`. */
  readonly fontMono: string;
  /** Stable string fingerprint used by texture caches to react to theme changes. */
  readonly signature: string;
}

/** Table geometry silhouette supported by {@link createFeltTable}. */
export type FeltTableShape = 'round' | 'oval' | 'semicircle';

/** Printed European blackjack felt markings (all copy supplied via i18n by the caller). */
export interface BlackjackFeltMarkings {
  readonly kind: 'blackjack';
  /** e.g. `"BLACKJACK PAGA 3 A 2"` or `"BLACKJACK PAGA 6 A 5"`. */
  readonly payoutLine: string;
  /** e.g. `"La banca pide hasta 16 y se planta con 17"`. */
  readonly dealerRuleLine: string;
  /** e.g. `"SEGURO PAGA 2 A 1"`. */
  readonly insuranceLine?: string;
  /** Number of gold betting circles printed along the player arc (1–5, default 5). */
  readonly seatCount?: number;
}

/** Classic European single-zero roulette layout markings printed onto the felt. */
export interface RouletteFeltMarkings {
  readonly kind: 'roulette';
  /** Optional translated labels for outside bets. */
  readonly labels?: {
    readonly firstTwelve?: string;
    readonly secondTwelve?: string;
    readonly thirdTwelve?: string;
    readonly low?: string;
    readonly high?: string;
    readonly even?: string;
    readonly odd?: string;
    readonly red?: string;
    readonly black?: string;
    readonly twoToOne?: string;
  };
}

/** Subtle decorative baize markings for a round Truco table. */
export interface TrucoFeltMarkings {
  readonly kind: 'truco';
  /** Optional seat count to paint subtle seat markers along the rail edge. */
  readonly seatCount?: number;
}

/** Discriminated union of built-in table felt markings. */
export type FeltTableMarkings = BlackjackFeltMarkings | RouletteFeltMarkings | TrucoFeltMarkings;

/** Options for {@link createFeltTable}. */
export interface FeltTableOptions {
  readonly shape: FeltTableShape;
  /** Primary felt radius in world units (default `3.2`). */
  readonly radius?: number;
  /** Depth radius along Z for `'oval'` tables (default `radius * 0.68`). */
  readonly radiusZ?: number;
  /** Outer wooden rail width (default `0.36`). */
  readonly railWidth?: number;
  /** Table body thickness below `y = 0` (default `0.3`). */
  readonly thickness?: number;
  /** Optional built-in European casino felt markings. */
  readonly markings?: FeltTableMarkings;
  /** Optional hook to draw extra markings onto the felt canvas texture. */
  readonly drawMarkings?: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    palette: CasinoPalette,
  ) => void;
}

/** Per-frame callback registered via {@link CasinoStage.addTickListener}. */
export type StageTickListener = (dtSeconds: number, elapsedSeconds: number) => boolean | void;

/**
 * Bounding-box camera framing descriptor used by {@link CasinoStage.setCameraFit}.
 * Computes the exact camera distance on every resize so the table fills ~85–92% of the canvas
 * across desktop, ultrawide, and mobile viewports without clipping.
 */
export interface CameraFitBounds {
  readonly center: THREE.Vector3Like;
  readonly halfWidth: number;
  readonly halfDepth: number;
  readonly height?: number;
  /** Direction vector from `center` toward the camera (normalized automatically). */
  readonly direction: THREE.Vector3Like;
  /** Target fraction of the limiting viewport axis to fill (`0.5..0.98`, default `0.9`). */
  readonly fill?: number;
}

/**
 * Computes the camera position and look-at target that fits `bounds` inside a perspective
 * camera frustum of vertical `fovDeg` and `aspect = width / height`.
 */
export function computeFittedCameraPose(
  bounds: CameraFitBounds,
  fovDeg: number,
  aspect: number,
): { readonly position: THREE.Vector3; readonly target: THREE.Vector3 } {
  const dir = new THREE.Vector3(bounds.direction.x, bounds.direction.y, bounds.direction.z);
  if (dir.lengthSq() < 1e-6) {
    dir.set(0, 0.65, 0.76);
  }
  dir.normalize();

  const worldUp = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(worldUp, dir);
  if (right.lengthSq() < 1e-6) {
    right.set(1, 0, 0);
  } else {
    right.normalize();
  }
  const camUp = new THREE.Vector3().crossVectors(dir, right).normalize();

  const safeAspect = Math.max(0.45, aspect || 16 / 9);
  const fill = Math.max(0.5, Math.min(0.98, bounds.fill ?? 0.9));
  const tanV = Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2);
  const tanH = tanV * safeAspect;

  const h = Math.max(0, bounds.height ?? 0.4);
  const corner = new THREE.Vector3();
  let requiredDistance = 1.5;

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (const cy of [-0.08, h]) {
        corner.set(sx * bounds.halfWidth, cy, sz * bounds.halfDepth);
        const px = Math.abs(corner.dot(right));
        const py = Math.abs(corner.dot(camUp));
        const pz = corner.dot(dir);
        const distForX = pz + px / (tanH * fill);
        const distForY = pz + py / (tanV * fill);
        requiredDistance = Math.max(requiredDistance, distForX, distForY);
      }
    }
  }

  const target = new THREE.Vector3(bounds.center.x, bounds.center.y, bounds.center.z);
  const position = target.clone().addScaledVector(dir, requiredDistance);
  return { position, target };
}

/** Options for constructing a {@link CasinoStage}. */
export interface CasinoStageOptions {
  /** Element whose computed styles supply CSS tokens and whose box drives resizing. */
  readonly host?: HTMLElement;
  /** Initial perspective camera position (default slightly elevated player perspective). */
  readonly cameraPosition?: THREE.Vector3Like;
  /** Initial camera look-at point (default center of table). */
  readonly cameraTarget?: THREE.Vector3Like;
  /** Vertical field of view in degrees (default `38`). */
  readonly fov?: number;
  /** Override `prefers-reduced-motion` detection (mainly for tests). */
  readonly reducedMotion?: boolean;
  /**
   * Enables subtle idle motion (gentle camera breathing + overhead lamp glint on chips).
   * Automatically disabled when `reducedMotion` is true (default `true`).
   */
  readonly enableIdleMotion?: boolean;
  /** Invoked when the browser loses the WebGL context unexpectedly. */
  readonly onContextLost?: () => void;
  /** Invoked if the browser restores a previously lost WebGL context. */
  readonly onContextRestored?: () => void;
}

/** Metallic surface presets exposed for downstream scenes (e.g. roulette wheel frets & turret). */
export type CasinoMetalKind = 'brass' | 'chrome' | 'darkMetal';

const DEFAULT_CAMERA_POSITION = new THREE.Vector3(0, 5.2, 6.4);
const DEFAULT_CAMERA_TARGET = new THREE.Vector3(0, 0, 0.25);

/** European red numbers (1–36) for drawing classic roulette felt grids. */
const ROULETTE_RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

/**
 * Checks whether the current browser environment can create a WebGL (or WebGL2) context.
 * Immediately releases its temporary probe context so it never consumes the browser's
 * live-context quota.
 */
export function isWebGlAvailable(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    const gl =
      probe.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ??
      probe.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ??
      probe.getContext('experimental-webgl');
    if (!gl) return false;
    if ('getExtension' in gl && typeof gl.getExtension === 'function') {
      const loseCtx = gl.getExtension('WEBGL_lose_context') as { loseContext?: () => void } | null;
      loseCtx?.loseContext?.();
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Builds a {@link StageTheme} that resolves CSS custom properties on a hidden probe element
 * inside `host`, following the active light/dark/arcade/colorblind theme automatically.
 */
export function createStageTheme(host?: HTMLElement | null): StageTheme {
  const resolveRaw = (property: 'color' | 'fontFamily', cssValue: string): string => {
    if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return '';
    const parent = host ?? document.documentElement;
    if (!parent) return '';
    const probe = document.createElement('span');
    probe.hidden = true;
    probe.style[property] = cssValue;
    parent.appendChild(probe);
    const resolved = getComputedStyle(probe)[property] ?? '';
    probe.remove();
    return resolved.trim();
  };

  const toColor = (
    token: string,
    fallbackHsl: readonly [number, number, number] = [0, 0, 0.5],
  ): THREE.Color => {
    const raw = resolveRaw('color', `var(${token})`);
    if (raw && raw !== `var(${token})`) {
      try {
        return new THREE.Color(raw);
      } catch {
        // Fall through to HSL fallback for environments like jsdom.
      }
    }
    return new THREE.Color().setHSL(fallbackHsl[0], fallbackHsl[1], fallbackHsl[2]);
  };

  return {
    color: toColor,
    cssColor: (token, fallbackHsl): string => `#${toColor(token, fallbackHsl).getHexString()}`,
    font: (token): string => resolveRaw('fontFamily', `var(${token})`) || 'sans-serif',
  };
}

/**
 * Reads the complete {@link CasinoPalette} from `--tpi-*` and `@2026-p4-fe/ui` tokens.
 * Derives rich European casino baize and mahogany tones by blending resolved tokens
 * without hardcoding literal hex or rgb values.
 */
export function readCasinoPalette(theme: StageTheme): CasinoPalette {
  const rawSuccess = theme.color('--tpi-success', [0.41, 0.65, 0.28]);
  const rawDanger = theme.color('--arcade-palette-danger', [0.01, 0.72, 0.45]);
  const rawPrimary = theme.color('--tpi-primary', [0.56, 0.78, 0.4]);
  const rawSecondary = theme.color('--category-8', [0.76, 0.62, 0.52]);
  const rawAmber = theme.color('--arcade-palette-amber', [0.11, 0.78, 0.56]);
  const rawGoldSemantic = theme.color('--accent-gold-semantic-fill', [0.07, 0.72, 0.32]);
  const rawOrange = theme.color('--category-4', [0.07, 0.9, 0.53]);
  const rawYellow = theme.color('--category-6', [0.12, 0.94, 0.56]);
  const rawIvoryBase = theme.color('--code-terminal-fg', [0.12, 0.15, 0.96]);
  const rawInk = theme.color('--tpi-ink-on-light', [0.08, 0.12, 0.08]);
  const rawBg = theme.color('--code-terminal-bg', [0.62, 0.22, 0.08]);
  const rawText = theme.color('--tpi-text', [0.6, 0.15, 0.9]);

  // Classic European baize green: deep, rich, never neon, tracks colorblind success shift too.
  const felt = rawSuccess.clone().lerp(rawBg, 0.42);
  const feltDark = felt.clone().lerp(rawBg, 0.45);

  // Varnished mahogany / walnut wood rail: blend warm gold-brown + crimson + dark tone.
  const rail = rawGoldSemantic.clone().lerp(rawDanger, 0.22).lerp(rawBg, 0.52);
  const railLeather = rawBg.clone().lerp(rail, 0.22);

  // Warm card stock & white chip: crisp off-white with a whisper of warm ivory.
  const ivory = rawIvoryBase.clone().lerp(rawAmber, 0.05);

  // Royal purple for 500-chips: deep enough to contrast with white edge spots.
  const secondary = rawSecondary.clone().lerp(rawBg, 0.35);

  // Polished metallic brass.
  const brass = rawAmber.clone().lerp(rawYellow, 0.35);

  const fontDisplay = theme.font('--font-display');
  const fontBody = theme.font('--font-body');
  const fontMono = theme.font('--font-mono');

  const signature = [
    felt.getHexString(),
    rail.getHexString(),
    rawAmber.getHexString(),
    rawDanger.getHexString(),
    rawPrimary.getHexString(),
    secondary.getHexString(),
    ivory.getHexString(),
    rawInk.getHexString(),
  ].join(':');

  return {
    felt,
    feltDark,
    rail,
    railLeather,
    gold: rawAmber,
    brass,
    danger: rawDanger,
    success: rawSuccess,
    primary: rawPrimary,
    secondary,
    orange: rawOrange,
    yellow: rawYellow,
    ivory,
    ink: rawInk,
    text: rawText,
    bg: rawBg,
    fontDisplay,
    fontBody,
    fontMono,
    signature,
  };
}

/**
 * Creates a matte woven European baize felt material with subtle fabric grain.
 * Exposed for downstream game scenes (roulette layout, custom trays, etc.).
 */
export function createFeltMaterial(
  palette: CasinoPalette,
  options: { readonly texture?: THREE.Texture; readonly roughness?: number } = {},
): THREE.MeshStandardMaterial {
  const map = options.texture ?? createBaizeFabricTexture(palette);
  return new THREE.MeshStandardMaterial({
    map,
    roughness: options.roughness ?? 0.92,
    metalness: 0.02,
  });
}

/**
 * Creates a polished mahogany/walnut wood material with procedural grain.
 * Exposed for table rails and the European roulette wooden bowl.
 */
export function createWoodMaterial(
  palette: CasinoPalette,
  options: { readonly roughness?: number; readonly repeat?: number } = {},
): THREE.MeshStandardMaterial {
  const map = createWoodGrainTexture(palette);
  const repeat = options.repeat ?? 2;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  return new THREE.MeshStandardMaterial({
    map,
    roughness: options.roughness ?? 0.34,
    metalness: 0.08,
  });
}

/**
 * Creates a supple dark padded-leather material for the casino table armrest bumper.
 */
export function createLeatherMaterial(palette: CasinoPalette): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: palette.railLeather,
    roughness: 0.56,
    metalness: 0.06,
  });
}

/**
 * Creates a realistic metallic material (polished brass, chrome, or dark gunmetal)
 * for rail inlays, roulette frets, diamond deflectors, and turret handles.
 */
export function createMetalMaterial(
  palette: CasinoPalette,
  kind: CasinoMetalKind = 'brass',
): THREE.MeshStandardMaterial {
  if (kind === 'chrome') {
    return new THREE.MeshStandardMaterial({
      color: palette.ivory,
      roughness: 0.18,
      metalness: 0.9,
    });
  }
  if (kind === 'darkMetal') {
    return new THREE.MeshStandardMaterial({
      color: palette.ink,
      roughness: 0.32,
      metalness: 0.78,
    });
  }
  return new THREE.MeshStandardMaterial({
    color: palette.brass,
    roughness: 0.24,
    metalness: 0.86,
  });
}

/**
 * Builds a European casino felt table (`'round'`, `'oval'`, or `'semicircle'`)
 * with woven green baize at `y = 0`, optional gold printed markings, inlaid brass trim,
 * padded leather inner bumper, and polished mahogany wooden rail.
 */
export function createFeltTable(palette: CasinoPalette, options: FeltTableOptions): THREE.Group {
  const { shape } = options;
  const radius = options.radius ?? 3.2;
  const radiusZ = options.radiusZ ?? (shape === 'oval' ? radius * 0.68 : radius);
  const railWidth = options.railWidth ?? 0.36;
  const thickness = options.thickness ?? 0.3;

  const group = new THREE.Group();
  group.name = `casino-table-${shape}`;

  const innerShape = buildTableOutline(shape, radius, radiusZ);
  const leatherOuter = buildTableOutline(
    shape,
    radius + railWidth * 0.45,
    radiusZ + railWidth * 0.45,
  );
  const woodOuter = buildTableOutline(shape, radius + railWidth, radiusZ + railWidth);

  // 1. Felt baize surface top (sits strictly at y = 0).
  const feltGeo = new THREE.ShapeGeometry(innerShape, 48);
  normalizePlanarUvs(feltGeo, shape, radius, radiusZ);
  feltGeo.rotateX(-Math.PI / 2);

  const feltTexture = createFeltSurfaceTexture(palette, {
    shape,
    radius,
    radiusZ,
    markings: options.markings,
    drawMarkings: options.drawMarkings,
  });
  const feltMesh = new THREE.Mesh(feltGeo, createFeltMaterial(palette, { texture: feltTexture }));
  feltMesh.name = 'table-felt';
  feltMesh.position.y = 0;
  feltMesh.receiveShadow = true;
  group.add(feltMesh);

  // 2. Table under-slab (gives the table physical thickness strictly beneath the y = 0 felt).
  const slabBevel = 0.03;
  const slabGeo = new THREE.ExtrudeGeometry(woodOuter, {
    depth: thickness,
    bevelEnabled: true,
    bevelSize: slabBevel,
    bevelThickness: slabBevel,
    bevelSegments: 2,
    curveSegments: 48,
  });
  slabGeo.rotateX(-Math.PI / 2);
  const slabMesh = new THREE.Mesh(slabGeo, createWoodMaterial(palette, { roughness: 0.42 }));
  slabMesh.name = 'table-base';
  slabMesh.position.y = -(thickness + slabBevel + 0.008);
  slabMesh.castShadow = true;
  slabMesh.receiveShadow = true;
  group.add(slabMesh);

  // 3. Padded leather inner bumper rail (slightly raised above felt to hold chips in).
  const leatherRing = leatherOuter.clone();
  leatherRing.holes.push(innerShape.clone());
  const leatherGeo = new THREE.ExtrudeGeometry(leatherRing, {
    depth: 0.11,
    bevelEnabled: true,
    bevelSize: 0.035,
    bevelThickness: 0.035,
    bevelSegments: 3,
    curveSegments: 48,
  });
  leatherGeo.rotateX(-Math.PI / 2);
  const leatherMesh = new THREE.Mesh(leatherGeo, createLeatherMaterial(palette));
  leatherMesh.name = 'table-leather-bumper';
  leatherMesh.position.y = 0.005;
  leatherMesh.castShadow = true;
  leatherMesh.receiveShadow = true;
  group.add(leatherMesh);

  // 4. Polished mahogany wooden outer rail.
  const woodRing = woodOuter.clone();
  woodRing.holes.push(leatherOuter.clone());
  const woodGeo = new THREE.ExtrudeGeometry(woodRing, {
    depth: 0.13,
    bevelEnabled: true,
    bevelSize: 0.04,
    bevelThickness: 0.04,
    bevelSegments: 3,
    curveSegments: 48,
  });
  woodGeo.rotateX(-Math.PI / 2);
  const woodMesh = new THREE.Mesh(woodGeo, createWoodMaterial(palette));
  woodMesh.name = 'table-wood-rail';
  woodMesh.position.y = 0.01;
  woodMesh.castShadow = true;
  woodMesh.receiveShadow = true;
  group.add(woodMesh);

  // 5. Thin inlaid brass accent strip between felt and bumper.
  const trimOuter = buildTableOutline(shape, radius + 0.025, radiusZ + 0.025);
  const trimRing = trimOuter.clone();
  trimRing.holes.push(
    buildTableOutline(shape, Math.max(0.2, radius - 0.015), Math.max(0.2, radiusZ - 0.015)),
  );
  const trimGeo = new THREE.ShapeGeometry(trimRing, 48);
  trimGeo.rotateX(-Math.PI / 2);
  const trimMesh = new THREE.Mesh(trimGeo, createMetalMaterial(palette, 'brass'));
  trimMesh.name = 'table-brass-trim';
  trimMesh.position.y = 0.003;
  group.add(trimMesh);

  return group;
}

/**
 * Shared Three.js stage for all casino games (Roulette, Blackjack, Truco).
 *
 * Manages the `WebGLRenderer` (antialias, pixelRatio <= 2, soft shadows), warm European
 * casino overhead lighting, perspective camera, `ResizeObserver`, `document.hidden` pause,
 * `prefers-reduced-motion` reactivity, on-demand + active animation loop, tween lifecycle,
 * and complete GPU cleanup via {@link releaseRenderer}.
 */
export class CasinoStage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly theme: StageTheme;
  readonly palette: CasinoPalette;
  readonly tweens: TweenGroup;

  private readonly canvas: HTMLCanvasElement;
  private readonly host: HTMLElement;
  private readonly baseFov: number;
  private readonly baseCameraPosition = new THREE.Vector3();
  private readonly baseCameraTarget = new THREE.Vector3();
  private activeFit: CameraFitBounds | null = null;
  /** End pose of the running camera tween, retargeted by `resize` so it lands on the new aspect. */
  private cameraTweenEnd: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;
  private readonly spotLight: THREE.SpotLight;
  private readonly baseSpotIntensity: number;

  private readonly tickListeners = new Set<StageTickListener>();
  private resizeObserver: ResizeObserver | null = null;
  private motionQuery: MediaQueryList | null = null;
  private reducedMotionState: boolean;
  private idleMotionEnabled: boolean;

  private frameId = 0;
  private lastTickMs = 0;
  private elapsedSeconds = 0;
  private dirty = true;
  private disposed = false;

  private readonly onContextLostCallback?: () => void;
  private readonly onContextRestoredCallback?: () => void;

  /**
   * @param canvas target `<canvas>` element
   * @param options stage configuration
   * @throws when WebGL initialization fails (caller should emit `unavailable` and show 2D fallback)
   */
  constructor(canvas: HTMLCanvasElement, options: CasinoStageOptions = {}) {
    this.canvas = canvas;
    this.host = options.host ?? canvas.parentElement ?? canvas;
    this.onContextLostCallback = options.onContextLost;
    this.onContextRestoredCallback = options.onContextRestored;

    this.theme = createStageTheme(this.host);
    this.palette = readCasinoPalette(this.theme);

    this.motionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    this.reducedMotionState = options.reducedMotion ?? this.motionQuery?.matches ?? false;
    this.idleMotionEnabled = options.enableIdleMotion ?? true;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    this.renderer.setPixelRatio(Math.min(dpr, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    const fov = options.fov ?? 38;
    this.baseFov = fov;
    this.camera = new THREE.PerspectiveCamera(fov, 16 / 10, 0.1, 60);
    this.baseCameraPosition.copy(
      options.cameraPosition
        ? new THREE.Vector3(
            options.cameraPosition.x,
            options.cameraPosition.y,
            options.cameraPosition.z,
          )
        : DEFAULT_CAMERA_POSITION,
    );
    this.baseCameraTarget.copy(
      options.cameraTarget
        ? new THREE.Vector3(options.cameraTarget.x, options.cameraTarget.y, options.cameraTarget.z)
        : DEFAULT_CAMERA_TARGET,
    );
    this.camera.position.copy(this.baseCameraPosition);
    this.camera.lookAt(this.baseCameraTarget);

    this.spotLight = this.setupLighting();
    this.baseSpotIntensity = this.spotLight.intensity;

    this.tweens = new TweenGroup(
      () => this.reducedMotion,
      active => {
        if (active) this.ensureLoopRunning();
      },
      () => this.requestRender(),
    );

    this.attachListeners();
    this.resize(
      this.host.clientWidth || canvas.clientWidth,
      this.host.clientHeight || canvas.clientHeight,
    );
    this.requestRender();
    this.ensureLoopRunning();
  }

  /** Whether `prefers-reduced-motion: reduce` is currently active. */
  get reducedMotion(): boolean {
    return this.reducedMotionState;
  }

  /** True after {@link dispose} has been called. */
  get isDisposed(): boolean {
    return this.disposed;
  }

  /** Creates a felt table using this stage's resolved theme palette. */
  createFeltTable(options: FeltTableOptions): THREE.Group {
    return createFeltTable(this.palette, options);
  }

  /** Starts a tween managed by this stage (auto-honors `reducedMotion` and cancels on dispose). */
  tween(
    options: Omit<TweenOptions, 'signal' | 'onFrame'> & { signal?: AbortSignal },
  ): Promise<void> {
    return this.tweens.tween(options);
  }

  /**
   * Registers a per-frame tick listener (e.g. roulette wheel & ball physics).
   * Returning `false` automatically unregisters the listener.
   * @returns unsubscribe function
   */
  addTickListener(listener: StageTickListener): () => void {
    if (this.disposed) return () => undefined;
    this.tickListeners.add(listener);
    this.ensureLoopRunning();
    return () => {
      this.tickListeners.delete(listener);
    };
  }

  /** Enables or disables subtle idle camera breathing and chip glint. */
  setIdleMotion(enabled: boolean): void {
    this.idleMotionEnabled = enabled;
    if (!enabled) {
      this.resetIdleOffsets();
    }
    this.ensureLoopRunning();
    this.requestRender();
  }

  /**
   * Moves the camera to a new vantage point and look-at target, optionally animated.
   * Idle breathing oscillates gently around this base pose.
   */
  async setCameraPose(
    position: THREE.Vector3Like,
    target: THREE.Vector3Like = this.baseCameraTarget,
    durationMs = 0,
  ): Promise<void> {
    const startPos = this.baseCameraPosition.clone();
    const startTarget = this.baseCameraTarget.clone();
    const endPos = new THREE.Vector3(position.x, position.y, position.z);
    const endTarget = new THREE.Vector3(target.x, target.y, target.z);

    if (durationMs <= 0 || this.reducedMotionState) {
      this.baseCameraPosition.copy(endPos);
      this.baseCameraTarget.copy(endTarget);
      this.camera.position.copy(endPos);
      this.camera.lookAt(endTarget);
      this.requestRender();
      return;
    }

    const end = { position: endPos, target: endTarget };
    this.cameraTweenEnd = end;
    await this.tweens.tween({
      from: 0,
      to: 1,
      duration: durationMs,
      onUpdate: t => {
        this.baseCameraPosition.lerpVectors(startPos, endPos, t);
        this.baseCameraTarget.lerpVectors(startTarget, endTarget, t);
        this.camera.position.copy(this.baseCameraPosition);
        this.camera.lookAt(this.baseCameraTarget);
      },
    });
    if (this.cameraTweenEnd === end) this.cameraTweenEnd = null;
  }

  /**
   * Frames a world-space bounding box to fill the canvas across all aspect ratios,
   * automatically refitting whenever the canvas resizes.
   */
  async setCameraFit(bounds: CameraFitBounds, durationMs = 0): Promise<void> {
    this.activeFit = bounds;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    const { position, target } = computeFittedCameraPose(bounds, this.baseFov, this.camera.aspect);
    await this.setCameraPose(position, target, durationMs);
  }

  /** Marks the scene dirty and schedules a single render frame if the loop is idle. */
  requestRender(): void {
    if (this.disposed) return;
    this.dirty = true;
    if (this.isDocumentHidden()) return;
    if (this.frameId === 0) {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  /** Resizes the renderer drawing buffer and updates camera aspect ratio. */
  resize(width: number, height: number): void {
    if (this.disposed || width <= 0 || height <= 0) return;
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    this.camera.aspect = aspect;
    if (this.activeFit) {
      this.camera.fov = this.baseFov;
      const { position, target } = computeFittedCameraPose(this.activeFit, this.baseFov, aspect);
      this.baseCameraPosition.copy(position);
      this.baseCameraTarget.copy(target);
      this.camera.position.copy(position);
      this.camera.lookAt(target);
      this.cameraTweenEnd?.position.copy(position);
      this.cameraTweenEnd?.target.copy(target);
    } else {
      // Fallback Hor+ framing for callers that use a fixed camera pose instead of setCameraFit.
      const minAspect = 1.65;
      if (aspect < minAspect) {
        const halfRad = THREE.MathUtils.degToRad(this.baseFov / 2);
        const widenedRad = 2 * Math.atan(Math.tan(halfRad) * (minAspect / aspect));
        this.camera.fov = Math.min(68, THREE.MathUtils.radToDeg(widenedRad));
      } else {
        this.camera.fov = this.baseFov;
      }
    }
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
    this.dirty = false;
  }

  /** Disposes every geometry, material, texture, observer, listener, and the WebGL context. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.stopLoop();
    this.tweens.dispose();
    this.tickListeners.clear();

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    this.motionQuery?.removeEventListener('change', this.handleReducedMotionChange);
    this.motionQuery = null;

    // Detach context-loss listeners BEFORE calling releaseRenderer (see release-renderer.ts).
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    disposeObject3D(this.scene);
    releaseRenderer(this.renderer);
  }

  private setupLighting(): THREE.SpotLight {
    // Soft warm ceiling bounce over dark casino floor.
    const hemi = new THREE.HemisphereLight(this.palette.ivory, this.palette.bg, 0.55);
    this.scene.add(hemi);

    // Classic European casino overhead table lamp — warm pooled light + soft shadows.
    const spotColor = this.palette.ivory.clone().lerp(this.palette.gold, 0.2);
    const spot = new THREE.SpotLight(spotColor, 42, 24, Math.PI / 3.1, 0.65, 1.35);
    spot.position.set(0, 7.6, 0.6);
    spot.target.position.set(0, 0, 0);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.camera.near = 2;
    spot.shadow.camera.far = 16;
    spot.shadow.radius = 3.5;
    spot.shadow.bias = -0.0004;
    this.scene.add(spot, spot.target);

    // Warm key directional light for crisp card bevels and chip rims.
    const key = new THREE.DirectionalLight(spotColor, 0.72);
    key.position.set(3.4, 5.2, 4.2);
    this.scene.add(key);

    // Gentle cool-warm fill so shadow sides remain readable (WCAG contrast on cards & chips).
    const fill = new THREE.DirectionalLight(this.palette.ivory, 0.34);
    fill.position.set(-4.2, 3.6, 2.5);
    this.scene.add(fill);

    return spot;
  }

  private attachListeners(): void {
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(entries => {
        const entry = entries[0];
        if (!entry) return;
        this.resize(entry.contentRect.width, entry.contentRect.height);
      });
      this.resizeObserver.observe(this.host);
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    this.motionQuery?.addEventListener('change', this.handleReducedMotionChange);
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);
  }

  private shouldAnimateContinuously(): boolean {
    if (this.disposed || this.isDocumentHidden()) return false;
    if (this.tweens.activeCount > 0 || this.tickListeners.size > 0) return true;
    return this.idleMotionEnabled && !this.reducedMotionState;
  }

  private ensureLoopRunning(): void {
    if (this.disposed || this.isDocumentHidden()) return;
    if (this.frameId === 0 && (this.dirty || this.shouldAnimateContinuously())) {
      this.lastTickMs = 0;
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private stopLoop(): void {
    if (this.frameId !== 0 && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.frameId);
    }
    this.frameId = 0;
    this.lastTickMs = 0;
  }

  private resetIdleOffsets(): void {
    this.camera.position.copy(this.baseCameraPosition);
    this.camera.lookAt(this.baseCameraTarget);
    this.spotLight.position.x = 0;
    this.spotLight.intensity = this.baseSpotIntensity;
  }

  private isDocumentHidden(): boolean {
    return typeof document !== 'undefined' && document.hidden;
  }

  private readonly tick = (timestampMs: number): void => {
    this.frameId = 0;
    if (this.disposed || this.isDocumentHidden()) return;

    const dt =
      this.lastTickMs === 0 ? 1 / 60 : Math.min((timestampMs - this.lastTickMs) / 1000, 0.1);
    this.lastTickMs = timestampMs;
    this.elapsedSeconds += dt;

    let renderedNeedsMore = false;

    if (this.tickListeners.size > 0) {
      for (const listener of [...this.tickListeners]) {
        const keep = listener(dt, this.elapsedSeconds);
        if (keep === false) {
          this.tickListeners.delete(listener);
        } else {
          renderedNeedsMore = true;
        }
      }
      this.dirty = true;
    }

    if (this.idleMotionEnabled && !this.reducedMotionState) {
      // Subtle living-table breathing: gentle camera sway + overhead lamp glint on chips/brass.
      const breathX = Math.sin(this.elapsedSeconds * 0.42) * 0.055;
      const breathY = Math.cos(this.elapsedSeconds * 0.31) * 0.028;
      this.camera.position.set(
        this.baseCameraPosition.x + breathX,
        this.baseCameraPosition.y + breathY,
        this.baseCameraPosition.z,
      );
      this.camera.lookAt(this.baseCameraTarget);
      this.spotLight.position.x = Math.sin(this.elapsedSeconds * 0.65) * 0.25;
      this.spotLight.intensity =
        this.baseSpotIntensity * (1 + Math.sin(this.elapsedSeconds * 1.15) * 0.025);
      this.dirty = true;
      renderedNeedsMore = true;
    }

    if (this.dirty) {
      this.renderer.render(this.scene, this.camera);
      this.dirty = false;
    }

    if (renderedNeedsMore || this.shouldAnimateContinuously()) {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private readonly handleVisibilityChange = (): void => {
    if (this.isDocumentHidden()) {
      this.stopLoop();
    } else {
      this.requestRender();
      this.ensureLoopRunning();
    }
  };

  private readonly handleReducedMotionChange = (event: MediaQueryListEvent): void => {
    this.reducedMotionState = event.matches;
    if (this.reducedMotionState) {
      this.resetIdleOffsets();
    }
    this.requestRender();
    this.ensureLoopRunning();
  };

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.stopLoop();
    this.onContextLostCallback?.();
  };

  private readonly handleContextRestored = (): void => {
    this.onContextRestoredCallback?.();
    this.requestRender();
    this.ensureLoopRunning();
  };
}

/**
 * Recursively disposes geometries, materials, and textures under `root`.
 * Useful when game scenes clear a round's temporary objects.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse(child => {
    if (!(child instanceof THREE.Mesh) && !(child instanceof THREE.LineSegments)) return;
    const renderable = child as THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
    renderable.geometry.dispose();
    const materials = Array.isArray(renderable.material)
      ? renderable.material
      : [renderable.material];
    for (const material of materials) {
      disposeMaterialTextures(material);
      material.dispose();
    }
  });
}

function disposeMaterialTextures(material: THREE.Material): void {
  for (const value of Object.values(material)) {
    if (value instanceof THREE.Texture) {
      value.dispose();
    }
  }
}

/**
 * Builds the 2D shape of a casino table in the XY plane (later rotated `-PI/2` onto XZ,
 * so shape `+Y` maps to world `-Z` and shape `-Y` maps to world `+Z`).
 */
function buildTableOutline(shape: FeltTableShape, radius: number, radiusZ: number): THREE.Shape {
  const s = new THREE.Shape();
  if (shape === 'round') {
    s.absarc(0, 0, radius, 0, Math.PI * 2, false);
    return s;
  }
  if (shape === 'oval') {
    s.absellipse(0, 0, radius, radiusZ, 0, Math.PI * 2, false, 0);
    return s;
  }

  // Semicircle (Blackjack): straight dealer edge along top (world -Z, shape +Y = backDepth),
  // generous semicircular player arc along bottom (world +Z, shape -Y = -radius).
  const backY = radius * 0.44;
  const cornerR = Math.min(0.28, radius * 0.1);
  s.moveTo(-radius, 0);
  s.absarc(0, 0, radius, Math.PI, Math.PI * 2, false);
  s.lineTo(radius, backY - cornerR);
  s.quadraticCurveTo(radius, backY, radius - cornerR, backY);
  s.lineTo(-radius + cornerR, backY);
  s.quadraticCurveTo(-radius, backY, -radius, backY - cornerR);
  s.closePath();
  return s;
}

/** Maps a flat table `ShapeGeometry` cleanly onto `[0, 1] x [0, 1]` UV coordinates. */
function normalizePlanarUvs(
  geo: THREE.BufferGeometry,
  shape: FeltTableShape,
  radius: number,
  radiusZ: number,
): void {
  const pos = geo.attributes['position'];
  const uv = geo.attributes['uv'];
  if (!pos || !uv) return;

  const minX = -radius;
  const maxX = radius;
  const minY = -radiusZ;
  const maxY = shape === 'semicircle' ? radius * 0.44 : radiusZ;
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, (x - minX) / spanX, (y - minY) / spanY);
  }
  uv.needsUpdate = true;
}

/** Procedural woven baize texture with subtle fabric cross-hatch and vignette. */
function createBaizeFabricTexture(palette: CasinoPalette): THREE.CanvasTexture {
  const size = 256;
  const canvas = createOffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    paintBaizeBackground(ctx, size, size, palette);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Paints woven baize felt plus optional European casino gold markings onto a 1024px canvas. */
function createFeltSurfaceTexture(
  palette: CasinoPalette,
  options: {
    readonly shape: FeltTableShape;
    readonly radius: number;
    readonly radiusZ: number;
    readonly markings?: FeltTableMarkings;
    readonly drawMarkings?: FeltTableOptions['drawMarkings'];
  },
): THREE.CanvasTexture {
  const width = options.markings || options.drawMarkings ? 1536 : 512;
  const height =
    options.shape === 'semicircle'
      ? Math.round(width * 0.72)
      : options.shape === 'oval'
        ? Math.round(width * (options.radiusZ / options.radius))
        : width;

  const canvas = createOffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    paintBaizeBackground(ctx, width, height, palette);

    if (options.markings?.kind === 'blackjack') {
      paintBlackjackMarkings(ctx, width, height, palette, options.radius, options.markings);
    } else if (options.markings?.kind === 'roulette') {
      paintRouletteMarkings(ctx, width, height, palette, options.markings);
    } else if (options.markings?.kind === 'truco') {
      paintTrucoMarkings(ctx, width, height, palette, options.markings);
    }

    options.drawMarkings?.(ctx, width, height, palette);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function paintBaizeBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: CasinoPalette,
): void {
  const baseHex = `#${palette.felt.getHexString()}`;
  const darkHex = `#${palette.feltDark.getHexString()}`;
  const lightFelt = palette.felt.clone().lerp(palette.ivory, 0.08);
  const lightHex = `#${lightFelt.getHexString()}`;

  // Subtle warm-pool radial gradient from center outward.
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.42,
    Math.min(width, height) * 0.08,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.65,
  );
  grad.addColorStop(0, lightHex);
  grad.addColorStop(0.62, baseHex);
  grad.addColorStop(1, darkHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle fine woven baize fabric threads (deterministic, lightweight).
  ctx.save();
  ctx.globalAlpha = 0.045;
  ctx.strokeStyle = `#${palette.ivory.getHexString()}`;
  ctx.lineWidth = 1;
  const step = 6;
  for (let y = 0; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.035;
  ctx.strokeStyle = darkHex;
  for (let x = 0; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  ctx.restore();
}

function paintBlackjackMarkings(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: CasinoPalette,
  radius: number,
  markings: BlackjackFeltMarkings,
): void {
  const gold = `#${palette.gold.getHexString()}`;
  const ivory = `#${palette.ivory.getHexString()}`;
  const seatCount = Math.min(5, Math.max(1, markings.seatCount ?? 5));

  // World-to-canvas mapping matching normalizePlanarUvs for semicircle:
  // x in [-radius, +radius] -> u in [0, 1] -> px = u * width
  // shape y in [-radius, +0.44*radius] where world z = -y -> v = (y + radius)/(1.44*radius),
  // and Three.js flipY=true maps canvas top (py=0) to v=1 (world -Z dealer side)!
  const toCanvas = (worldX: number, worldZ: number): [number, number] => {
    const u = (worldX + radius) / (radius * 2);
    const shapeY = -worldZ;
    const v = (shapeY + radius) / (radius * 1.44);
    return [u * width, (1 - v) * height];
  };

  const [cx, cy] = toCanvas(0, 0);
  const pxPerUnit = width / (radius * 2);

  ctx.save();
  ctx.strokeStyle = gold;
  ctx.fillStyle = gold;
  ctx.lineCap = 'round';

  // Decorative outer gold hairline inset along the semicircular edge.
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.94 * pxPerUnit, 0.06 * Math.PI, 0.94 * Math.PI);
  ctx.stroke();

  // Insurance ribbon: two concentric arcs with centered gold copy.
  const insOuterR = radius * 0.48 * pxPerUnit;
  const insInnerR = radius * 0.37 * pxPerUnit;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, insOuterR, 0.14 * Math.PI, 0.86 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, insInnerR, 0.14 * Math.PI, 0.86 * Math.PI);
  ctx.stroke();

  // Curved European casino rules text.
  ctx.globalAlpha = 0.92;
  drawCurvedArcText(
    ctx,
    markings.payoutLine.toUpperCase(),
    cx,
    cy,
    radius * 0.28 * pxPerUnit,
    Math.round(pxPerUnit * 0.155),
    palette.fontDisplay,
    gold,
  );
  ctx.globalAlpha = 0.85;
  drawCurvedArcText(
    ctx,
    markings.dealerRuleLine,
    cx,
    cy,
    radius * 0.335 * pxPerUnit,
    Math.round(pxPerUnit * 0.092),
    palette.fontBody,
    ivory,
  );
  if (markings.insuranceLine) {
    ctx.globalAlpha = 0.9;
    drawCurvedArcText(
      ctx,
      markings.insuranceLine.toUpperCase(),
      cx,
      cy,
      (insOuterR + insInnerR) / 2,
      Math.round(pxPerUnit * 0.105),
      palette.fontDisplay,
      gold,
    );
  }

  // Betting circles aligned exactly with layoutSemicircleTable chip anchors!
  const layout = layoutSemicircleTable(seatCount, { radius });
  const circleR = pxPerUnit * 0.25;
  for (const seat of layout.seats) {
    const [bx, by] = toCanvas(seat.chipAnchor.x, seat.chipAnchor.z);
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(bx, by, circleR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(bx, by, circleR * 0.8, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Subtle dealer shoe & discard tray outlines on the back edge.
  const [sx, sy] = toCanvas(layout.shoeAnchor.x, layout.shoeAnchor.z);
  const [dx, dy] = toCanvas(layout.discardAnchor.x, layout.discardAnchor.z);
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 2;
  ctx.strokeRect(sx - pxPerUnit * 0.24, sy - pxPerUnit * 0.14, pxPerUnit * 0.48, pxPerUnit * 0.28);
  ctx.strokeRect(dx - pxPerUnit * 0.18, dy - pxPerUnit * 0.14, pxPerUnit * 0.36, pxPerUnit * 0.28);

  ctx.restore();
}

function paintRouletteMarkings(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: CasinoPalette,
  markings: RouletteFeltMarkings,
): void {
  const gold = `#${palette.gold.getHexString()}`;
  const ivory = `#${palette.ivory.getHexString()}`;
  const red = `#${palette.danger.getHexString()}`;
  const black = `#${palette.ink.getHexString()}`;
  const green = `#${palette.success.getHexString()}`;
  const labels = markings.labels ?? {};

  // Place classic European layout on the right two-thirds of the oval, clear of the wheel bowl.
  const gridLeft = width * 0.455;
  const gridTop = height * 0.24;
  const cellW = (width * 0.45) / 13;
  const cellH = (height * 0.34) / 3;
  const zeroW = cellW * 1.15;

  ctx.save();
  ctx.strokeStyle = gold;
  ctx.lineWidth = Math.max(2.5, width * 0.0022);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Zero pocket cell (pentagonal European nose on the left).
  ctx.fillStyle = green;
  ctx.beginPath();
  ctx.moveTo(gridLeft, gridTop);
  ctx.lineTo(gridLeft - zeroW * 0.7, gridTop);
  ctx.lineTo(gridLeft - zeroW, gridTop + cellH * 1.5);
  ctx.lineTo(gridLeft - zeroW * 0.7, gridTop + cellH * 3);
  ctx.lineTo(gridLeft, gridTop + cellH * 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const numberFontPx = Math.round(Math.min(cellW * 0.48, cellH * 0.38));
  ctx.fillStyle = ivory;
  ctx.font = `700 ${Math.round(numberFontPx * 1.15)}px ${palette.fontBody}`;
  ctx.fillText('0', gridLeft - zeroW * 0.46, gridTop + cellH * 1.5, zeroW * 0.65);

  // 1..36 grid (3 rows x 12 columns; top row = 3,6..36, middle = 2,5..35, bottom = 1,4..34).
  const ovalRx = cellW * 0.4;
  const ovalRy = Math.min(cellH * 0.38, cellW * 0.56);
  ctx.font = `700 ${numberFontPx}px ${palette.fontBody}`;
  for (let col = 0; col < 12; col++) {
    for (let row = 0; row < 3; row++) {
      const num = col * 3 + (3 - row);
      const x = gridLeft + col * cellW;
      const y = gridTop + row * cellH;
      ctx.strokeRect(x, y, cellW, cellH);

      ctx.fillStyle = ROULETTE_RED_NUMBERS.has(num) ? red : black;
      ctx.beginPath();
      ctx.ellipse(x + cellW / 2, y + cellH / 2, ovalRx, ovalRy, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ivory;
      ctx.fillText(String(num), x + cellW / 2, y + cellH / 2, cellW * 0.72);
    }
  }

  // 2:1 column boxes at the right end.
  const colX = gridLeft + 12 * cellW;
  ctx.font = `700 ${Math.round(Math.min(cellW * 0.38, cellH * 0.28))}px ${palette.fontBody}`;
  for (let row = 0; row < 3; row++) {
    const y = gridTop + row * cellH;
    ctx.strokeRect(colX, y, cellW, cellH);
    ctx.fillStyle = gold;
    ctx.fillText(labels.twoToOne ?? '2:1', colX + cellW / 2, y + cellH / 2, cellW * 0.84);
  }

  // Dozens row below the grid.
  const dozensY = gridTop + cellH * 3;
  const dozenH = cellH * 0.85;
  const dozenW = cellW * 4;
  const dozenLabels = [
    labels.firstTwelve ?? '1–12',
    labels.secondTwelve ?? '13–24',
    labels.thirdTwelve ?? '25–36',
  ];
  ctx.font = `700 ${Math.round(Math.min(dozenW * 0.14, dozenH * 0.34))}px ${palette.fontBody}`;
  for (let i = 0; i < 3; i++) {
    const x = gridLeft + i * dozenW;
    ctx.strokeRect(x, dozensY, dozenW, dozenH);
    ctx.fillStyle = gold;
    ctx.fillText(dozenLabels[i], x + dozenW / 2, dozensY + dozenH / 2, dozenW * 0.88);
  }

  // Even-money outside row (1–18, EVEN, RED diamond, BLACK diamond, ODD, 19–36).
  const outsideY = dozensY + dozenH;
  const outsideW = cellW * 2;
  const outsideTexts = [
    labels.low ?? '1–18',
    labels.even ?? 'PAR',
    '',
    '',
    labels.odd ?? 'IMPAR',
    labels.high ?? '19–36',
  ];
  ctx.font = `700 ${Math.round(Math.min(outsideW * 0.24, dozenH * 0.3))}px ${palette.fontBody}`;
  for (let i = 0; i < 6; i++) {
    const x = gridLeft + i * outsideW;
    ctx.strokeRect(x, outsideY, outsideW, dozenH);
    if (i === 2 || i === 3) {
      ctx.fillStyle = i === 2 ? red : black;
      ctx.beginPath();
      const mx = x + outsideW / 2;
      const my = outsideY + dozenH / 2;
      ctx.moveTo(mx, my - dozenH * 0.34);
      ctx.lineTo(mx + outsideW * 0.32, my);
      ctx.lineTo(mx, my + dozenH * 0.34);
      ctx.lineTo(mx - outsideW * 0.32, my);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = gold;
      ctx.fillText(outsideTexts[i], x + outsideW / 2, outsideY + dozenH / 2, outsideW * 0.86);
    }
  }

  ctx.restore();
}

function paintTrucoMarkings(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: CasinoPalette,
  markings: TrucoFeltMarkings,
): void {
  const gold = `#${palette.gold.getHexString()}`;
  const cx = width / 2;
  const cy = height / 2;
  const r = Math.min(width, height) / 2;

  ctx.save();
  ctx.strokeStyle = gold;

  // Outer ornamental double ring.
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.87, 0, Math.PI * 2);
  ctx.stroke();

  // Center trick-zone medallion ring.
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.36, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle seat diamond pips if seatCount is provided.
  const seatCount = markings.seatCount ?? 0;
  if (seatCount > 0) {
    ctx.fillStyle = gold;
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < seatCount; i++) {
      const angle = (i / seatCount) * Math.PI * 2 + Math.PI / 2;
      const sx = cx + Math.cos(angle) * r * 0.82;
      const sy = cy + Math.sin(angle) * r * 0.82;
      ctx.beginPath();
      ctx.arc(sx, sy, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/** Draws text along the bottom half of a circular arc so it reads upright from the player seat. */
function drawCurvedArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  arcRadius: number,
  fontSizePx: number,
  fontFamily: string,
  color: string,
): void {
  if (!text || arcRadius <= 0) return;
  ctx.save();
  ctx.font = `700 ${Math.max(10, fontSizePx)}px ${fontFamily}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const chars = [...text];
  const widths = chars.map(ch => ctx.measureText(ch).width);
  const totalWidth = widths.reduce((sum, w) => sum + w, 0);
  const totalAngle = totalWidth / arcRadius;

  // Center around +PI/2 (bottom of circle, facing the player seats).
  let currentAngle = Math.PI / 2 + totalAngle / 2;
  for (let i = 0; i < chars.length; i++) {
    const halfCharAngle = widths[i] / 2 / arcRadius;
    currentAngle -= halfCharAngle;

    ctx.save();
    ctx.translate(cx + Math.cos(currentAngle) * arcRadius, cy + Math.sin(currentAngle) * arcRadius);
    ctx.rotate(currentAngle - Math.PI / 2);
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();

    currentAngle -= halfCharAngle;
  }

  ctx.restore();
}

/** Procedural polished mahogany/walnut wood grain texture. */
function createWoodGrainTexture(palette: CasinoPalette): THREE.CanvasTexture {
  const size = 256;
  const canvas = createOffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const base = palette.rail;
    const darker = base.clone().lerp(palette.ink, 0.38);
    const lighter = base.clone().lerp(palette.gold, 0.16);

    ctx.fillStyle = `#${base.getHexString()}`;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 42; i++) {
      const y = (i / 42) * size;
      ctx.strokeStyle = i % 3 === 0 ? `#${lighter.getHexString()}` : `#${darker.getHexString()}`;
      ctx.globalAlpha = i % 3 === 0 ? 0.18 : 0.28;
      ctx.lineWidth = 1.5 + (i % 4);
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= size; x += 32) {
        const wave = Math.sin((x / size) * Math.PI * 2 + i * 0.55) * 4.5;
        ctx.lineTo(x, y + wave);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function createOffscreenCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
