import * as THREE from 'three';

/** Visible, indexed vertices in a bone's frame, including the current skinned pose.
 * Geometry boxes include unused vertices after face/hair extraction and cannot be used here.
 */
export function accessorySurfaceBounds(
  model: THREE.Object3D,
  frame: THREE.Object3D,
  include: (name: string) => boolean,
): THREE.Box3 {
  model.updateWorldMatrix(true, false);
  // SkinnedMesh updates bindMatrixInverse in updateMatrixWorld, not in the
  // inherited updateWorldMatrix. The preview's 0.32 scale otherwise applies twice.
  model.updateMatrixWorld(true);
  const inverse = frame.matrixWorld.clone().invert();
  const bounds = new THREE.Box3();
  const vertex = new THREE.Vector3();
  model.traverseVisible(object => {
    if (!(object instanceof THREE.Mesh) || !include(object.name)) return;
    if (object instanceof THREE.SkinnedMesh) object.skeleton.update();
    const geometry = object.geometry as THREE.BufferGeometry;
    const positions = geometry.getAttribute('position');
    if (!positions) return;
    const indices = geometry.getIndex();
    const transform = new THREE.Matrix4().multiplyMatrices(inverse, object.matrixWorld);
    const count = indices?.count ?? positions.count;
    for (let index = 0; index < count; index++) {
      object.getVertexPosition(indices ? indices.getX(index) : index, vertex);
      bounds.expandByPoint(vertex.applyMatrix4(transform));
    }
  });
  return bounds;
}

/** Move towards the back only, keeping the authored height, rotation and grip. */
export function clearBackSurface(
  item: THREE.Object3D,
  frame: THREE.Object3D,
  surface: THREE.Box3,
): void {
  if (surface.isEmpty()) return;
  const front = accessorySurfaceBounds(item, frame, () => true).max.z;
  item.position.z -= Math.max(0, front - surface.min.z + 0.025);
}

/** Fit procedural head items to the equipped head, independently of the torso archetype. */
export function fitHeadAccessory(item: THREE.Object3D, type: string, surface: THREE.Box3): void {
  if (surface.isEmpty()) return;
  const size = surface.getSize(new THREE.Vector3());
  const center = surface.getCenter(new THREE.Vector3());
  if (type === 'propeller_hat') {
    // A snug dome clears the crown even when the mannequin has a nearly flat top,
    // without over-widening on classes with flowing shoulder-length hair.
    const crownX = Math.min(size.x, 1.04);
    const crownZ = Math.min(size.z, 1.04);
    const domeHeight = size.y * 0.36;
    item.scale.set((crownX * 0.59) / 0.57, domeHeight / 0.57, (crownZ * 0.59) / 0.57);
    item.position.set(center.x, surface.max.y + 0.075 - 1.06 * item.scale.y, center.z);
  } else if (type === 'gamer_glasses') {
    // The bridge's rear face is z=0.465 in authored geometry. Scaling about the
    // neck alone pulls it inside the Mannequin's much flatter face.
    item.position.z = Math.max(item.position.z, surface.max.z + 0.025 - 0.465 * item.scale.z);
  } else if (type === 'headphones') {
    item.scale.x = Math.max(item.scale.x, size.x / 1.02);
    item.position.y = Math.max(item.position.y, surface.max.y + 0.035 - 0.965 * item.scale.y);
  } else if (type === 'star_orbit' || type.startsWith('star_orbit_')) {
    // Covers the star's lower point and the orbit's vertical bob, for the whole turn.
    item.position.y = Math.max(item.position.y, surface.max.y + 0.22 - 1.05 * item.scale.y);
  } else if (type === 'skel_helmet' || type === 'skel_mage_hat') {
    // Authored for the bare skeleton skull (~0.87 wide, max.y ~0.925). Only expand
    // for wider/taller human hair, capped so shoulder-length hair does not oversize it.
    const factor = Math.max(1, Math.min(1.22, size.x / 0.92));
    item.scale.multiplyScalar(factor);
    if (surface.max.y > 0.93) {
      item.position.y += (surface.max.y - 0.93) * 0.55;
    }
  } else if (type === 'skel_hood') {
    // skel_hood already carries a 1.15 base scale; only nudge for wide/deep bangs.
    const factor = Math.max(1, Math.min(1.08, size.x / 1.08));
    item.scale.multiplyScalar(factor);
    if (surface.max.z > 0.54) {
      item.position.z += surface.max.z - 0.53;
    }
  }
}
