import type { MapRect } from './map-layout';

/**
 * The camera over the map world: where the world's origin sits on screen and how much it is
 * scaled. The world never scrolls; only the camera moves (`translate(x, y) scale(zoom)`).
 */
export interface MapCamera {
  /** Screen x of the world origin, in px from the viewport's left edge. */
  readonly x: number;
  /** Screen y of the world origin, in px from the viewport's top edge. */
  readonly y: number;
  /**
   * Scale of the world: 1 draws one world px per screen px. Every function here that changes it
   * keeps it between {@link MIN_ZOOM} and {@link MAX_ZOOM}.
   */
  readonly zoom: number;
}

/** Size of the map viewport on screen, in px; 0 until the element has been measured. */
export interface ViewportSize {
  /** Viewport width in screen px. */
  readonly width: number;
  /** Viewport height in screen px. */
  readonly height: number;
}

/**
 * Smallest zoom (35%). «Ajustar» never goes below it either, so a very large map is framed
 * partly instead of being shrunk further.
 */
export const MIN_ZOOM = 0.35;
/** Largest zoom (160%) the wheel and the zoom buttons reach. */
export const MAX_ZOOM = 1.6;
/** «Ajustar» never enlarges past this, so a small map is not blown up. */
export const FIT_MAX_ZOOM = 1;
/** Base of how much content stays on screen when panning past the edges, in screen pixels. */
export const KEEP_VISIBLE = 160;

/**
 * Content kept on screen along one axis: grows with the viewport, never above the content.
 *
 * It is 20% of the viewport side, clamped between 120 and 320 px (0.75× and 2×
 * {@link KEEP_VISIBLE}), and never more than the content's own size on screen.
 *
 * @param viewportSide Viewport width or height, in screen px.
 * @param contentSide Content width or height on screen, zoom applied.
 */
function keepVisible(viewportSide: number, contentSide: number): number {
  return Math.min(
    contentSide,
    Math.max(KEEP_VISIBLE * 0.75, Math.min(viewportSide * 0.2, KEEP_VISIBLE * 2)),
  );
}

/** Clamps a zoom factor between {@link MIN_ZOOM} and {@link MAX_ZOOM}. */
export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/**
 * Zooms keeping the world point under `(originX, originY)` (screen pixels) where it is.
 *
 * The zoom is clamped first, so asking past a limit stops at the limit and the point still stays
 * put.
 *
 * @param zoom Wanted zoom, before clamping.
 * @param originX Screen x of the fixed point, in px from the viewport's left edge: the cursor
 *   for the wheel, the viewport's centre for the buttons.
 * @param originY Screen y of the fixed point, in px from the viewport's top edge.
 */
export function zoomAt(
  camera: MapCamera,
  zoom: number,
  originX: number,
  originY: number,
): MapCamera {
  const next = clampZoom(zoom);
  const ratio = next / camera.zoom;
  return {
    x: originX - (originX - camera.x) * ratio,
    y: originY - (originY - camera.y) * ratio,
    zoom: next,
  };
}

/**
 * Frames `content` (the regions' bounding box) with some padding, never enlarging past 100%, and
 * centres it. It does not limit the world: the camera stays free afterwards.
 *
 * The zoom never drops below {@link MIN_ZOOM}: a map too large for it is centred and overflows.
 * A viewport without a size yields {@link MIN_ZOOM}, so callers wait for a real measure first.
 *
 * @param padding Space around the content, in world px (screen px at 100%).
 */
export function fitCamera(content: MapRect, viewport: ViewportSize, padding = 48): MapCamera {
  const zoom = clampZoom(
    Math.min(
      FIT_MAX_ZOOM,
      viewport.width / (content.width + 2 * padding),
      viewport.height / (content.height + 2 * padding),
    ),
  );
  return {
    x: (viewport.width - content.width * zoom) / 2 - content.x * zoom,
    y: (viewport.height - content.height * zoom) / 2 - content.y * zoom,
    zoom,
  };
}

/** Centres the camera on a world point, keeping the zoom. */
export function centreOn(
  camera: MapCamera,
  worldX: number,
  worldY: number,
  viewport: ViewportSize,
): MapCamera {
  return {
    ...camera,
    x: viewport.width / 2 - worldX * camera.zoom,
    y: viewport.height / 2 - worldY * camera.zoom,
  };
}

/**
 * Lets the camera go past the content, but never so far that the map disappears: a share of the
 * viewport (around {@link KEEP_VISIBLE} pixels, more on large screens; all of it when the content
 * is smaller) stays inside the viewport.
 *
 * @returns The camera with `x` and `y` clamped and the zoom untouched. While the viewport has no
 *   width or the content is empty, the camera comes back unchanged.
 */
export function clampCamera(
  camera: MapCamera,
  content: MapRect,
  viewport: ViewportSize,
): MapCamera {
  if (viewport.width === 0 || content.width <= 0) return camera;
  // Content box on screen, relative to the world origin.
  const left = content.x * camera.zoom;
  const top = content.y * camera.zoom;
  const width = content.width * camera.zoom;
  const height = content.height * camera.zoom;
  const keepX = keepVisible(viewport.width, width);
  const keepY = keepVisible(viewport.height, height);
  // The origin may move until only keepX / keepY of the content remain on either side.
  const minX = keepX - left - width;
  const maxX = viewport.width - keepX - left;
  const minY = keepY - top - height;
  const maxY = viewport.height - keepY - top;
  return {
    zoom: camera.zoom,
    x: Math.min(maxX, Math.max(minX, camera.x)),
    y: Math.min(maxY, Math.max(minY, camera.y)),
  };
}

/**
 * The part of the world the viewport shows, in world coordinates: the inverse of the camera
 * transform, which the minimap draws as its frame.
 */
export function visibleWorld(camera: MapCamera, viewport: ViewportSize): MapRect {
  return {
    x: -camera.x / camera.zoom,
    y: -camera.y / camera.zoom,
    width: viewport.width / camera.zoom,
    height: viewport.height / camera.zoom,
  };
}
