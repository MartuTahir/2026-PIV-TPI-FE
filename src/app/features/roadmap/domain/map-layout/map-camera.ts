import type { MapRect } from './map-layout';

/**
 * The camera over the map world: where the world's origin sits on screen and how much it is
 * scaled. The world never scrolls; only the camera moves (`translate(x, y) scale(zoom)`).
 */
export interface MapCamera {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

export interface ViewportSize {
  readonly width: number;
  readonly height: number;
}

export const MIN_ZOOM = 0.35;
export const MAX_ZOOM = 1.6;
/** «Ajustar» never enlarges past this, so a small map is not blown up. */
export const FIT_MAX_ZOOM = 1;
/** Base of how much content stays on screen when panning past the edges, in screen pixels. */
export const KEEP_VISIBLE = 160;

/** Content kept on screen along one axis: grows with the viewport, never above the content. */
function keepVisible(viewportSide: number, contentSide: number): number {
  return Math.min(
    contentSide,
    Math.max(KEEP_VISIBLE * 0.75, Math.min(viewportSide * 0.2, KEEP_VISIBLE * 2)),
  );
}

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/** Zooms keeping the world point under `(originX, originY)` (screen pixels) where it is. */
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
 */
export function clampCamera(
  camera: MapCamera,
  content: MapRect,
  viewport: ViewportSize,
): MapCamera {
  if (viewport.width === 0 || content.width <= 0) return camera;
  const left = content.x * camera.zoom;
  const top = content.y * camera.zoom;
  const width = content.width * camera.zoom;
  const height = content.height * camera.zoom;
  const keepX = keepVisible(viewport.width, width);
  const keepY = keepVisible(viewport.height, height);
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

/** The part of the world the viewport shows, in world coordinates. */
export function visibleWorld(camera: MapCamera, viewport: ViewportSize): MapRect {
  return {
    x: -camera.x / camera.zoom,
    y: -camera.y / camera.zoom,
    width: viewport.width / camera.zoom,
    height: viewport.height / camera.zoom,
  };
}
