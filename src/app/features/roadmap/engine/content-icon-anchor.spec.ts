import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { iconAnchorOf } from './content-icon-anchor';

function boxAt(
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshBasicMaterial(),
  );
  mesh.position.set(x, y, z);
  return mesh;
}

describe('iconAnchorOf', () => {
  it('centres on the tall part, not on a low thing at the side of the building', () => {
    // A tower at x = 3 (2 units tall) with a wide, low fence to its left that drags the origin.
    const building = new THREE.Group();
    building.add(boxAt(1, 2, 1, 3, 1), boxAt(4, 0.4, 0.4, -1, 0.2));

    const anchor = iconAnchorOf(building);

    expect(anchor.x).toBeCloseTo(3, 1);
    expect(anchor.y).toBeCloseTo(2, 5);
  });

  it('does not let a lone chimney pull the icon off a wide roof', () => {
    const building = new THREE.Group();
    // A 4-wide block with a 1-wide stack on its left corner that is only just taller.
    building.add(boxAt(4, 1.6, 2, 0, 0.8), boxAt(0.4, 0.5, 0.4, -1.8, 1.85));

    const anchor = iconAnchorOf(building);

    expect(anchor.y).toBeCloseTo(2.1, 5);
    expect(Math.abs(anchor.x)).toBeLessThan(1);
  });

  it('follows the building where it stands in the world', () => {
    const building = new THREE.Group();
    building.add(boxAt(1, 2, 1, 0, 1));
    building.position.set(10, 0.5, -4);

    const anchor = iconAnchorOf(building);

    expect(anchor.x).toBeCloseTo(10, 5);
    expect(anchor.y).toBeCloseTo(2.5, 5);
    expect(anchor.z).toBeCloseTo(-4, 5);
  });
});
