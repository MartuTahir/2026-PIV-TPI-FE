import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import type { BackpackTone, CourseBackpack } from '../../data-access/accounting.models';
import type { StageTheme } from '../item-viewer-3d/item-stage';

/** UI Kit accent of each backpack tone, the same the 2D backpack uses. */
const TONE_TOKENS: Record<BackpackTone, string> = {
  red: '--accent-danger-fill',
  green: '--accent-success-fill',
  cyan: '--accent-secondary-fill',
  gold: '--accent-gold-fill',
  magenta: '--accent-primary-fill',
};

/** Pixels of the emblem plate texture; enough to stay sharp at the size the showcase draws. */
const PLATE_WIDTH = 256;
const PLATE_HEIGHT = 176;

/** Turned a little to the left, so the side pocket shows, as a game item showcase does. */
const SHOWCASE_TURN = -0.45;

/**
 * Three.js model of a course backpack, built from geometries: a rounded body in the course
 * color, a flap with a gold clasp, a carry handle, side pockets and a front pocket with the
 * course emblem on a plate. Lit by the stage, so it has real volume and shadows. Every
 * geometry, material and texture belongs to the returned group; the stage frees them.
 * @param backpack the course backpack: its tone and its emblem
 * @param theme reads the theme colors and fonts
 * @returns the backpack standing at the origin, turned three quarters
 */
export function buildBackpackModel(backpack: CourseBackpack, theme: StageTheme): THREE.Group {
  const pack = theme.color(TONE_TOKENS[backpack.tone]);
  const light = pack.clone().lerp(new THREE.Color(1, 1, 1), 0.06);
  const shade = pack.clone().multiplyScalar(0.62);
  const deep = pack.clone().multiplyScalar(0.28);
  const gold = theme.color('--accent-gold-fill');

  const fabric = (color: THREE.Color): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.05 });
  const box = (
    size: [number, number, number],
    radius: number,
    material: THREE.Material,
    position: [number, number, number],
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 4, radius), material);
    mesh.position.set(...position);
    return mesh;
  };

  const model = new THREE.Group();
  model.add(
    // Body, taller than wide, with a darker base it stands on.
    box([1.05, 1.4, 0.7], 0.18, fabric(pack), [0, 0.8, 0]),
    box([1.09, 0.2, 0.74], 0.08, fabric(shade), [0, 0.1, 0]),
    // Flap over the top, a little wider than the body, and the seam under it.
    box([1.11, 0.5, 0.76], 0.18, fabric(light), [0, 1.36, 0.01]),
    box([1.07, 0.05, 0.72], 0.02, fabric(shade), [0, 1.11, 0]),
    // Side pockets.
    box([0.16, 0.62, 0.48], 0.07, fabric(shade), [-0.58, 0.56, 0]),
    box([0.16, 0.62, 0.48], 0.07, fabric(shade), [0.58, 0.56, 0]),
    // Front pocket.
    box([0.8, 0.62, 0.2], 0.08, fabric(shade), [0, 0.56, 0.37]),
  );

  // Gold clasp that closes the flap.
  const metal = new THREE.MeshStandardMaterial({ color: gold, roughness: 0.3, metalness: 0.65 });
  model.add(box([0.17, 0.24, 0.08], 0.03, metal, [0, 1.15, 0.41]));

  // Carry handle: half a ring on two feet.
  const strap = new THREE.MeshStandardMaterial({ color: deep, roughness: 0.75 });
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 12, 32, Math.PI), strap);
  handle.position.set(0, 1.62, 0);
  model.add(
    handle,
    box([0.13, 0.06, 0.13], 0.02, strap, [-0.22, 1.62, 0]),
    box([0.13, 0.06, 0.13], 0.02, strap, [0.22, 1.62, 0]),
  );

  // Emblem plate on the front pocket.
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.64, 0.44),
    new THREE.MeshStandardMaterial({
      map: emblemTexture(backpack, pack, theme),
      roughness: 0.5,
      transparent: true,
    }),
  );
  plate.position.set(0, 0.56, 0.475);
  model.add(plate);

  model.traverse(child => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  model.rotation.y = SHOWCASE_TURN;
  return model;
}

/**
 * Plate of the front pocket: a light rounded plate with a darker frame and the course emblem
 * text, drawn on a canvas. An emblem that is only an icon leaves the plate blank: the kit icons
 * are components, not something a canvas can draw.
 */
function emblemTexture(
  backpack: CourseBackpack,
  pack: THREE.Color,
  theme: StageTheme,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = PLATE_WIDTH;
  canvas.height = PLATE_HEIGHT;
  const context = canvas.getContext('2d');
  if (context) {
    const frame = 14;
    context.fillStyle = `#${pack.clone().multiplyScalar(0.55).getHexString()}`;
    context.beginPath();
    context.roundRect(0, 0, PLATE_WIDTH, PLATE_HEIGHT, 28);
    context.fill();
    context.fillStyle = `#${pack
      .clone()
      .lerp(new THREE.Color(1, 1, 1), 0.6)
      .getHexString()}`;
    context.beginPath();
    context.roundRect(frame, frame, PLATE_WIDTH - frame * 2, PLATE_HEIGHT - frame * 2, 18);
    context.fill();
    if (backpack.emblemText) {
      context.fillStyle = `#${pack.clone().multiplyScalar(0.6).getHexString()}`;
      context.font = `700 96px ${theme.font('--font-display')}`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(backpack.emblemText, PLATE_WIDTH / 2, PLATE_HEIGHT / 2 + 4);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
