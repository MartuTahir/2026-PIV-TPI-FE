import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import {
  TOWER_MARK_COLORS,
  TOWER_MARK_MODELS_BY_STATE,
  createTowerMark,
  fitProp,
  footprintOutline,
  tintTower,
  type TowerMarkModels,
  type TowerMarkState,
} from './tower-state-marks';

const box = (w: number, h: number, d: number): THREE.Mesh =>
  new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color: 0x884422 }),
  );

function modelsFor(state: TowerMarkState): TowerMarkModels {
  const models: TowerMarkModels = {};
  for (const key of TOWER_MARK_MODELS_BY_STATE[state]) {
    models[key] = box(1, 2, 3);
  }
  return models;
}

const STILL = {
  unit: 1,
  signHeight: 4,
  animate: false,
  reducedMotion: true,
  clearance: 0,
  outline: null,
} as const;

/** The floating symbol is the last child: props go first. */
const signOf = (mark: { group: THREE.Group }): THREE.Group =>
  mark.group.children[mark.group.children.length - 1] as THREE.Group;

describe('tower state marks', () => {
  it('fits a model to the requested height and rests it on the ground', () => {
    const fitted = fitProp(box(2, 4, 2), { h: 2 });
    const bounds = new THREE.Box3().setFromObject(fitted);
    expect(bounds.min.y).toBeCloseTo(0);
    expect(bounds.max.y).toBeCloseTo(2);
  });

  it('draws the passed mark with the planted flag and a green check, and no ring', () => {
    const mark = createTowerMark('passed', modelsFor('passed'), STILL);
    expect(mark.state).toBe('passed');
    // flag and the floating symbol: nothing lies flat on the ground around the node
    expect(mark.group.children).toHaveLength(2);
    const part = signOf(mark).children[0] as THREE.Mesh;
    expect((part.material as THREE.MeshStandardMaterial).color.getHex()).toBe(
      TOWER_MARK_COLORS.passed,
    );
    mark.dispose();
  });

  it('draws the failed mark with the fallen flag, the cross, the rocks and a red arrow', () => {
    const mark = createTowerMark('failed', modelsFor('failed'), STILL);
    // four props and the floating symbol
    expect(mark.group.children).toHaveLength(5);
    const part = signOf(mark).children[0] as THREE.Mesh;
    expect((part.material as THREE.MeshStandardMaterial).color.getHex()).toBe(
      TOWER_MARK_COLORS.failed,
    );
    // the flag lies on the ground instead of standing
    expect(mark.group.children[0].rotation.z).toBeLessThan(-1);
    mark.dispose();
  });

  it('keeps every prop of a tower close to it', () => {
    const mark = createTowerMark('failed', modelsFor('failed'), STILL);
    mark.group.updateMatrixWorld(true);
    for (const prop of mark.group.children.slice(1, 4)) {
      const bounds = new THREE.Box3().setFromObject(prop);
      const reach = Math.max(
        Math.hypot(bounds.min.x, bounds.min.z),
        Math.hypot(bounds.max.x, bounds.max.z),
      );
      expect(reach).toBeLessThanOrEqual(2.2 * 1.45);
    }
    mark.dispose();
  });

  it('still shows the symbol when a model could not be loaded', () => {
    const mark = createTowerMark('failed', {}, STILL);
    expect(mark.group.children).toHaveLength(1);
    mark.dispose();
  });

  it('plays the entrance and ends in the final pose', () => {
    const mark = createTowerMark('passed', modelsFor('passed'), {
      unit: 1,
      signHeight: 4,
      animate: true,
      reducedMotion: false,
      clearance: 0,
      outline: null,
    });
    const flag = mark.group.children[0];
    mark.update(10);
    expect(flag.position.y).toBeGreaterThan(1); // still falling in
    mark.update(10.5);
    mark.update(13);
    expect(flag.position.y).toBe(0);
    mark.dispose();
  });

  it('does not move anything with reduced motion', () => {
    const mark = createTowerMark('passed', modelsFor('passed'), {
      unit: 1,
      signHeight: 4,
      animate: true,
      reducedMotion: true,
      clearance: 0,
      outline: null,
    });
    const sign = signOf(mark);
    mark.update(1);
    mark.update(2);
    expect(sign.rotation.y).toBe(0);
    expect(sign.position.y).toBe(4);
    mark.dispose();
  });

  it('keeps the props of a content node clear of the building', () => {
    const mark = createTowerMark('passed', modelsFor('passed'), { ...STILL, clearance: 3 });
    const flag = mark.group.children[0];
    expect(Math.hypot(flag.position.x, flag.position.z)).toBeGreaterThanOrEqual(3);
    mark.dispose();
  });

  it('follows the silhouette of the base, in the frame of the mark', () => {
    const wall = box(4, 2, 1);
    wall.updateMatrixWorld(true);
    const flat = footprintOutline(wall, { x: 0, z: 0 }, 0, 1, 99);
    expect(flat).not.toBeNull();
    const xs = flat!.points.map(p => p.x);
    const zs = flat!.points.map(p => p.z);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(Math.max(...zs) - Math.min(...zs));

    // the same wall seen from a mark rotated a quarter turn lies along the other axis
    const turned = footprintOutline(wall, { x: 0, z: 0 }, Math.PI / 2, 1, 99);
    const txs = turned!.points.map(p => p.x);
    const tzs = turned!.points.map(p => p.z);
    expect(Math.max(...tzs) - Math.min(...tzs)).toBeGreaterThan(
      Math.max(...txs) - Math.min(...txs),
    );
  });

  it('never lets a halo go past the radius it was given', () => {
    const wide = box(6, 2, 6);
    wide.updateMatrixWorld(true);
    const outline = footprintOutline(wide, { x: 0, z: 0 }, 0, 1, 2);
    expect(outline!.radius).toBeLessThanOrEqual(2 + 1e-6);
    for (const p of outline!.points) expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(2 + 1e-6);
  });

  it('has nothing to follow in a model without geometry', () => {
    expect(footprintOutline(new THREE.Group(), { x: 0, z: 0 }, 0, 1, 2)).toBeNull();
  });

  it('draws the halo in the color of the result when given a loop', () => {
    const tower = box(2, 4, 2);
    tower.updateMatrixWorld(true);
    const outline = footprintOutline(tower, { x: 0, z: 0 }, 0, 1, 5);
    const mark = createTowerMark('failed', {}, { ...STILL, outline: outline!.points });
    const halo = mark.group.children[0];
    expect(halo.children).toHaveLength(2); // band and fill
    const band = halo.children[0] as THREE.Mesh;
    expect((band.material as THREE.MeshStandardMaterial).color.getHex()).toBe(
      TOWER_MARK_COLORS.failed,
    );
    mark.dispose();
  });

  it('darkens a tower with its own materials and restores them', () => {
    const shared = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const tower = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), shared);
    const other = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), shared);

    tintTower(tower, true);
    expect(tower.material.color.getHex()).not.toBe(0xffffff);
    expect(tower.material).not.toBe(shared);
    expect(shared.color.getHex()).toBe(0xffffff);
    expect(other.material).toBe(shared);

    tintTower(tower, false);
    expect(tower.material.color.getHex()).toBe(0xffffff);
  });
});
