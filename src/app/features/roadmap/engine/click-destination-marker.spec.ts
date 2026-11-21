import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ClickDestinationMarker } from './click-destination-marker';

describe('volumetric movement click marker', () => {
  it('has raised faces and red shading while its arrows move inward without shrinking', () => {
    const marker = new ClickDestinationMarker(new THREE.Scene(), () => 0);
    marker.show(3, 5, 0);
    const geometry = marker.mesh.geometry;
    const position = geometry.getAttribute('position');
    const heights = Array.from({ length: position.count }, (_, i) => position.getY(i));
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.1);
    expect(geometry.getAttribute('normal')).toBeDefined();
    const material = marker.mesh.material[0];
    expect(material).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(material.color.r).toBeGreaterThan(material.color.g * 3);
    expect(material.color.r).toBeGreaterThan(material.color.b * 3);

    const count = geometry.groups[0].count / 4;
    const extent = (): { width: number; distance: number } => {
      const xs = Array.from({ length: count }, (_, i) => position.getX(i));
      const zs = Array.from({ length: count }, (_, i) => position.getZ(i));
      return {
        width: Math.max(...xs) - Math.min(...xs),
        distance: zs.reduce((a, b) => a + b, 0) / count,
      };
    };
    const before = extent();
    marker.update(0.35, true);
    const after = extent();
    expect(after.distance).toBeLessThan(before.distance - 0.1);
    expect(after.width).toBeCloseTo(before.width);
    marker.dispose();
  });

  it('rests above sloped ground and remains fixed with reduced motion before expiring', () => {
    const ground = (x: number, z: number): number => 2 + x * 0.2 + z * 0.1;
    const scene = new THREE.Scene();
    const marker = new ClickDestinationMarker(scene, ground);
    marker.show(3, 5, 10);
    const position = marker.mesh.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++)
      expect(position.getY(i)).toBeGreaterThan(ground(3 + position.getX(i), 5 + position.getZ(i)));
    const initial = position.array.slice();
    marker.update(10.3, false);
    expect(position.array).toEqual(initial);
    marker.update(11, false);
    expect(marker.mesh.visible).toBe(false);
    marker.show(4, 6, 12);
    expect(scene.children).toEqual([marker.mesh]);
    const dispose = marker.mesh.geometry.dispose.bind(marker.mesh.geometry);
    let disposals = 0;
    marker.mesh.geometry.dispose = (): void => {
      disposals++;
      dispose();
    };
    marker.dispose();
    marker.dispose();
    expect(disposals).toBe(1);
    expect(scene.children).toHaveLength(0);
  });
});
