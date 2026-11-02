import * as THREE from 'three';

import type { IconKey } from '../../data-access/roadmap/roadmap.models';

/**
 * What the 3D renderer can draw: the catalog a teacher picks from, plus the icons the world
 * derives from a state (`recovery-heart`). The second ones are never stored: the backend has no
 * name for them, so they are only a way to show a policy the node already carries.
 */
export type RoadmapIconKey = IconKey | 'recovery-heart';

// Real 3D geometries for the challenge icon catalog (HU-43, P-15) — simple, chunky primitives,
// not pixel art, to match the roadmap's 3D worlds (see engine/world-3d.service.ts). `three` is
// already a project dependency; no new assets or packages.
//
// buildIconObject() returns each icon in its own "neutral" pose — built once, with no
// consumer-specific camera logic baked in — so it can be reused as-is by the 3D map (CA2,
// not yet assigned) later, not just by the picker (T-43.3) in icon-3d.component.ts. Some
// shapes are built flat or face-first (star, lightning, medal, key, skull) and look askew
// unless something turns them toward whoever is looking; orientIconForCamera() is that
// turn, applied by a consumer that wants the icon to face a fixed camera (the picker does;
// a map that keeps icons fixed in world space, or billboards them its own way, would skip it).

const STEEL = 0xcbd5e1;
const GOLD = 0xd4a017;
const WOOD = 0x92400e;
const RUBY = 0xdc2626;
const SAPPHIRE = 0x7dd3fc;
const AMBER = 0xfacc15;
const PARCHMENT = 0xfaf0d7;
const COVER = 0x6b3f20;
const BONE = 0xe8e2d0;
const SOCKET = 0x1c1917;
const SACK = 0xc2884f;
const NAVY = 0x1e3a8a;
const FOREST = 0x166534;

/** Camera position the picker renders from (icon-3d.component.ts) — single source of truth. */
export const ICON_CAMERA_POSITION = new THREE.Vector3(0.85, 0.72, 1.05);

/** Icons built flat or face-first, which need {@link orientIconForCamera} to not look askew. */
const NEEDS_CAMERA_FACING: ReadonlySet<RoadmapIconKey> = new Set([
  'generic_star',
  'generic_lightning',
  'generic_medal',
  'generic_key',
  'generic_skull',
  'recovery-heart',
]);

/**
 * Turns a flat/face-first icon toward a camera position — opt-in, not part of
 * {@link buildIconObject}, so a non-picker consumer (e.g. the 3D map) can leave the icon
 * fixed in world space instead. No-op for icons that don't need it (see {@link NEEDS_CAMERA_FACING}).
 */
export function orientIconForCamera<T extends THREE.Object3D>(
  iconKey: RoadmapIconKey,
  object: T,
  cameraPosition: THREE.Vector3,
): T {
  if (NEEDS_CAMERA_FACING.has(iconKey)) {
    object.lookAt(cameraPosition.clone().normalize().multiplyScalar(10));
  }
  return object;
}

function starShape(): THREE.Shape {
  const shape = new THREE.Shape();
  const points = 5;
  const outerRadius = 0.5;
  const innerRadius = 0.2;
  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function lightningShape(): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(0.06, 0.5);
  shape.lineTo(-0.3, 0.04);
  shape.lineTo(-0.06, 0.04);
  shape.lineTo(-0.18, -0.5);
  shape.lineTo(0.3, -0.02);
  shape.lineTo(0.04, -0.02);
  shape.closePath();
  return shape;
}

/** Heart of the recovery node: the challenge that gives a life back, never a teacher's choice. */
function heartShape(): THREE.Shape {
  const shape = new THREE.Shape();
  const top = 0.34;
  const side = 0.52;
  shape.moveTo(0, -0.5);
  shape.bezierCurveTo(-side, -0.06, -side, top, -0.26, top);
  shape.bezierCurveTo(-0.1, top, 0, 0.2, 0, 0.06);
  shape.bezierCurveTo(0, 0.2, 0.1, top, 0.26, top);
  shape.bezierCurveTo(side, top, side, -0.06, 0, -0.5);
  return shape;
}

function extrudedFlat(shape: THREE.Shape, color: number): THREE.Mesh {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    bevelSegments: 2,
  });
  geometry.center();
  const material = new THREE.MeshStandardMaterial({ color, metalness: 0.25, roughness: 0.35 });
  return new THREE.Mesh(geometry, material);
}

/** Chunky cut-gem silhouette (wide hexagonal crown + short pavilion) — badge-style, not thin. */
function gem(): THREE.Group {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    color: SAPPHIRE,
    metalness: 0.25,
    roughness: 0.12,
  });

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.4, 0.18, 6), material);
  crown.position.y = 0.13;
  group.add(crown);

  const pavilion = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.32, 6), material);
  pavilion.rotation.x = Math.PI;
  pavilion.position.y = -0.14;
  group.add(pavilion);

  return group;
}

function sword(): THREE.Group {
  const group = new THREE.Group();
  const bladeMat = new THREE.MeshStandardMaterial({
    color: STEEL,
    metalness: 0.7,
    roughness: 0.25,
  });
  const hiltMat = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.6 });
  const goldMat = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.5, roughness: 0.3 });

  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 0.02), bladeMat);
  blade.position.y = 0.25;
  group.add(blade);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.06, 0.06), goldMat);
  guard.position.y = -0.12;
  group.add(guard);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 8), hiltMat);
  grip.position.y = -0.26;
  group.add(grip);

  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), goldMat);
  pommel.position.y = -0.4;
  group.add(pommel);

  group.rotation.z = -0.5;
  return group;
}

/**
 * Closed spellbook: leather cover with a gem plate and four corner clasps, page edges
 * visible on the fore-edge and bottom — modeled after a classic RPG tome icon.
 */
function book(): THREE.Group {
  const group = new THREE.Group();
  const coverMat = new THREE.MeshStandardMaterial({ color: COVER, roughness: 0.5 });
  const pageMat = new THREE.MeshStandardMaterial({ color: PARCHMENT, roughness: 0.85 });
  const trimMat = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.5, roughness: 0.3 });
  const gemMat = new THREE.MeshStandardMaterial({ color: RUBY, metalness: 0.2, roughness: 0.15 });
  const rivetMat = new THREE.MeshStandardMaterial({
    color: STEEL,
    metalness: 0.6,
    roughness: 0.35,
  });

  const width = 0.42;
  const height = 0.5;
  const depth = 0.17;

  // BoxGeometry face material order: [+x, -x, +y, -y, +z, -z]; pages show on the right edge
  // (fore-edge) and the top, cover everywhere else — front (+z) carries the gem and clasps,
  // tilted enough (see rotation below) that the front cover, top page edge and right page
  // edge are all visible at once instead of just a flat front-on cover.
  const materials = [pageMat, coverMat, pageMat, coverMat, coverMat, coverMat];
  const cover = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), materials);
  group.add(cover);

  const spine = new THREE.Mesh(
    new THREE.CylinderGeometry(depth / 2, depth / 2, height, 12),
    coverMat,
  );
  spine.position.x = -width / 2;
  group.add(spine);

  const gemSocket = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 8), trimMat);
  gemSocket.rotation.x = Math.PI / 2;
  gemSocket.position.set(0, 0.03, depth / 2 + 0.005);
  group.add(gemSocket);

  const gem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 8), gemMat);
  gem.rotation.x = Math.PI / 2;
  gem.position.set(0, 0.03, depth / 2 + 0.02);
  group.add(gem);

  const clampGeometry = new THREE.BoxGeometry(0.15, 0.1, 0.03);
  const rivetGeometry = new THREE.SphereGeometry(0.014, 8, 8);
  const corners: [number, number][] = [
    [-width / 2 + 0.1, height / 2 - 0.09],
    [width / 2 - 0.1, height / 2 - 0.09],
    [-width / 2 + 0.1, -height / 2 + 0.09],
    [width / 2 - 0.1, -height / 2 + 0.09],
  ];
  for (const [cx, cy] of corners) {
    const clamp = new THREE.Mesh(clampGeometry, trimMat);
    clamp.position.set(cx, cy, depth / 2 + 0.015);
    group.add(clamp);

    const rivet = new THREE.Mesh(rivetGeometry, rivetMat);
    rivet.position.set(cx, cy, depth / 2 + 0.032);
    group.add(rivet);
  }

  group.rotation.x = -0.15;
  group.rotation.y = 0.55;
  return group;
}

/** Bigger, thicker coin with short wide ribbons — badge-style, faces the camera as one piece. */
function medal(): THREE.Group {
  const group = new THREE.Group();
  const ribbonMat = new THREE.MeshStandardMaterial({ color: RUBY, roughness: 0.6 });
  const rimMat = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.6, roughness: 0.25 });
  const centerMat = new THREE.MeshStandardMaterial({
    color: RUBY,
    metalness: 0.2,
    roughness: 0.3,
  });

  const ribbonLeft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.05), ribbonMat);
  ribbonLeft.position.set(-0.09, 0.32, 0);
  ribbonLeft.rotation.z = 0.25;
  group.add(ribbonLeft);

  const ribbonRight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.05), ribbonMat);
  ribbonRight.position.set(0.09, 0.32, 0);
  ribbonRight.rotation.z = -0.25;
  group.add(ribbonRight);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 24), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.08;
  group.add(rim);

  const center = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 24), centerMat);
  center.rotation.x = Math.PI / 2;
  center.position.y = -0.08;
  group.add(center);

  return group;
}

/** Classic key: round bow, thick shaft, stepped teeth — modeled after a real key silhouette. */
function key(): THREE.Group {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.35, roughness: 0.3 });

  const head = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.075, 12, 24), material);
  head.scale.set(1.1, 1, 1);
  head.position.set(-0.28, 0, 0);
  group.add(head);

  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.09), material);
  shaft.position.set(0.09, 0, 0);
  group.add(shaft);

  const teeth: [number, number][] = [
    [0.14, 0.2],
    [0.21, 0.12],
    [0.28, 0.17],
  ];
  for (const [x, h] of teeth) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, 0.09), material);
    tooth.position.set(x, -h / 2, 0);
    group.add(tooth);
  }

  return group;
}

function skull(): THREE.Group {
  const group = new THREE.Group();
  const boneMat = new THREE.MeshStandardMaterial({ color: BONE, roughness: 0.5 });
  const socketMat = new THREE.MeshStandardMaterial({ color: SOCKET, roughness: 0.4 });

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 16), boneMat);
  cranium.scale.set(1, 0.95, 0.9);
  cranium.position.y = 0.1;
  group.add(cranium);

  const cheekLeft = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), boneMat);
  cheekLeft.position.set(-0.18, -0.06, 0.12);
  group.add(cheekLeft);
  const cheekRight = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), boneMat);
  cheekRight.position.set(0.18, -0.06, 0.12);
  group.add(cheekRight);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.2), boneMat);
  jaw.position.y = -0.24;
  group.add(jaw);

  const eyeGeometry = new THREE.SphereGeometry(0.085, 12, 12);
  const leftEye = new THREE.Mesh(eyeGeometry, socketMat);
  leftEye.position.set(-0.12, 0.1, 0.24);
  group.add(leftEye);
  const rightEye = new THREE.Mesh(eyeGeometry, socketMat);
  rightEye.position.set(0.12, 0.1, 0.24);
  group.add(rightEye);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 6), socketMat);
  nose.position.set(0, -0.04, 0.27);
  nose.rotation.x = Math.PI / 2;
  group.add(nose);

  return group;
}

const BUILDERS: Record<RoadmapIconKey, () => THREE.Object3D> = {
  generic_star: () => extrudedFlat(starShape(), AMBER),
  generic_gem: gem,
  generic_sword: sword,
  generic_book: book,
  generic_lightning: () => extrudedFlat(lightningShape(), AMBER),
  generic_medal: medal,
  generic_key: key,
  generic_skull: skull,
  'recovery-heart': () => extrudedFlat(heartShape(), RUBY),
};

/** Builds the 3D object for an icon (catalog or derived state) in its neutral pose — fresh each call. */
export function buildIconObject(iconKey: RoadmapIconKey): THREE.Object3D {
  return BUILDERS[iconKey]();
}

// ── Place icons ──────────────────────────────────────────────────────────────────────────────
// Floating icons of the world's places (market and library), built like the challenge icons
// above the towers so the whole skyline reads as one set. They are not part of the catalog a
// teacher picks from (IconKey).

/** Places of the world that float an icon over their building. */
export type PlaceIcon = 'market' | 'library';

/** Flat gold coin, standing up, used by the market bag. */
function coin(material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.035, 20), material);
  mesh.rotation.x = Math.PI / 2;
  return mesh;
}

/** Money bag tied with a gold cord, with two coins at its foot: the market. */
function moneyBag(): THREE.Group {
  const group = new THREE.Group();
  const sackMat = new THREE.MeshStandardMaterial({ color: SACK, roughness: 0.85 });
  const goldMat = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.6, roughness: 0.25 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 16), sackMat);
  body.scale.set(1, 0.9, 0.95);
  body.position.y = -0.08;
  group.add(body);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 0.12, 12), sackMat);
  neck.position.y = 0.22;
  group.add(neck);

  const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.12, 12), sackMat);
  tuft.rotation.x = Math.PI;
  tuft.position.y = 0.33;
  group.add(tuft);

  const cord = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.025, 8, 20), goldMat);
  cord.rotation.x = Math.PI / 2;
  cord.position.y = 0.22;
  group.add(cord);

  const front = coin(goldMat);
  front.position.set(0.22, -0.28, 0.2);
  front.rotation.z = 0.35;
  group.add(front);

  const back = coin(goldMat);
  back.position.set(-0.24, -0.3, 0.14);
  back.rotation.z = -0.5;
  group.add(back);

  return group;
}

/** One closed book lying flat: cover on every face but the page edges (+x, -z, +z). */
function flatBook(coverColor: number, width: number): THREE.Mesh {
  const coverMat = new THREE.MeshStandardMaterial({ color: coverColor, roughness: 0.55 });
  const pageMat = new THREE.MeshStandardMaterial({ color: PARCHMENT, roughness: 0.85 });
  // BoxGeometry face material order: [+x, -x, +y, -y, +z, -z]; the spine is -x.
  const materials = [pageMat, coverMat, coverMat, coverMat, pageMat, pageMat];
  return new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, 0.34), materials);
}

/** Stack of three books in different covers, slightly out of line: the library. */
function bookStack(): THREE.Group {
  const group = new THREE.Group();
  const books: [number, number, number, number][] = [
    // cover, width, x offset, turn
    [COVER, 0.58, 0, 0],
    [NAVY, 0.52, 0.03, 0.18],
    [FOREST, 0.46, -0.02, -0.12],
  ];
  books.forEach(([color, width, dx, turn], index) => {
    const book = flatBook(color, width);
    book.position.set(dx, -0.14 + index * 0.13, 0);
    book.rotation.y = turn;
    group.add(book);
  });

  const trimMat = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.5, roughness: 0.3 });
  const bookmark = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.012), trimMat);
  bookmark.position.set(0.12, 0.08, 0.175);
  group.add(bookmark);

  group.rotation.x = 0.12;
  return group;
}

const PLACE_BUILDERS: Record<PlaceIcon, () => THREE.Object3D> = {
  market: moneyBag,
  library: bookStack,
};

/** Builds the floating 3D icon of a world place — a fresh instance every call. */
export function buildPlaceIconObject(place: PlaceIcon): THREE.Object3D {
  return PLACE_BUILDERS[place]();
}
