import * as THREE from 'three';

/**
 * The portal to a zone (subsection, HU-58): two stone pillars and a glowing ring with a swirling
 * core. The same one stands on a zone's island in the archipelago and inside its unit's island, so
 * the student recognizes it in both places. Procedural: no extra 3D asset.
 */

/** What a zone's portal shows: open, locked (its rules are not met) or complete. */
export type PortalState = 'open' | 'locked' | 'complete';

/** Glow of the portal by state. */
const PORTAL_COLORS: Record<PortalState, { ring: number; core: number }> = {
  open: { ring: 0xa78bfa, core: 0x7c3aed },
  locked: { ring: 0xdc2626, core: 0x374151 },
  complete: { ring: 0x4ade80, core: 0x16a34a },
};

/** A portal built: what is added to the scene, and its core to turn every frame. */
export interface ZonePortal {
  readonly group: THREE.Group;
  readonly core: THREE.Mesh;
}

/**
 * Builds a portal standing on y = 0 of its group, its face toward local +z.
 * @param state open, locked (a bar across it) or complete
 */
export function buildPortal(state: PortalState): ZonePortal {
  const colors = PORTAL_COLORS[state];
  const group = new THREE.Group();
  group.name = 'zone-portal';
  const stone = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    roughness: 0.85,
    flatShading: true,
  });
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.7, 0.28), stone);
    pillar.position.set(side * 0.92, 0.85, 0);
    group.add(pillar);
  }
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.8, 0.11, 10, 36),
    new THREE.MeshStandardMaterial({
      color: colors.ring,
      emissive: colors.ring,
      emissiveIntensity: state === 'locked' ? 0.4 : 0.9,
      roughness: 0.4,
    }),
  );
  ring.position.y = 1.0;
  group.add(ring);
  const core = new THREE.Mesh(
    new THREE.CircleGeometry(0.7, 6),
    new THREE.MeshBasicMaterial({
      color: colors.core,
      transparent: true,
      opacity: state === 'locked' ? 0.55 : 0.8,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  core.position.y = 1.0;
  group.add(core);
  if (state === 'locked') {
    // A locked zone: a bar across the portal, like a closed gate
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.14, 0.14),
      new THREE.MeshStandardMaterial({ color: PORTAL_COLORS.locked.ring, roughness: 0.6 }),
    );
    bar.name = 'zone-portal-bar';
    bar.position.y = 1.0;
    bar.rotation.z = Math.PI / 6;
    group.add(bar);
  }
  group.traverse(object => {
    object.castShadow = object !== core;
    object.receiveShadow = true;
  });
  return { group, core };
}

/**
 * A name tag floating over a portal, always facing the camera.
 * @param text the zone's name
 */
export function portalLabel(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(30, 27, 75, 0.82)';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#ede9fe';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let px = 56;
    ctx.font = `bold ${px}px sans-serif`;
    while (px > 24 && ctx.measureText(text).width > 480) {
      px -= 2;
      ctx.font = `bold ${px}px sans-serif`;
    }
    ctx.fillText(text, 256, 64);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  sprite.name = 'zone-portal-label';
  sprite.scale.set(2.4, 0.6, 1);
  return sprite;
}
