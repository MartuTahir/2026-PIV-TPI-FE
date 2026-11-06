import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

import { PLATE_NAME, PLATE_WRITER } from '../item-viewer-3d/item-stage';
import type { PlateWriter, StageTheme } from '../item-viewer-3d/item-stage';
import { buildBackpackModel } from './backpack-model';

const theme: StageTheme = {
  color: () => new THREE.Color(0.2, 0.4, 0.8),
  font: () => 'sans-serif',
};

/** A 2D context that records the texts drawn on it; jsdom has no canvas of its own. */
function recordTexts(): string[] {
  const texts: string[] = [];
  const context = {
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    fillText: (text: string): void => {
      texts.push(text);
    },
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as ReturnType<HTMLCanvasElement['getContext']>,
  );
  return texts;
}

function plateOf(
  model: THREE.Object3D,
): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const plate = model.getObjectByName(PLATE_NAME);
  expect(plate).toBeInstanceOf(THREE.Mesh);
  return plate as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
}

describe('buildBackpackModel', () => {
  afterEach(() => vi.restoreAllMocks());

  it('starts the plate with the course emblem', () => {
    const texts = recordTexts();

    buildBackpackModel({ emblemText: 'PR' }, theme);

    expect(texts).toEqual(['PR']);
  });

  it('writes another text on the same plate, in place, without a new model', () => {
    const texts = recordTexts();
    const model = buildBackpackModel({ emblemText: 'PR' }, theme);
    const plate = plateOf(model);
    const texture = plate.material.map;
    const version = texture?.version ?? 0;

    (plate.userData[PLATE_WRITER] as PlateWriter)('3');

    expect(texts).toEqual(['PR', '3']);
    // Same texture, marked for upload: the next frame shows the new text.
    expect(plate.material.map).toBe(texture);
    expect(texture?.version).toBeGreaterThan(version);
  });
});
