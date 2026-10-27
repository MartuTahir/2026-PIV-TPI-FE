import { describe, expect, it } from 'vitest';

import type { MapRect } from './map-layout';
import {
  FIT_MAX_ZOOM,
  KEEP_VISIBLE,
  MAX_ZOOM,
  MIN_ZOOM,
  centreOn,
  clampCamera,
  clampZoom,
  fitCamera,
  visibleWorld,
  zoomAt,
  type MapCamera,
  type ViewportSize,
} from './map-camera';

/** Where a world point lands on screen under a camera (`translate(x, y) scale(zoom)`). */
function toScreen(camera: MapCamera, worldX: number, worldY: number): { x: number; y: number } {
  return { x: camera.x + worldX * camera.zoom, y: camera.y + worldY * camera.zoom };
}

/** Screen pixels of `content` that stay inside the viewport, per axis. */
function visibleShare(
  camera: MapCamera,
  content: MapRect,
  viewport: ViewportSize,
): { x: number; y: number } {
  const left = camera.x + content.x * camera.zoom;
  const top = camera.y + content.y * camera.zoom;
  const right = left + content.width * camera.zoom;
  const bottom = top + content.height * camera.zoom;
  return {
    x: Math.min(viewport.width, right) - Math.max(0, left),
    y: Math.min(viewport.height, bottom) - Math.max(0, top),
  };
}

/** The documented keep-visible rule: 20% of the viewport side, between 120 and 320 px. */
function expectedKeep(viewportSide: number, contentSide: number): number {
  return Math.min(contentSide, Math.max(120, Math.min(viewportSide * 0.2, 320)));
}

const VIEWPORT: ViewportSize = { width: 1400, height: 800 };

// Camera math of the learning map (layout doc, «Camera math»): one `{x, y, zoom}` drives pan,
// wheel zoom, «Ajustar» and the minimap. These rules decide whether the teacher can lose the map
// off screen, whether zooming jumps away from the cursor and whether «Ajustar» frames the units.
describe('map camera', () => {
  // Rule: wheel zoom keeps the world point under the cursor fixed and respects the zoom limits
  // (editor doc, «Camera and navigation»: MIN_ZOOM 0.35 to MAX_ZOOM 1.6).
  // Given a panned, zoomed-out camera and a cursor at (300, 200)
  // When the teacher zooms to 1.2, past the maximum and below the minimum
  // Then the point under the cursor stays put and the zoom is clamped
  it('zooms keeping the world point under the cursor in place', () => {
    const camera = { x: 40, y: -20, zoom: 0.8 };
    const worldX = (300 - camera.x) / camera.zoom;
    const next = zoomAt(camera, 1.2, 300, 200);

    expect(next.zoom).toBe(1.2);
    expect(worldX * next.zoom + next.x).toBeCloseTo(300);
    expect(zoomAt(camera, 99, 0, 0).zoom).toBe(MAX_ZOOM);
    expect(zoomAt(camera, 0.01, 0, 0).zoom).toBe(MIN_ZOOM);
  });

  // Rule: the cursor anchor holds on both axes even when the requested zoom is clamped, because
  // the ratio uses the clamped zoom (map-camera.ts, zoomAt).
  // Given a camera and a cursor at (612, 377)
  // When the wheel asks for zoom 5 (above MAX_ZOOM)
  // Then the zoom stops at MAX_ZOOM and the world point under the cursor does not move
  it('keeps the cursor anchor on both axes when the requested zoom is clamped', () => {
    const camera = { x: -230, y: 145, zoom: 0.9 };
    const world = { x: (612 - camera.x) / camera.zoom, y: (377 - camera.y) / camera.zoom };
    const next = zoomAt(camera, 5, 612, 377);
    const anchor = toScreen(next, world.x, world.y);

    expect(next.zoom).toBe(MAX_ZOOM);
    expect(anchor.x).toBeCloseTo(612);
    expect(anchor.y).toBeCloseTo(377);
  });

  // Rule: zooming is reversible around the same cursor, so wheel in and out never drifts the map.
  // Given a camera and a fixed cursor
  // When the teacher zooms in to 1.4 and back to the original zoom
  // Then the camera returns to where it started; zooming to the same zoom changes nothing
  it('returns to the same camera after zooming in and back out at one cursor', () => {
    const camera = { x: 120, y: -60, zoom: 0.7 };
    const back = zoomAt(zoomAt(camera, 1.4, 500, 300), camera.zoom, 500, 300);

    expect(back.x).toBeCloseTo(camera.x);
    expect(back.y).toBeCloseTo(camera.y);
    expect(back.zoom).toBeCloseTo(camera.zoom);
    expect(zoomAt(camera, camera.zoom, 999, 999)).toEqual(camera);
  });

  // Rule: every zoom the map accepts is inside [MIN_ZOOM, MAX_ZOOM] (editor doc).
  // Given zoom values below, inside and above the range
  // When they are clamped
  // Then values outside snap to the nearest limit and values inside are untouched
  it('clamps any zoom to the documented range', () => {
    expect(clampZoom(0)).toBe(MIN_ZOOM);
    expect(clampZoom(-3)).toBe(MIN_ZOOM);
    expect(clampZoom(0.8)).toBe(0.8);
    expect(clampZoom(MAX_ZOOM)).toBe(MAX_ZOOM);
    expect(clampZoom(10)).toBe(MAX_ZOOM);
  });

  // Rule: «Ajustar» never enlarges past FIT_MAX_ZOOM and never shrinks below MIN_ZOOM (layout doc).
  // Given a small map and a huge one in a 1400 × 800 viewport
  // When each one is fitted
  // Then the small one stays at 100% and the huge one stops at the minimum zoom
  it('fits the regions without blowing a small map up past the fit limit', () => {
    const small = fitCamera({ x: 40, y: 40, width: 300, height: 120 }, VIEWPORT);
    const big = fitCamera({ x: 40, y: 40, width: 6000, height: 4000 }, VIEWPORT);

    expect(small.zoom).toBe(FIT_MAX_ZOOM);
    expect(big.zoom).toBe(MIN_ZOOM);
    const view = visibleWorld(small, VIEWPORT);
    expect(view.x).toBeLessThan(40);
    expect(view.x + view.width).toBeGreaterThan(340);
  });

  // Rule: «Ajustar» centres the content box (fitCamera doc), whatever zoom it ends at.
  // Given a small, a medium and a huge content box away from the origin
  // When each one is fitted
  // Then the centre of the content lands on the centre of the viewport
  it('centres the content on the viewport at every fit zoom', () => {
    const boxes: MapRect[] = [
      { x: 40, y: 40, width: 300, height: 120 },
      { x: 120, y: 80, width: 2000, height: 1000 },
      { x: 40, y: 40, width: 9000, height: 7000 },
    ];
    for (const content of boxes) {
      const camera = fitCamera(content, VIEWPORT);
      const centre = toScreen(
        camera,
        content.x + content.width / 2,
        content.y + content.height / 2,
      );

      expect(centre.x).toBeCloseTo(VIEWPORT.width / 2);
      expect(centre.y).toBeCloseTo(VIEWPORT.height / 2);
    }
  });

  // Rule: between the limits, the fit frames the whole content with the padding (48 px default).
  // Given a 2000 × 1000 box, larger than the viewport but not past the minimum zoom
  // When it is fitted with the default and with a larger padding
  // Then the whole box is on screen with at least the padding around it, and more padding zooms out
  it('frames the whole content with its padding when the zoom is not clamped', () => {
    const content = { x: 120, y: 80, width: 2000, height: 1000 };
    const camera = fitCamera(content, VIEWPORT);
    const topLeft = toScreen(camera, content.x, content.y);
    const bottomRight = toScreen(camera, content.x + content.width, content.y + content.height);

    expect(camera.zoom).toBeGreaterThan(MIN_ZOOM);
    expect(camera.zoom).toBeLessThan(FIT_MAX_ZOOM);
    // The padding is in world pixels, so on screen it is scaled by the zoom.
    const padding = 48 * camera.zoom - 1e-6;
    expect(topLeft.x).toBeGreaterThanOrEqual(padding);
    expect(topLeft.y).toBeGreaterThanOrEqual(padding);
    expect(VIEWPORT.width - bottomRight.x).toBeGreaterThanOrEqual(padding);
    expect(VIEWPORT.height - bottomRight.y).toBeGreaterThanOrEqual(padding);
    expect(fitCamera(content, VIEWPORT, 200).zoom).toBeLessThan(camera.zoom);
  });

  // Rule: the canvas must wait for a measured viewport before fitting (editor doc: «fitting a
  // zero-height box once produced a 35% zoom»). This pins what happens if it does not wait.
  // Given a viewport that has not been measured yet (0 × 0)
  // When the content is fitted
  // Then the zoom falls to MIN_ZOOM, which is why the canvas guards the initial fit
  it('falls to the minimum zoom when fitting into an unmeasured viewport', () => {
    const camera = fitCamera({ x: 40, y: 40, width: 800, height: 400 }, { width: 0, height: 0 });

    expect(camera.zoom).toBe(MIN_ZOOM);
  });

  // Rule: panning past the edges is allowed, but a viewport-sized share of the content stays
  // visible, larger on large screens (clampCamera doc).
  // Given a camera pushed very far to the bottom right on a large and on a small viewport
  // When it is clamped
  // Then more content stays visible on the large viewport, and the map never leaves the screen
  it('lets the camera go past the content but keeps a viewport-sized share of it visible', () => {
    const content = { x: 0, y: 0, width: 2000, height: 1500 };
    const far = clampCamera({ x: 99999, y: 99999, zoom: 1 }, content, { width: 1600, height: 900 });
    const farSmallScreen = clampCamera({ x: 99999, y: 0, zoom: 1 }, content, {
      width: 700,
      height: 500,
    });

    // On a large viewport more stays visible than on a small one.
    expect(1600 - far.x).toBeGreaterThan(700 - farSmallScreen.x);
    expect(far.x).toBeLessThan(1600);
    expect(far.y).toBeLessThan(900);
  });

  // Rule: whatever the pan direction and zoom, at least keepVisible pixels of content stay on
  // screen per axis: 20% of the side, between 120 and 320 px (layout doc, «Camera math»).
  // Given cameras flung far in every direction, at several zooms and viewport sizes
  // When each one is clamped
  // Then the visible share of the content on each axis is at least the documented amount
  it('always leaves the documented share of the content on screen, in every direction', () => {
    const content = { x: 40, y: 40, width: 3000, height: 2200 };
    const viewports: ViewportSize[] = [
      { width: 500, height: 400 },
      { width: 1000, height: 700 },
      { width: 2400, height: 1400 },
    ];
    const far = [-1e6, -5000, 0, 5000, 1e6];
    for (const viewport of viewports) {
      for (const zoom of [MIN_ZOOM, 0.7, 1, MAX_ZOOM]) {
        for (const x of far) {
          for (const y of far) {
            const camera = clampCamera({ x, y, zoom }, content, viewport);
            const share = visibleShare(camera, content, viewport);
            const keepX = expectedKeep(viewport.width, content.width * zoom);
            const keepY = expectedKeep(viewport.height, content.height * zoom);

            expect(camera.zoom).toBe(zoom);
            expect(share.x).toBeGreaterThanOrEqual(keepX - 1e-6);
            expect(share.y).toBeGreaterThanOrEqual(keepY - 1e-6);
          }
        }
      }
    }
  });

  // Rule: the kept share is bounded: 120 px on small screens, 20% in between, 320 px at most
  // (KEEP_VISIBLE is the 160 px base of that rule).
  // Given a large content box and cameras pushed far to the right
  // When they are clamped on 500, 1000 and 2000 px wide viewports
  // Then exactly 120, 200 and 320 px of content stay visible
  it('keeps 120 px on small screens, 20% of the side in between and 320 px at most', () => {
    const content = { x: 0, y: 0, width: 4000, height: 3000 };
    const shares = [500, 1000, 2000].map(width => {
      const viewport = { width, height: 600 };
      const camera = clampCamera({ x: 1e6, y: 0, zoom: 1 }, content, viewport);
      return visibleShare(camera, content, viewport).x;
    });

    expect(shares).toEqual([KEEP_VISIBLE * 0.75, 200, KEEP_VISIBLE * 2]);
  });

  // Rule: the kept share never exceeds the content, so a small map is kept entirely on screen.
  // Given a 100 × 80 content box at zoom 1
  // When the camera is flung far away in either direction
  // Then the whole box stays inside the viewport
  it('keeps a map smaller than the kept share entirely on screen', () => {
    const content = { x: 40, y: 40, width: 100, height: 80 };
    for (const position of [-1e6, 1e6]) {
      const camera = clampCamera({ x: position, y: position, zoom: 1 }, content, VIEWPORT);
      const share = visibleShare(camera, content, VIEWPORT);

      expect(share.x).toBeCloseTo(content.width);
      expect(share.y).toBeCloseTo(content.height);
    }
  });

  // Rule: clamping only bites past the edges; a camera that already shows the map is untouched,
  // so «Ajustar» followed by setCamera does not shift the view.
  // Given the camera «Ajustar» produced for a content box
  // When it is clamped
  // Then it comes back unchanged
  it('leaves a camera that already shows the content untouched', () => {
    const content = { x: 40, y: 40, width: 2400, height: 1300 };
    const fitted = fitCamera(content, VIEWPORT);

    expect(clampCamera(fitted, content, VIEWPORT)).toEqual(fitted);
  });

  // Rule: before the viewport is measured, or with no content, the clamp has nothing to keep and
  // must not move the camera (map-camera.ts guard).
  // Given a zero-width viewport, and separately an empty content box
  // When a far-away camera is clamped
  // Then the camera is returned as it was
  it('does not clamp before the viewport is measured or when there is no content', () => {
    const camera = { x: 5000, y: -5000, zoom: 1 };

    expect(
      clampCamera(camera, { x: 0, y: 0, width: 800, height: 600 }, { width: 0, height: 0 }),
    ).toBe(camera);
    expect(clampCamera(camera, { x: 0, y: 0, width: 0, height: 0 }, VIEWPORT)).toBe(camera);
  });

  // Rule: the minimap and keyboard focus centre a world point without changing the zoom
  // (layout doc: centreOn).
  // Given a zoomed camera and a world point
  // When the camera is centred on it
  // Then the point lands on the viewport centre and the zoom stays the same
  it('centres a world point on the viewport keeping the zoom', () => {
    const camera = { x: 300, y: -120, zoom: 0.6 };
    const next = centreOn(camera, 1750, 920, VIEWPORT);
    const point = toScreen(next, 1750, 920);

    expect(next.zoom).toBe(0.6);
    expect(point.x).toBeCloseTo(VIEWPORT.width / 2);
    expect(point.y).toBeCloseTo(VIEWPORT.height / 2);
  });

  // Rule: the minimap frame is the world rectangle on screen (layout doc: visibleWorld), so it
  // must be the exact inverse of the camera transform.
  // Given several cameras
  // When the visible world rectangle is computed
  // Then its corners map to the viewport corners and its size scales with 1 / zoom
  it('reports the world rectangle that maps exactly onto the viewport', () => {
    const cameras: MapCamera[] = [
      { x: 0, y: 0, zoom: 1 },
      { x: -420, y: 180, zoom: 0.5 },
      { x: 75, y: -33, zoom: MAX_ZOOM },
    ];
    for (const camera of cameras) {
      const view = visibleWorld(camera, VIEWPORT);
      const topLeft = toScreen(camera, view.x, view.y);
      const bottomRight = toScreen(camera, view.x + view.width, view.y + view.height);

      expect(topLeft.x).toBeCloseTo(0);
      expect(topLeft.y).toBeCloseTo(0);
      expect(bottomRight.x).toBeCloseTo(VIEWPORT.width);
      expect(bottomRight.y).toBeCloseTo(VIEWPORT.height);
      expect(view.width).toBeCloseTo(VIEWPORT.width / camera.zoom);
    }
  });

  // Rule: centring and the minimap frame agree, so clicking the minimap puts its frame around
  // the clicked point.
  // Given a camera centred on a world point
  // When its visible world rectangle is computed
  // Then the rectangle's centre is that world point
  it('centres the minimap frame on the point the camera was centred on', () => {
    const next = centreOn({ x: 0, y: 0, zoom: 0.8 }, 640, 1200, VIEWPORT);
    const view = visibleWorld(next, VIEWPORT);

    expect(view.x + view.width / 2).toBeCloseTo(640);
    expect(view.y + view.height / 2).toBeCloseTo(1200);
  });
});
