import * as THREE from 'three';

/** Visible, indexed vertices in a bone's frame, including the current skinned pose.
 * Geometry boxes include unused vertices after face/hair extraction and cannot be used here.
 */
export function accessorySurfaceBounds(
  model: THREE.Object3D,
  frame: THREE.Object3D,
  include: (name: string) => boolean,
  filter?: (point: THREE.Vector3) => boolean,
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
      vertex.applyMatrix4(transform);
      if (!filter || filter(vertex)) {
        bounds.expandByPoint(vertex);
      }
    }
  });
  return bounds;
}

/** Measure the upper/mid-back torso surface in chest-bone space, ignoring hip/tunic flare. */
export function upperBackSurfaceBounds(
  model: THREE.Object3D,
  chestBone: THREE.Object3D,
): THREE.Box3 {
  const band = accessorySurfaceBounds(
    model,
    chestBone,
    name => name.endsWith('_Body'),
    p => p.y >= -0.1 && p.y <= 0.28 && Math.abs(p.x) <= 0.26,
  );
  return band.isEmpty()
    ? accessorySurfaceBounds(model, chestBone, name => name.endsWith('_Body'))
    : band;
}

/** Move towards the back only, keeping the authored height, rotation and grip. */
export function clearBackSurface(
  item: THREE.Object3D,
  frame: THREE.Object3D,
  surface: THREE.Box3,
  type?: string,
): void {
  if (surface.isEmpty()) return;
  if (type === 'backpack') {
    // Backpack straps loop forward to wrap over the shoulders; only seat the main
    // pack body (authored front face z=0.05) flush against the upper back.
    const packBodyFront = item.position.z + 0.05 * item.scale.z;
    item.position.z -= Math.max(0, packBodyFront - (surface.min.z + 0.01));
    return;
  }
  if (type === 'cape') {
    // Keep the shoulder brooches seated on the upper back while clearing the cloth
    // (authored top cloth edge is at local z=0) behind the torso surface.
    const clothFront = item.position.z;
    item.position.z -= Math.max(0, clothFront - (surface.min.z - 0.015));
    return;
  }
  const contact = accessorySurfaceBounds(
    item,
    frame,
    () => true,
    p => p.y >= -0.25 && p.y <= 0.35 && Math.abs(p.x) <= 0.3,
  );
  const front = (
    contact.isEmpty() ? accessorySurfaceBounds(item, frame, () => true) : contact
  ).max.z;
  item.position.z -= Math.max(0, front - surface.min.z + 0.008);
}

/** Fit procedural head items to the equipped head, independently of the torso archetype. */
export function fitHeadAccessory(
  item: THREE.Object3D,
  type: string,
  surface: THREE.Box3,
  faceSurface?: THREE.Box3,
): void {
  if (surface.isEmpty()) return;
  const size = surface.getSize(new THREE.Vector3());
  const center = surface.getCenter(new THREE.Vector3());
  if (type === 'halo') {
    // Float the halo cleanly above the crown/hair with a subtle gap.
    item.position.set(center.x, surface.max.y + 0.16 - 1.12 * item.scale.y, center.z);
  } else if (type === 'gamer_glasses') {
    // The bridge's rear face is z=0.465 in authored geometry. Fit against the eye-level
    // lens band (excluding hair/pompadours and the nose tip) so glasses rest snugly on the face.
    const face = faceSurface && !faceSurface.isEmpty() ? faceSurface : surface;
    item.position.z = Math.max(-0.03, face.max.z + 0.015 - 0.465 * item.scale.z);
  } else if (type === 'headphones') {
    item.scale.x = Math.max(item.scale.x, size.x / 1.02);
    // Keep earcups aligned with the ears and the mic near the mouth; elongate only
    // the headband arch (children 0 & 1, anchored at local y=0.40) to clear tall hair.
    if (size.x > 0.95) {
      item.position.y = -0.05;
    }
    const neededArchHeight = (surface.max.y + 0.035 - item.position.y) / item.scale.y - 0.4;
    const archScaleY = Math.max(1, neededArchHeight / 0.565);
    if (item.children[0]) item.children[0].scale.y = archScaleY;
    if (item.children[1]) item.children[1].scale.y = archScaleY;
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
