import { describe, expect, it } from 'vitest';

import {
  FIT_MAX_ZOOM,
  MAX_ZOOM,
  MIN_ZOOM,
  clampCamera,
  fitCamera,
  visibleWorld,
  zoomAt,
} from './map-camera';

describe('map camera', () => {
  it('zooms keeping the world point under the cursor in place', () => {
    const camera = { x: 40, y: -20, zoom: 0.8 };
    const worldX = (300 - camera.x) / camera.zoom;
    const next = zoomAt(camera, 1.2, 300, 200);

    expect(next.zoom).toBe(1.2);
    expect(worldX * next.zoom + next.x).toBeCloseTo(300);
    expect(zoomAt(camera, 99, 0, 0).zoom).toBe(MAX_ZOOM);
    expect(zoomAt(camera, 0.01, 0, 0).zoom).toBe(MIN_ZOOM);
  });

  it('fits the regions without blowing a small map up past the fit limit', () => {
    const small = fitCamera(
      { x: 40, y: 40, width: 300, height: 120 },
      { width: 1400, height: 800 },
    );
    const big = fitCamera(
      { x: 40, y: 40, width: 6000, height: 4000 },
      { width: 1400, height: 800 },
    );

    expect(small.zoom).toBe(FIT_MAX_ZOOM);
    expect(big.zoom).toBe(MIN_ZOOM);
    const view = visibleWorld(small, { width: 1400, height: 800 });
    expect(view.x).toBeLessThan(40);
    expect(view.x + view.width).toBeGreaterThan(340);
  });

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
});
