import * as THREE from 'three';

import type { WorldLayout } from '../domain/world-gen/world-gen';

export interface SkylineContext {
  scene: THREE.Scene;
  layout: WorldLayout;
  /** Tile (q, r) to world (x, z). */
  ax: (q: number, r: number) => [number, number];
  /** Soft round puff used for the cloud sprites. */
  cloudTexture: THREE.Texture;
}

export interface Skyline {
  clouds: THREE.Sprite[];
  /** Everything added to the scene, to dispose on destroy. */
  objs: THREE.Object3D[];
}

const CLOUD_TINTS = [0x6d28d9, 0x3b82f6, 0x8b5cf6, 0x1d4ed8, 0xc026d3];
const RIM_CLOUD_TINTS = [
  0x6d28d9, 0x3b82f6, 0x8b5cf6, 0xc026d3, 0xa855f7, 0x60a5fa, 0x00e5ff, 0xff2bd6, 0x38bdf8,
  0x818cf8,
];
const WINDOW_TINTS = ['#00e5ff', '#a855f7', '#3b82f6', '#ff2bd6', '#e0f2fe'];
const CAP_TINTS = [0x00e5ff, 0xff2bd6, 0x8b5cf6, 0x3b82f6];

// ponytail: tiny seeded generator so the skyline is the same on every visit to a section.
function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Lit-window texture shared by every tower (UVs are scaled per tower so cells stay square). */
function windowsTexture(rand: () => number): THREE.CanvasTexture {
  const n = 8;
  const px = 16;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n * px;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = '#000';
    g.fillRect(0, 0, canvas.width, canvas.height);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (rand() > 0.32) continue;
        g.fillStyle = WINDOW_TINTS[Math.floor(rand() * WINDOW_TINTS.length)];
        g.globalAlpha = 0.45 + rand() * 0.45;
        g.fillRect(x * px + 3, y * px + 4, px - 6, px - 8);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * The world seen from the top of a super tall tower:
 * - A sea of violet/blue clouds far below the island (y -3.5..-7.5)
 * - A dense ring of soft, lighter cloud banks hugging the island borders (y -3..+0.3)
 * - Subtle low-opacity wisps near the rim rising to y +2..+4
 * - Far-off skyscrapers (lit windows, neon crowns) rising out of the cloud sea
 */
export function buildSkyline(c: SkylineContext): Skyline {
  const out: Skyline = { clouds: [], objs: [] };
  const rand = seeded(c.layout.tiles.length * 7919 + c.layout.roads.length);

  const pts = [...c.layout.tiles, ...c.layout.islets, ...c.layout.ridge].map(t => c.ax(t.q, t.r));
  const cx = pts.reduce((n, p) => n + p[0], 0) / pts.length;
  const cz = pts.reduce((n, p) => n + p[1], 0) / pts.length;
  const reach = Math.max(...pts.map(p => Math.hypot(p[0] - cx, p[1] - cz)));

  // 1. Cloud sea below the island
  const seaClouds = 70;
  for (let i = 0; i < seaClouds; i++) {
    const a = rand() * Math.PI * 2;
    const r = reach * 0.25 + rand() * (reach + 70);
    const mat = new THREE.SpriteMaterial({
      map: c.cloudTexture,
      color: CLOUD_TINTS[Math.floor(rand() * CLOUD_TINTS.length)],
      transparent: true,
      opacity: 0.3 + rand() * 0.25,
      depthWrite: false,
      rotation: rand() * Math.PI * 2,
    });
    const s = new THREE.Sprite(mat);
    const w = 16 + rand() * 20;
    s.scale.set(w, w * (0.3 + rand() * 0.25), 1);
    s.position.set(cx + Math.cos(a) * r, -3.5 - rand() * 4, cz + Math.sin(a) * r);
    s.userData = { bx: s.position.x, bz: s.position.z, ph: rand() * 6.28 };
    c.scene.add(s);
    out.clouds.push(s);
    out.objs.push(s);
  }

  // 2. Dense ring of larger, softer, lighter cloud banks hugging the island borders
  const borderBanks = 50;
  for (let i = 0; i < borderBanks; i++) {
    const a = (i / borderBanks) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const r = reach + 2 + rand() * 12;
    const mat = new THREE.SpriteMaterial({
      map: c.cloudTexture,
      color: RIM_CLOUD_TINTS[Math.floor(rand() * RIM_CLOUD_TINTS.length)],
      transparent: true,
      opacity: 0.25 + rand() * 0.25,
      depthWrite: false,
      rotation: rand() * Math.PI * 2,
    });
    const s = new THREE.Sprite(mat);
    const w = 24 + rand() * 18;
    s.scale.set(w, w * (0.28 + rand() * 0.2), 1);
    s.position.set(cx + Math.cos(a) * r, -3 + rand() * 3.3, cz + Math.sin(a) * r);
    s.userData = {
      bx: s.position.x,
      bz: s.position.z,
      ph: rand() * 6.28,
      amp: 3.2 + rand() * 1.5,
    };
    c.scene.add(s);
    out.clouds.push(s);
    out.objs.push(s);
  }

  // 3. Subtle wisps rising near the rim, kept low-opacity so the playable map stays clear
  const wisps = 15;
  for (let i = 0; i < wisps; i++) {
    const a = rand() * Math.PI * 2;
    const r = reach + 1 + rand() * 4;
    const mat = new THREE.SpriteMaterial({
      map: c.cloudTexture,
      color: RIM_CLOUD_TINTS[Math.floor(rand() * RIM_CLOUD_TINTS.length)],
      transparent: true,
      opacity: 0.15 + rand() * 0.15,
      depthWrite: false,
      rotation: rand() * Math.PI * 2,
    });
    const s = new THREE.Sprite(mat);
    const w = 12 + rand() * 10;
    s.scale.set(w, w * (0.3 + rand() * 0.2), 1);
    s.position.set(cx + Math.cos(a) * r, 2 + rand() * 2, cz + Math.sin(a) * r);
    s.userData = {
      bx: s.position.x,
      bz: s.position.z,
      ph: rand() * 6.28,
      amp: 3.5 + rand() * 1.5,
    };
    c.scene.add(s);
    out.clouds.push(s);
    out.objs.push(s);
  }

  // 4. Far skyscrapers
  const windows = windowsTexture(rand);
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x0b0a26,
    emissive: 0xffffff,
    emissiveMap: windows,
    emissiveIntensity: 0.9,
    roughness: 0.9,
  });
  const towers = 30;
  for (let i = 0; i < towers; i++) {
    const a = (i / towers) * Math.PI * 2 + (rand() - 0.5) * 0.2;
    const r = reach + 10 + rand() * 45;
    const w = 3 + rand() * 4;
    const d = 3 + rand() * 4;
    const h = 90;
    const top = -2 + rand() * 18;
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++)
      uv.setXY(k, (uv.getX(k) * Math.max(w, d)) / 8, (uv.getY(k) * h) / 8);
    const tower = new THREE.Mesh(geo, wallMat);
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    tower.position.set(x, top - h / 2, z);
    c.scene.add(tower);
    out.objs.push(tower);

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(w * 1.04, 0.18, d * 1.04),
      new THREE.MeshBasicMaterial({ color: CAP_TINTS[i % CAP_TINTS.length] }),
    );
    cap.position.set(x, top + 0.09, z);
    c.scene.add(cap);
    out.objs.push(cap);
  }
  return out;
}

/** Slow sideways drift of the cloud sea and border clouds. */
export function driftClouds(clouds: THREE.Sprite[], t: number): void {
  for (const s of clouds) {
    const u = s.userData as { bx: number; bz: number; ph: number; amp?: number };
    const amp = u.amp ?? 3;
    s.position.x = u.bx + Math.sin(t * 0.07 + u.ph) * amp;
    s.position.z = u.bz + Math.cos(t * 0.05 + u.ph) * amp;
  }
}
