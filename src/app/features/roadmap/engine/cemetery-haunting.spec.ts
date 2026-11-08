import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildCemeteryHaunting } from './cemetery-haunting';

describe('Cemetery haunting', () => {
  it('animates localized spirits and fog, freezes hidden/reduced scenes, and releases instance buffers', () => {
    const haunting = buildCemeteryHaunting(
      [
        { x: 3, z: 4, yaw: 0 },
        { x: 8, z: 7, yaw: 1 },
      ],
      0,
      0,
      40,
    );
    const spirits = haunting.group.getObjectByName('cemetery-spirits') as THREE.InstancedMesh;
    expect(spirits).toBeInstanceOf(THREE.InstancedMesh);
    const fog = haunting.group.getObjectByName('cemetery-ground-fog') as THREE.InstancedMesh<
      THREE.BufferGeometry,
      THREE.ShaderMaterial
    >;
    expect(spirits.count).toBe(2);
    const start = Array.from(spirits.instanceMatrix.array);
    haunting.update(0.1);
    expect(Array.from(spirits.instanceMatrix.array)).not.toEqual(start);
    const moved = Array.from(spirits.instanceMatrix.array);
    const time = fog.material.uniforms['uTime'].value as number;
    haunting.update(1, true);
    expect(Array.from(spirits.instanceMatrix.array)).toEqual(moved);
    expect(fog.material.uniforms['uTime'].value).toBe(time);
    haunting.group.visible = false;
    haunting.update(1);
    expect(Array.from(spirits.instanceMatrix.array)).toEqual(moved);
    const release = vi.fn();
    spirits.addEventListener('dispose', release);
    haunting.dispose();
    haunting.dispose();
    expect(release).toHaveBeenCalledTimes(1);
    expect(haunting.group.children).toHaveLength(0);
  });
});
