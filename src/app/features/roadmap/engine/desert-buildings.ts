import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DESERT_KIT } from '../domain/world-gen/desert-kit';

const SCALES: Record<string, number> = {
  [DESERT_KIT.annex]: 0.28,
  [DESERT_KIT.tower]: 0.32,
  [DESERT_KIT.castle]: 0.45,
};

export const isDesertBuilding = (model: string): boolean => model in SCALES;

export function fitDesertBuilding(group: THREE.Group, model: string): void {
  const scale = SCALES[model];
  if (!scale) return;
  const spot = group.position.clone();
  group.scale.multiplyScalar(scale);
  group.rotation.y += Math.PI;
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const center = box.getCenter(new THREE.Vector3());
  group.position.x += spot.x - center.x;
  group.position.z += spot.z - center.z;
  group.position.y += spot.y + 0.02 - box.min.y;
}

/** Static, untextured western buildings only. Bake colour into vertices, retaining PBR shading. */
export function batchDesertBuilding(group: THREE.Group): void {
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert();
  const batches = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]>();
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh) || object instanceof THREE.SkinnedMesh) return;
    const mesh = object as THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
    const material = mesh.material;
    if (!(material instanceof THREE.MeshStandardMaterial) || material.map || material.transparent)
      return;
    const profile: Partial<ReturnType<THREE.Material['toJSON']>> = material.toJSON();
    delete profile.uuid;
    delete profile.name;
    delete profile.color;
    const key = JSON.stringify(profile);
    const meshes = batches.get(key) ?? [];
    meshes.push(object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>);
    batches.set(key, meshes);
  });
  for (const meshes of batches.values()) {
    const copies = meshes.map(mesh => {
      const geometry = mesh.geometry
        .clone()
        .applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));
      const count = geometry.getAttribute('position').count;
      const colours = new Float32Array(count * 3);
      const previous = geometry.getAttribute('color');
      for (let i = 0; i < count; i++) {
        colours[i * 3] = mesh.material.color.r * (previous?.getX(i) ?? 1);
        colours[i * 3 + 1] = mesh.material.color.g * (previous?.getY(i) ?? 1);
        colours[i * 3 + 2] = mesh.material.color.b * (previous?.getZ(i) ?? 1);
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      return geometry;
    });
    const merged = mergeGeometries(copies, false);
    copies.forEach(copy => copy.dispose());
    if (!merged) continue;
    const material = meshes[0].material.clone();
    material.color.set(0xffffff);
    material.vertexColors = true;
    const combined = new THREE.Mesh(merged, material);
    combined.name = 'western-building-batch';
    meshes.forEach(mesh => mesh.removeFromParent());
    group.add(combined);
  }
}
