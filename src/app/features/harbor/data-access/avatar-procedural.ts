import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Procedural character models (port of the origin `avatar-preview.html`).
 *
 * Everything the city editor builds from geometry instead of GLTF: backpack,
 * head accessories, hand items, keyboard, pets. No Angular dependencies: they
 * receive what they need by parameter to stay testable.
 */

export type RgbTick = (time: number) => void;
export type AnimTick = (time: number, delta: number) => void;

/** Lazy loading of a GLTF procedural accessory. */
export type LoadSceneFn = (fileName: string) => Promise<THREE.Group | null>;

/* ui-review: 3D procedural accessory mesh material colors (in-game domain data, not UI theme tokens) */
function hex(color: string, fb: number): number {
  const n = parseInt(color.replace('#', '0x'), 16);
  return Number.isNaN(n) ? fb : n;
}

function std(color: number, roughness = 0.5, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

// — Back items —

export function createBackpack(color = '#2563eb'): THREE.Group {
  const group = new THREE.Group();
  group.name = 'backpack';

  const packColor = hex(color, 0x2563eb);
  const pack = new THREE.Color(packColor);
  const light = pack.clone().lerp(new THREE.Color(1, 1, 1), 0.15);
  const shade = pack.clone().multiplyScalar(0.62);
  const deep = pack.clone().multiplyScalar(0.28);
  const gold = new THREE.Color(0xf59e0b);

  const fabric = (c: THREE.Color, roughness = 0.62, metalness = 0.05): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({ color: c, roughness, metalness });
  const metalMat = new THREE.MeshStandardMaterial({ color: gold, roughness: 0.3, metalness: 0.7 });
  const strapMat = new THREE.MeshStandardMaterial({ color: deep, roughness: 0.75 });

  // 1. Main backpack body (rounded geometry matching the inventory showcase)
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.46, 0.22, 3, 0.04), fabric(pack));
  body.position.set(0, 0, -0.06);
  group.add(body);

  // 2. Reinforced bottom base
  const base = new THREE.Mesh(new RoundedBoxGeometry(0.43, 0.12, 0.23, 3, 0.025), fabric(shade));
  base.position.set(0, -0.17, -0.06);
  group.add(base);

  // 3. Side pockets
  const pocketL = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.24, 0.16, 2, 0.02), fabric(shade));
  pocketL.position.set(0.22, -0.03, -0.06);
  group.add(pocketL);

  const pocketR = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.24, 0.16, 2, 0.02), fabric(shade));
  pocketR.position.set(-0.22, -0.03, -0.06);
  group.add(pocketR);

  // 4. Front compartment pocket (faces outward on the back)
  const frontPocket = new THREE.Mesh(
    new RoundedBoxGeometry(0.32, 0.24, 0.09, 3, 0.025),
    fabric(shade),
  );
  frontPocket.position.set(0, -0.07, -0.18);
  group.add(frontPocket);

  // 5. Pocket emblem plate
  const emblemPlate = new THREE.Mesh(
    new RoundedBoxGeometry(0.16, 0.11, 0.012, 2, 0.005),
    fabric(light),
  );
  emblemPlate.position.set(0, -0.07, -0.23);
  group.add(emblemPlate);

  // 6. Upper flap hanging down over the front pocket
  const flap = new THREE.Mesh(new RoundedBoxGeometry(0.43, 0.18, 0.24, 3, 0.035), fabric(light));
  flap.position.set(0, 0.15, -0.07);
  group.add(flap);

  // 7. Gold clasp / buckle on the flap
  const clasp = new THREE.Mesh(new RoundedBoxGeometry(0.065, 0.09, 0.03, 2, 0.01), metalMat);
  clasp.position.set(0, 0.06, -0.19);
  group.add(clasp);

  // 8. Top carry handle and strap anchors
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 8, 16, Math.PI), strapMat);
  handle.position.set(0, 0.24, -0.06);
  handle.rotation.x = Math.PI;
  group.add(handle);

  const anchorL = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.025, 0.04, 2, 0.01), strapMat);
  anchorL.position.set(0.07, 0.24, -0.06);
  group.add(anchorL);

  const anchorR = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.025, 0.04, 2, 0.01), strapMat);
  anchorR.position.set(-0.07, 0.24, -0.06);
  group.add(anchorR);

  // 9. Shoulder straps looping forward to wrap over the character's torso
  const strapL = new THREE.Mesh(new RoundedBoxGeometry(0.065, 0.44, 0.16, 2, 0.02), strapMat);
  strapL.position.set(0.13, 0.01, 0.05);
  group.add(strapL);

  const strapR = new THREE.Mesh(new RoundedBoxGeometry(0.065, 0.44, 0.16, 2, 0.02), strapMat);
  strapR.position.set(-0.13, 0.01, 0.05);
  group.add(strapR);

  group.traverse(child => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  return group;
}

export function createCape(color = '#b91c1c'): THREE.Group {
  const group = new THREE.Group();
  group.name = 'cape';

  const capeMat = new THREE.MeshStandardMaterial({
    color: hex(color, 0xb91c1c),
    roughness: 0.72,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const goldMat = std(0xf59e0b, 0.25, 0.85);

  // 1. Procedural cloth mesh with natural drape and folds
  const widthTop = 0.44;
  const widthBottom = 0.64;
  const height = 0.9;
  const segsX = 8;
  const segsY = 12;

  const geom = new THREE.PlaneGeometry(1, 1, segsX, segsY);
  const pos = geom.attributes['position'] as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const origX = pos.getX(i);
    const origY = pos.getY(i);
    const v = 0.5 - origY; // 0 at top edge, 1 at bottom hem

    const curW = widthTop + (widthBottom - widthTop) * v;
    const x = origX * curW;

    const wave = Math.sin(origX * Math.PI * 3.5) * 0.022;
    const drapeCurve = Math.sin(v * Math.PI * 0.75) * -0.07 - v * 0.05;
    const z = drapeCurve + wave;

    pos.setXYZ(i, x, -v * height, z);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();

  const cloth = new THREE.Mesh(geom, capeMat);
  cloth.castShadow = true;
  cloth.receiveShadow = true;
  group.add(cloth);

  // 2. Gold brooches on both shoulders
  for (const sx of [-0.2, 0.2]) {
    const brooch = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.03, 10), goldMat);
    brooch.rotation.x = Math.PI / 2;
    brooch.position.set(sx, 0.01, 0.02);
    brooch.castShadow = true;
    group.add(brooch);

    const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), std(0xdc2626, 0.15, 0.2));
    jewel.position.set(sx, 0.01, 0.035);
    group.add(jewel);
  }

  // 3. Upper gold trim / cord between shoulders
  const cord = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.022, 0.025), goldMat);
  cord.position.set(0, 0.01, 0.015);
  group.add(cord);

  return group;
}

export function createGamerKeyboard(): THREE.Group {
  const keyboardGroup = new THREE.Group();
  keyboardGroup.name = 'keyboard_gamer';
  const baseMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.25, 0.04),
    std(0x18181b, 0.35, 0.7),
  );
  baseMesh.castShadow = true;
  keyboardGroup.add(baseMesh);

  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x00ffff,
    emissive: 0x00ffff,
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.1,
  });
  const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(0.53, 0.22, 0.012), plateMat);
  plateMesh.position.z = 0.022;
  keyboardGroup.add(plateMesh);

  const keyMat = std(0x27272a, 0.5, 0.3);
  const wasdMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xe11d48,
    emissiveIntensity: 0.8,
    roughness: 0.3,
    metalness: 0.2,
  });
  const arrowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.8,
    roughness: 0.3,
    metalness: 0.2,
  });
  const spaceMat = new THREE.MeshStandardMaterial({
    color: 0xa855f7,
    emissive: 0x7e22ce,
    emissiveIntensity: 0.65,
    roughness: 0.4,
    metalness: 0.2,
  });
  const markerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  // Flat arrow-shaped marker on directional keys
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, 0.007);
  arrowShape.lineTo(0.0055, -0.005);
  arrowShape.lineTo(-0.0055, -0.005);
  arrowShape.closePath();
  const arrowMarkerGeom = new THREE.ShapeGeometry(arrowShape);

  const addMarker = (parent: THREE.Object3D, dir: 'up' | 'down' | 'left' | 'right'): void => {
    const marker = new THREE.Mesh(arrowMarkerGeom, markerMat);
    marker.position.set(0, 0, 0.0085);
    if (dir === 'up') marker.rotation.z = 0;
    else if (dir === 'down') marker.rotation.z = Math.PI;
    else if (dir === 'left') marker.rotation.z = Math.PI / 2;
    else if (dir === 'right') marker.rotation.z = -Math.PI / 2;
    parent.add(marker);
  };

  const numCols = 12;
  const numRows = 4;
  const keyW = 0.034;
  const keyH = 0.034;
  const keyD = 0.015;
  const gap = 0.007;
  const startX = -((numCols * (keyW + gap)) / 2) + keyW / 2;
  const startY = (numRows * (keyH + gap)) / 2 - keyH / 2;
  const keyGeom = new THREE.BoxGeometry(keyW, keyH, keyD);

  for (let r = 0; r < numRows; r++) {
    for (let c = 0; c < numCols; c++) {
      // Spacebar slot on row 3
      if (r === 3 && c >= 4 && c <= 7) continue;

      // Corner spacers isolating the Up arrow in a standard inverted-T layout
      if (r === 2 && (c === 9 || c === 11)) continue;

      const isWASD = (r === 1 && c === 2) || (r === 2 && (c === 1 || c === 2 || c === 3));
      const isArrow = (r === 2 && c === 10) || (r === 3 && (c === 9 || c === 10 || c === 11));

      const km = isWASD ? wasdMat : isArrow ? arrowMat : keyMat;
      const kMesh = new THREE.Mesh(keyGeom, km);
      kMesh.position.set(startX + c * (keyW + gap), startY - r * (keyH + gap), 0.032);
      kMesh.castShadow = true;

      // Crisp directional indicators on WASD and arrow keys
      if (r === 1 && c === 2) addMarker(kMesh, 'up');
      else if (r === 2 && c === 1) addMarker(kMesh, 'left');
      else if (r === 2 && c === 2) addMarker(kMesh, 'down');
      else if (r === 2 && c === 3) addMarker(kMesh, 'right');
      else if (r === 2 && c === 10) addMarker(kMesh, 'up');
      else if (r === 3 && c === 9) addMarker(kMesh, 'left');
      else if (r === 3 && c === 10) addMarker(kMesh, 'down');
      else if (r === 3 && c === 11) addMarker(kMesh, 'right');

      keyboardGroup.add(kMesh);
    }
  }

  const spaceMesh = new THREE.Mesh(
    new THREE.BoxGeometry(4 * (keyW + gap) - gap, keyH, keyD),
    spaceMat,
  );
  spaceMesh.position.set(0, startY - 3 * (keyH + gap), 0.032);
  spaceMesh.castShadow = true;
  keyboardGroup.add(spaceMesh);

  const ledMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const ledGeom = new THREE.BoxGeometry(0.012, 0.012, 0.008);
  for (let l = 0; l < 3; l++) {
    const led = new THREE.Mesh(ledGeom, ledMat);
    led.position.set(0.19 + l * 0.022, startY + 0.038, 0.025);
    keyboardGroup.add(led);
  }
  const port = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.018, 0.02), std(0x71717a, 0.2, 0.9));
  port.position.set(0, 0.13, 0);
  keyboardGroup.add(port);

  keyboardGroup.userData['updateRGB'] = ((time: number): void => {
    const color = new THREE.Color().setHSL((time * 0.35) % 1, 1.0, 0.52);
    plateMat.emissive.copy(color);
    plateMat.color.copy(color);
  }) satisfies RgbTick;
  return keyboardGroup;
}

export function createKeyboardBack(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'keyboard_back';

  // Mounted directly against the back without an X-harness
  const kb = createGamerKeyboard();
  kb.scale.set(1.2, 1.2, 1.2);
  // Ergonomic vertical orientation (keys facing upward and outward)
  kb.rotation.set(0, Math.PI, -Math.PI / 10);
  kb.position.set(0, 0, 0);
  group.add(kb);

  group.userData['updateRGB'] = ((time: number): void => {
    (kb.userData['updateRGB'] as RgbTick | undefined)?.(time);
  }) satisfies RgbTick;
  return group;
}

export function createGiantUSB(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'giant_usb';

  // Mounted directly against the back without an X-harness
  const usbHolder = new THREE.Group();
  // Scaled to 1.4x for clear back-accessory proportions
  usbHolder.scale.set(1.4, 1.4, 1.4);

  const bodyMat = std(0x18181b, 0.35, 0.7);
  const plugMat = std(0xe2e8f0, 0.15, 0.95);
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.9,
  });

  const usbBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.08), bodyMat);
  usbBody.position.set(0, -0.02, 0);
  usbBody.castShadow = true;
  usbHolder.add(usbBody);

  const led = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.015, 0.085), ledMat);
  led.position.set(0, 0.12, 0);
  usbHolder.add(led);

  const plug = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.06), plugMat);
  plug.position.set(0, 0.28, 0);
  usbHolder.add(plug);

  const hole1 = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.065), bodyMat);
  hole1.position.set(-0.03, 0.29, 0);
  usbHolder.add(hole1);
  const hole2 = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.065), bodyMat);
  hole2.position.set(0.03, 0.29, 0);
  usbHolder.add(hole2);

  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 8, 16), plugMat);
  loop.position.set(0, -0.28, 0);
  usbHolder.add(loop);

  usbHolder.rotation.z = -Math.PI / 6;
  group.add(usbHolder);
  return group;
}

// — Head items —

export function createGamerHeadphones(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'headphones';
  const blackMat = std(0x18181b, 0.4, 0.5);
  const cushionMat = std(0x27272a, 0.8);
  const rgbMat = new THREE.MeshStandardMaterial({
    color: 0x00ffff,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });

  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.045, 12, 32, Math.PI), blackMat);
  arch.position.set(0, 0.4, 0.02);
  group.add(arch);

  const archPad = new THREE.Mesh(
    new THREE.TorusGeometry(0.51, 0.038, 8, 20, Math.PI * 0.6),
    cushionMat,
  );
  archPad.rotation.z = Math.PI * 0.2;
  archPad.position.set(0, 0.4, 0.02);
  group.add(archPad);

  for (const side of [-1, 1]) {
    const x = side * 0.54;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.09, 24), blackMat);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(x, 0.38, 0.02);
    group.add(cup);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 12, 24), rgbMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(x + side * 0.052, 0.38, 0.02);
    group.add(ring);

    const pad = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 12, 24), cushionMat);
    pad.rotation.y = Math.PI / 2;
    pad.position.set(x - side * 0.032, 0.38, 0.02);
    group.add(pad);
  }

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.54, 0.32, 0.08),
    new THREE.Vector3(-0.48, 0.26, 0.34),
    new THREE.Vector3(-0.32, 0.22, 0.56),
    new THREE.Vector3(-0.16, 0.22, 0.6),
  ]);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.016, 8, false), blackMat));

  const micTip = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), rgbMat);
  micTip.position.set(-0.16, 0.22, 0.6);
  group.add(micTip);

  group.userData['updateRGB'] = ((time: number): void => {
    const c = new THREE.Color().setHSL((time * 0.4) % 1, 1, 0.5);
    rgbMat.color.copy(c);
    rgbMat.emissive.copy(c);
  }) satisfies RgbTick;
  return group;
}

export function createHalo(color = '#facc15'): THREE.Group {
  const group = new THREE.Group();
  group.name = 'halo';
  const baseColor = new THREE.Color(hex(color, 0xfacc15));
  const glowColor = baseColor.clone().lerp(new THREE.Color(0xffffff), 0.35);

  const ringGroup = new THREE.Group();
  ringGroup.position.set(0, 1.12, 0);

  const coreMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    emissive: baseColor,
    emissiveIntensity: 1.15,
    roughness: 0.18,
    metalness: 0.35,
  });
  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.044, 16, 44), coreMat);
  coreRing.rotation.x = Math.PI / 2;
  ringGroup.add(coreRing);

  const glowMat = new THREE.MeshBasicMaterial({
    color: glowColor,
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.078, 12, 36), glowMat);
  glowRing.rotation.x = Math.PI / 2;
  ringGroup.add(glowRing);

  group.add(ringGroup);

  group.userData['updateRGB'] = ((time: number): void => {
    ringGroup.position.y = 1.12 + Math.sin(time * 2.4) * 0.03;
    ringGroup.rotation.z = Math.sin(time * 1.3) * 0.06;
    ringGroup.rotation.x = Math.cos(time * 1.1) * 0.04;
  }) satisfies RgbTick;
  return group;
}

function createSsj2BillboardMaterial(opts: {
  blending: THREE.Blending;
  intensity: number;
  hot: number;
  mid: number;
  edge: number;
  zBias: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: opts.blending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: opts.intensity },
      uColorHot: { value: new THREE.Color(opts.hot) },
      uColorMid: { value: new THREE.Color(opts.mid) },
      uColorEdge: { value: new THREE.Color(opts.edge) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        // Cylindrical Y-axis billboard: always faces the camera horizontally
        vec4 mvCenter = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mvCenter.z += ${opts.zBias.toFixed(3)};
        vec3 scale = vec3(
          length(modelMatrix[0].xyz),
          length(modelMatrix[1].xyz),
          1.0
        );
        mvCenter.xy += position.xy * scale.xy;
        gl_Position = projectionMatrix * mvCenter;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColorHot;
      uniform vec3 uColorMid;
      uniform vec3 uColorEdge;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        // Coordinates: x in [-1.8, 1.8], y in [0, 1.55]
        vec2 p = vec2((vUv.x - 0.5) * 3.6, vUv.y * 1.55);
        float ax = abs(p.x);

        // Flare rays outward near boots and straight upward above the waist
        float radialAngle = atan(p.x, max(0.05, p.y + 0.12));
        float streakCoord = mix(radialAngle * 2.2, p.x * 1.65, smoothstep(0.08, 0.62, p.y));

        // Macro jagged flame peaks around shoulders and above head
        float macro1 = noise(vec2(streakCoord * 3.8 + 1.3, p.y * 1.15 - uTime * 2.6));
        float macro2 = noise(vec2(streakCoord * 6.5 - 2.1, p.y * 1.9 - uTime * 3.8));
        float macroSpikes = pow(clamp(macro1 * 0.62 + macro2 * 0.45, 0.0, 1.0), 1.3);

        // Dense needle-sharp anime energy striations
        float fine1 = noise(vec2(streakCoord * 18.0, p.y * 1.8 - uTime * 4.5));
        float fine2 = noise(vec2(streakCoord * 34.0 + 4.7, p.y * 3.1 - uTime * 6.2));
        float needles = pow(clamp(fine1 * 0.6 + fine2 * 0.45, 0.0, 1.0), 1.35);

        // Iconic SSJ2 envelope: wide foot flare + broad torso/head halo + towering spikes
        float footFlare = 1.62 * exp(-pow(max(0.0, p.y - 0.04) * 3.0, 1.3));
        float upperBody = mix(1.18, 0.72, smoothstep(0.1, 1.15, p.y));
        float envWidth = max(upperBody, footFlare);

        float normX = ax / max(0.1, envWidth);
        float reach = 0.62 + macroSpikes * 0.42 + needles * 0.34;
        float horizMask = smoothstep(reach, 0.22, normX);

        float centerDome = 1.0 - pow(ax / 1.45, 1.6) * 0.52;
        float topEdge = (0.88 + macroSpikes * 0.48 + needles * 0.28) * clamp(centerDome, 0.35, 1.05);
        float topMask = smoothstep(topEdge, topEdge - 0.34, p.y);
        float botMask = smoothstep(0.0, 0.07, p.y);

        float fibers = 0.48 + 0.78 * needles;
        float bodyGlow = exp(-pow(normX * 1.35, 2.0)) * smoothstep(1.18, 0.12, p.y) * 0.48;

        float energy = horizMask * topMask * botMask * fibers + bodyGlow * botMask * topMask;
        float alpha = clamp(energy * uIntensity, 0.0, 0.96);
        if (alpha < 0.02) discard;

        vec3 col = mix(uColorEdge, uColorMid, smoothstep(0.1, 0.48, energy));
        col = mix(col, uColorHot, smoothstep(0.55, 1.02, energy + bodyGlow * 0.5));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function buildTaperedBolt(
  points: THREE.Vector3[],
  coreR: number,
  glowR: number,
  coreMat: THREE.Material,
  glowMat: THREE.Material,
  outerGlowMat: THREE.Material,
): THREE.Group {
  const bolt = new THREE.Group();
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const n = points.length - 1;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[i + 1];
    dir.subVectors(b, a);
    const len = dir.length();
    if (len < 0.001) continue;
    const t0 = i / n;
    const t1 = (i + 1) / n;
    const w0 = Math.pow(Math.sin(t0 * Math.PI), 0.72);
    const w1 = Math.pow(Math.sin(t1 * Math.PI), 0.72);
    mid.addVectors(a, b).multiplyScalar(0.5);
    quat.setFromUnitVectors(up, dir.normalize());
    const layers: [number, THREE.Material][] = [
      [glowR * 2.2, outerGlowMat],
      [glowR, glowMat],
      [coreR, coreMat],
    ];
    for (const [r, mat] of layers) {
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(r * w1, r * w0, len * 1.03, 6, 1),
        mat,
      );
      seg.position.copy(mid);
      seg.quaternion.copy(quat);
      bolt.add(seg);
    }
  }
  return bolt;
}

export function createSsj2Aura(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ssj2_aura';

  // 1. Spiky DBZ golden ki billboard behind the silhouette (NormalBlending stays vivid in daylight)
  const backMat = createSsj2BillboardMaterial({
    blending: THREE.NormalBlending,
    intensity: 0.96,
    hot: 0xfffef0,
    mid: 0xfde047,
    edge: 0xd97706,
    zBias: -0.22,
  });
  const backPlane = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.3), backMat);
  backPlane.position.y = 2.02;
  backPlane.renderOrder = 1;
  group.add(backPlane);

  // Additive bright core bloom layered just in front of the main billboard
  const glowMat = createSsj2BillboardMaterial({
    blending: THREE.AdditiveBlending,
    intensity: 0.5,
    hot: 0xffffff,
    mid: 0xfef08a,
    edge: 0xfacc15,
    zBias: -0.16,
  });
  const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 3.9), glowMat);
  glowPlane.position.y = 1.88;
  glowPlane.renderOrder = 2;
  group.add(glowPlane);

  // 2. Ground radial spiky ki burst under the boots
  const groundMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float a = atan(p.y, p.x);
        float spikes = 0.52 + 0.48 * pow(abs(sin(a * 15.0 + uTime * 3.0) * sin(a * 9.0 - uTime * 2.1)), 0.72);
        float mask = smoothstep(spikes * 0.98, 0.18, r) * smoothstep(0.08, 0.34, r);
        float alpha = mask * 0.62;
        if (alpha < 0.02) discard;
        vec3 col = mix(vec3(0.92, 0.68, 0.08), vec3(1.0, 0.97, 0.65), smoothstep(0.75, 0.25, r));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const groundBurst = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.0), groundMat);
  groundBurst.rotation.x = -Math.PI / 2;
  groundBurst.position.y = 0.025;
  group.add(groundBurst);

  // 3. Tapered neon electric-blue Super Saiyan 2 bio-lightning arcs crackling around the character
  const boltCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 1.0,
    depthWrite: false,
  });
  const boltGlowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const boltOuterMat = new THREE.MeshBasicMaterial({
    color: 0x2563eb,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });

  const boltSpecs: {
    pts: THREE.Vector3[];
    coreR: number;
    glowR: number;
    phase: number;
    speed: number;
    threshold: number;
  }[] = [
    {
      // Hero chest/neck V-lightning arc
      pts: [
        new THREE.Vector3(-0.74, 1.38, 0.2),
        new THREE.Vector3(-0.48, 1.24, 0.52),
        new THREE.Vector3(-0.14, 1.04, 0.62),
        new THREE.Vector3(0.08, 1.12, 0.62),
        new THREE.Vector3(0.36, 1.32, 0.5),
        new THREE.Vector3(0.66, 1.38, 0.25),
        new THREE.Vector3(0.86, 1.44, 0.05),
      ],
      coreR: 0.014,
      glowR: 0.032,
      phase: 0.2,
      speed: 13,
      threshold: -0.1,
    },
    {
      // Lower torso/leg crackling zigzag arc
      pts: [
        new THREE.Vector3(-0.46, 0.92, 0.42),
        new THREE.Vector3(-0.24, 0.78, 0.54),
        new THREE.Vector3(-0.34, 0.54, 0.52),
        new THREE.Vector3(-0.04, 0.44, 0.56),
        new THREE.Vector3(0.24, 0.68, 0.5),
        new THREE.Vector3(0.46, 0.74, 0.36),
        new THREE.Vector3(0.56, 0.56, 0.22),
      ],
      coreR: 0.01,
      glowR: 0.024,
      phase: 2.1,
      speed: 16,
      threshold: 0.05,
    },
    {
      // Crown/hair crisp organic electric spark
      pts: [
        new THREE.Vector3(-0.36, 2.02, 0.14),
        new THREE.Vector3(-0.22, 2.24, 0.22),
        new THREE.Vector3(-0.08, 2.18, 0.24),
        new THREE.Vector3(0.06, 2.46, 0.18),
        new THREE.Vector3(0.18, 2.22, 0.22),
        new THREE.Vector3(0.38, 2.12, 0.12),
      ],
      coreR: 0.0085,
      glowR: 0.02,
      phase: 4.3,
      speed: 19,
      threshold: 0.1,
    },
    {
      // Side/back diagonal crackling arc (rotates around body when flashing)
      pts: [
        new THREE.Vector3(0.58, 1.72, -0.18),
        new THREE.Vector3(0.68, 1.46, 0.12),
        new THREE.Vector3(0.52, 1.18, 0.34),
        new THREE.Vector3(0.66, 0.92, 0.22),
        new THREE.Vector3(0.48, 0.64, -0.1),
      ],
      coreR: 0.0095,
      glowR: 0.022,
      phase: 1.4,
      speed: 21,
      threshold: 0.2,
    },
  ];

  const bolts = boltSpecs.map(spec => {
    const holder = buildTaperedBolt(
      spec.pts,
      spec.coreR,
      spec.glowR,
      boltCoreMat,
      boltGlowMat,
      boltOuterMat,
    );
    holder.renderOrder = 6;
    group.add(holder);
    return { holder, ...spec };
  });

  group.userData['updateRGB'] = ((time: number): void => {
    backMat.uniforms['uTime'].value = time;
    glowMat.uniforms['uTime'].value = time;
    groundMat.uniforms['uTime'].value = time;

    for (let i = 0; i < bolts.length; i++) {
      const b = bolts[i];
      const pulse = Math.sin(time * b.speed + b.phase);
      b.holder.visible = pulse > b.threshold;
      if (b.holder.visible) {
        const snap = Math.floor(time * 8 + i * 1.9);
        // Mirror horizontally and shift slightly on each crackle so arcs feel alive without spinning wildly
        b.holder.scale.x = snap % 2 === 0 ? 1 : -1;
        b.holder.rotation.y = ((snap % 5) - 2) * 0.28;
      }
    }
  }) satisfies RgbTick;

  return group;
}

function createFireAuraShellGeometry(
  baseRadius: number,
  topRadius: number,
  height: number,
  radialSegments = 36,
  heightSegments = 24,
): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(
    topRadius,
    baseRadius,
    height,
    radialSegments,
    heightSegments,
    true,
  );
  const pos = geom.attributes['position'] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + height * 0.5;
    const z = pos.getZ(i);
    const t = y / height;
    const bulge = 1 + 0.16 * Math.sin(t * Math.PI) - 0.34 * Math.pow(t, 2.2);
    pos.setXYZ(i, x * bulge, y, z * bulge);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

function createFireShellMaterial(opts: {
  outerColor: number;
  innerColor: number;
  fresnelPower: number;
  speed: number;
  intensity: number;
  wobble: number;
  blending: THREE.Blending;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: opts.blending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOuterColor: { value: new THREE.Color(opts.outerColor) },
      uInnerColor: { value: new THREE.Color(opts.innerColor) },
      uFresnelPower: { value: opts.fresnelPower },
      uSpeed: { value: opts.speed },
      uIntensity: { value: opts.intensity },
      uWobble: { value: opts.wobble },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uSpeed;
      uniform float uWobble;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;

      void main() {
        vUv = uv;
        vec3 p = position;
        float angle = atan(p.z, p.x);
        float wave1 = sin(angle * 6.0 + p.y * 4.5 - uTime * uSpeed * 3.8);
        float wave2 = sin(angle * 11.0 - p.y * 7.0 - uTime * uSpeed * 5.6) * 0.45;
        float disp = (wave1 + wave2) * uWobble * smoothstep(0.0, 0.25, uv.y) * (1.0 - uv.y * 0.35);
        p += normal * disp;

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        vViewPos = -mvPosition.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uOuterColor;
      uniform vec3 uInnerColor;
      uniform float uFresnelPower;
      uniform float uSpeed;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.55;
        for (int i = 0; i < 3; i++) {
          v += amp * noise(p);
          p *= 2.05;
          amp *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(vViewPos);
        float ndotv = abs(dot(n, v));
        float fresnel = pow(clamp(1.0 - ndotv, 0.0, 1.0), uFresnelPower);

        float angleU = vUv.x * 6.2831853;
        vec2 flameCoord = vec2(sin(angleU) * 2.2 + cos(angleU) * 1.4, vUv.y * 3.6 - uTime * uSpeed);
        float n1 = fbm(flameCoord);
        float n2 = fbm(vec2(cos(angleU) * 3.4 - sin(angleU) * 2.0, vUv.y * 6.2 - uTime * uSpeed * 1.45));
        float tongues = smoothstep(0.28, 0.85, n1 * 0.65 + n2 * 0.55);

        float bottomFade = smoothstep(0.0, 0.16, vUv.y);
        float topCut = smoothstep(1.0, 0.42, vUv.y + (1.0 - tongues) * 0.38);

        float alpha = fresnel * bottomFade * topCut * (0.45 + 0.75 * tongues) * uIntensity;
        if (alpha < 0.015) discard;

        vec3 col = mix(uOuterColor, uInnerColor, smoothstep(0.35, 0.9, fresnel * tongues * 1.35));
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
      }
    `,
  });
}

export function createFireAura(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'fire_aura';

  // 1. Volumetric Fresnel rising flame shells (pure fire, no electric bolts)
  const outerMat = createFireShellMaterial({
    outerColor: 0xea580c,
    innerColor: 0xfacc15,
    fresnelPower: 1.55,
    speed: 2.2,
    intensity: 1.15,
    wobble: 0.065,
    blending: THREE.NormalBlending,
  });
  const outerShell = new THREE.Mesh(createFireAuraShellGeometry(0.76, 0.5, 2.85), outerMat);
  outerShell.position.y = 0.02;
  outerShell.renderOrder = 2;
  group.add(outerShell);

  const innerMat = createFireShellMaterial({
    outerColor: 0xf97316,
    innerColor: 0xfef08a,
    fresnelPower: 2.35,
    speed: 3.0,
    intensity: 0.9,
    wobble: 0.036,
    blending: THREE.AdditiveBlending,
  });
  const innerShell = new THREE.Mesh(createFireAuraShellGeometry(0.58, 0.38, 2.55), innerMat);
  innerShell.position.y = 0.05;
  innerShell.renderOrder = 3;
  group.add(innerShell);

  // 2. Soft radial ground fire glow
  const groundMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float angle = atan(p.y, p.x);
        float rays = 0.72 + 0.28 * sin(angle * 12.0 + uTime * 5.0) * sin(angle * 7.0 - uTime * 3.5);
        float ring = smoothstep(1.0, 0.42, r) * smoothstep(0.16, 0.48, r);
        float pulse = 0.85 + 0.15 * sin(uTime * 7.5);
        float alpha = ring * rays * pulse * 0.55;
        if (alpha < 0.01) discard;
        vec3 col = mix(vec3(0.92, 0.34, 0.05), vec3(1.0, 0.9, 0.45), smoothstep(0.75, 0.35, r));
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const groundGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), groundMat);
  groundGlow.rotation.x = -Math.PI / 2;
  groundGlow.position.y = 0.03;
  group.add(groundGlow);

  // 3. Rising glowing fire embers around the perimeter
  const sparkCount = 28;
  const sparkData: { angle: number; radius: number; speed: number; offset: number }[] = [];
  const sparkPositions = new Float32Array(sparkCount * 3);
  for (let i = 0; i < sparkCount; i++) {
    const angle = (i / sparkCount) * Math.PI * 2 + (i % 3) * 0.37;
    const radius = 0.56 + (i % 5) * 0.065;
    const speed = 0.95 + (i % 4) * 0.28;
    const offset = (i / sparkCount) * 2.4;
    sparkData.push({ angle, radius, speed, offset });
    sparkPositions[i * 3] = Math.cos(angle) * radius;
    sparkPositions[i * 3 + 1] = offset;
    sparkPositions[i * 3 + 2] = Math.sin(angle) * radius;
  }
  const sparkGeom = new THREE.BufferGeometry();
  sparkGeom.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  const sparkMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying float vHeight;
      void main() {
        vHeight = position.y;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(26.0 / -mvPosition.z, 3.0, 12.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying float vHeight;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float glow = smoothstep(0.5, 0.05, d);
        float fade = smoothstep(0.05, 0.4, vHeight) * smoothstep(2.45, 1.75, vHeight);
        float a = glow * fade * 0.92;
        if (a < 0.02) discard;
        gl_FragColor = vec4(mix(vec3(0.98, 0.45, 0.09), vec3(1.0, 0.96, 0.65), glow), a);
      }
    `,
  });
  const sparks = new THREE.Points(sparkGeom, sparkMat);
  sparks.renderOrder = 4;
  group.add(sparks);

  group.userData['updateRGB'] = ((time: number): void => {
    outerMat.uniforms['uTime'].value = time;
    innerMat.uniforms['uTime'].value = time;
    groundMat.uniforms['uTime'].value = time;

    const posAttr = sparkGeom.attributes['position'] as THREE.BufferAttribute;
    for (let i = 0; i < sparkCount; i++) {
      const s = sparkData[i];
      const y = (s.offset + time * s.speed) % 2.4;
      const swirl = s.angle + time * 0.65;
      const r = s.radius * (1 - y * 0.12);
      posAttr.setXYZ(i, Math.cos(swirl) * r, y, Math.sin(swirl) * r);
    }
    posAttr.needsUpdate = true;
  }) satisfies RgbTick;

  return group;
}

export function createStarOrbit(color: string, loadScene: LoadSceneFn): THREE.Group {
  const group = new THREE.Group();
  group.name = 'star_orbit_' + color;
  const COUNT = 7;
  const RADIUS = 0.55;
  const HEIGHT = 1.05;
  const holders: THREE.Group[] = [];
  for (let i = 0; i < COUNT; i++) {
    const holder = new THREE.Group();
    group.add(holder);
    holders.push(holder);
  }

  group.userData['updateRGB'] = ((time: number): void => {
    for (let i = 0; i < holders.length; i++) {
      const a = time * 1.8 + (i / holders.length) * Math.PI * 2;
      holders[i].position.set(
        Math.cos(a) * RADIUS,
        HEIGHT + Math.sin(time * 3 + i * 1.3) * 0.05,
        Math.sin(a) * RADIUS,
      );
      const star = holders[i].children[0];
      if (star) star.rotation.y = time * 3 + i;
    }
  }) satisfies RgbTick;

  loadScene('star_' + color + '.gltf')
    .then(scene => {
      if (!scene) return;
      scene.traverse(c => {
        if ((c as THREE.Mesh).isMesh) c.castShadow = true;
      });
      holders.forEach(holder => {
        if (holder.children.length) return;
        const clone = scene.clone(true);
        clone.scale.setScalar(0.3);
        holder.add(clone);
      });
    })
    .catch(() => undefined);
  return group;
}

export function createFlowerAntennae(loadScene: LoadSceneFn): THREE.Group {
  const group = new THREE.Group();
  group.name = 'flower_antennae';
  const files = ['flax_flower_A.gltf', 'flax_flower_B.gltf'];
  const spots = [
    { x: -0.3, tilt: 0.35 },
    { x: 0.3, tilt: -0.35 },
  ];
  group.userData['updateRGB'] = ((time: number): void => {
    group.rotation.z = Math.sin(time * 1.6) * 0.04;
  }) satisfies RgbTick;

  files.forEach((file, i) => {
    loadScene(file)
      .then(scene => {
        if (!scene || group.children.length >= files.length) return;
        const f = scene.clone(true);
        f.scale.setScalar(0.35);
        f.position.set(spots[i].x, 0.86, 0.12);
        f.rotation.z = spots[i].tilt;
        group.add(f);
      })
      .catch(() => undefined);
  });
  return group;
}

export function createSaiyanScouter(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'saiyan_scouter';
  const bodyMat = std(0xe2e8f0, 0.3, 0.8);
  const darkMat = std(0x1e293b, 0.4);
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x16a34a,
    emissiveIntensity: 0.95,
    transparent: true,
    opacity: 0.78,
    roughness: 0.1,
  });

  const earpiece = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 20), bodyMat);
  earpiece.rotation.z = Math.PI / 2;
  earpiece.position.set(0.54, 0.38, 0.04);
  group.add(earpiece);

  const earCore = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), darkMat);
  earCore.position.set(0.58, 0.38, 0.04);
  group.add(earCore);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.4), bodyMat);
  arm.position.set(0.52, 0.38, 0.24);
  group.add(arm);

  const joint = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.04), bodyMat);
  joint.position.set(0.4, 0.38, 0.44);
  group.add(joint);

  const lens = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.15, 0.02), lensMat);
  lens.rotation.y = -0.15;
  lens.position.set(0.22, 0.38, 0.48);
  group.add(lens);
  return group;
}

export function createGamerGlasses(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'gamer_glasses';
  const frameMat = std(0x0f172a, 0.3, 0.6);
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.45,
    roughness: 0.1,
    metalness: 0.2,
  });
  const eyeY = 0.34;
  const eyeZ = 0.48;

  for (const side of [-1, 1]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.17, 0.03), frameMat);
    frame.position.set(side * 0.21, eyeY, eyeZ);
    group.add(frame);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.02), lensMat);
    lens.position.set(side * 0.21, eyeY, eyeZ + 0.006);
    group.add(lens);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.03), frameMat);
  bridge.position.set(0, eyeY + 0.04, eyeZ);
  group.add(bridge);

  for (const side of [-1, 1]) {
    const templeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.34, eyeY + 0.035, eyeZ - 0.01),
      new THREE.Vector3(side * 0.46, eyeY + 0.04, 0.26),
      new THREE.Vector3(side * 0.51, eyeY + 0.035, 0.04),
      new THREE.Vector3(side * 0.51, eyeY - 0.035, -0.04),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(templeCurve, 16, 0.016, 6, false), frameMat));
  }
  return group;
}

// — Hand items —

export function createGamingMouse(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'mouse_gamer';
  const bodyMat = std(0x18181b, 0.4, 0.4);
  const rgbMat = new THREE.MeshStandardMaterial({
    color: 0x00ffff,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.85,
  });
  const cordMat = std(0x3f3f46, 0.8);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.26), bodyMat);
  body.castShadow = true;
  group.add(body);

  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.025, 12), rgbMat);
  wheel.rotation.z = Math.PI / 2;
  wheel.position.set(0, 0.045, 0.06);
  group.add(wheel);

  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.01, 0.08), rgbMat);
  strip.position.set(0, 0.042, -0.05);
  group.add(strip);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0.13),
    new THREE.Vector3(0.02, -0.06, 0.18),
    new THREE.Vector3(-0.03, -0.15, 0.16),
    new THREE.Vector3(0.01, -0.26, 0.12),
  ]);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.008, 6, false), cordMat));

  group.userData['updateRGB'] = ((time: number): void => {
    const c = new THREE.Color().setHSL((time * 0.4) % 1, 1, 0.5);
    rgbMat.color.copy(c);
    rgbMat.emissive.copy(c);
  }) satisfies RgbTick;
  return group;
}

export function createRubberDuck(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'rubber_duck';
  const yellowMat = std(0xfacc15, 0.3);
  const orangeMat = std(0xf97316, 0.4);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x09090b });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 14), yellowMat);
  body.scale.set(1, 0.85, 1.3);
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), yellowMat);
  head.position.set(0, 0.11, 0.08);
  head.castShadow = true;
  group.add(head);

  const beak = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.08), orangeMat);
  beak.position.set(0, 0.09, 0.17);
  group.add(beak);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), eyeMat);
    eye.position.set(side * 0.065, 0.13, 0.13);
    group.add(eye);
  }
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.09, 8), yellowMat);
  tail.rotation.x = -Math.PI / 4;
  tail.position.set(0, 0.06, -0.15);
  group.add(tail);
  return group;
}

export function createMate(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'mate_argentino';
  const gourdMat = std(0x451a03, 0.6);
  const metalMat = std(0xe2e8f0, 0.15, 0.95);
  const yerbaMat = std(0x365314, 0.9);

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.22, 16), gourdMat);
  cup.position.set(0, 0.02, 0);
  cup.castShadow = true;
  group.add(cup);

  const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), gourdMat);
  bottom.position.set(0, -0.07, 0);
  group.add(bottom);

  const virola = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.04, 16), metalMat);
  virola.position.set(0, 0.12, 0);
  group.add(virola);

  const yerba = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 16), yerbaMat);
  yerba.position.set(0, 0.11, 0);
  group.add(yerba);

  const bombilla = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 8), metalMat);
  bombilla.rotation.x = -0.35;
  bombilla.rotation.z = 0.15;
  bombilla.position.set(-0.02, 0.2, 0.03);
  group.add(bombilla);

  const spout = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.04, 0.012), metalMat);
  spout.rotation.x = -0.35;
  spout.rotation.z = 0.15;
  spout.position.set(-0.04, 0.33, 0.08);
  group.add(spout);
  return group;
}

export function createRedBullCan(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'energy_can';
  const canMat = std(0x1e3a8a, 0.25, 0.8);
  const silverMat = std(0xe2e8f0, 0.15, 0.95);
  const redMat = std(0xdc2626, 0.3, 0.6);
  const yellowMat = std(0xfacc15, 0.3, 0.5);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.28, 20), canMat);
  body.castShadow = true;
  group.add(body);

  const silverSleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.082, 0.082, 0.14, 20, 1, false, 0, Math.PI),
    silverMat,
  );
  silverSleeve.position.set(0, 0.05, 0);
  group.add(silverSleeve);

  const sun = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.085, 12, 1, false, 0, Math.PI),
    yellowMat,
  );
  sun.rotation.y = Math.PI / 2;
  sun.position.set(0, 0, 0.045);
  group.add(sun);

  const bull = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.02), redMat);
  bull.position.set(0, 0, 0.08);
  group.add(bull);

  const topLid = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.02, 20), silverMat);
  topLid.position.set(0, 0.145, 0);
  group.add(topLid);

  const tab = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.008, 0.05), silverMat);
  tab.position.set(0, 0.156, 0.015);
  group.add(tab);
  return group;
}

export function createPokeball(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'pokeball';
  const redMat = std(0xef4444, 0.3, 0.2);
  const whiteMat = std(0xf8fafc, 0.3, 0.1);
  const bandMat = std(0x18181b, 0.5);
  const buttonRingMat = std(0x09090b, 0.3, 0.8);
  const buttonCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 0.6,
    roughness: 0.1,
  });

  const top = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.47),
    redMat,
  );
  top.position.set(0, 0.005, 0);
  top.castShadow = true;
  group.add(top);

  const bottom = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 20, 12, 0, Math.PI * 2, Math.PI * 0.53, Math.PI * 0.47),
    whiteMat,
  );
  bottom.position.set(0, -0.005, 0);
  bottom.castShadow = true;
  group.add(bottom);

  group.add(new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.108, 0.03, 20), bandMat));

  const bRing = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.01, 16), buttonRingMat);
  bRing.rotation.x = Math.PI / 2;
  bRing.position.set(0, 0, 0.108);
  group.add(bRing);

  const bCore = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.015, 16), buttonCoreMat);
  bCore.rotation.x = Math.PI / 2;
  bCore.position.set(0, 0, 0.112);
  group.add(bCore);
  return group;
}

// — Procedural pets: owl and bat (remaining pets use GLB models, see pet-catalog.ts) —

export function createFlyingOwl(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'pet_owl';
  const bodyMat = std(0x8a5a2b, 0.85);
  const darkMat = std(0x451a03, 0.8);
  const chestMat = std(0xfef3c7, 0.9);
  const featherMat = std(0xd6a35c, 0.9);
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x09090b });
  const beakMat = std(0xf59e0b, 0.35);
  const wingMat = std(0x5b2d0e, 0.75, 0);
  wingMat.side = THREE.DoubleSide;
  const wingTipMat = std(0x2f1503, 0.8, 0);
  wingTipMat.side = THREE.DoubleSide;

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.09, 18, 14), bodyMat);
  body.scale.set(0.92, 1.05, 0.9);
  group.add(body);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 12), chestMat);
  chest.position.set(0, -0.02, 0.045);
  chest.scale.set(0.85, 0.95, 0.65);
  group.add(chest);

  for (let i = 0; i < 3; i++) {
    const scallop = new THREE.Mesh(
      new THREE.SphereGeometry(0.028 - i * 0.004, 10, 8),
      i % 2 ? chestMat : featherMat,
    );
    scallop.position.set((i - 1) * 0.032, -0.045 - Math.abs(i - 1) * -0.008, 0.085);
    scallop.scale.set(1, 0.8, 0.5);
    group.add(scallop);
  }

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.09, 8), darkMat);
  tail.position.set(0, -0.09, -0.08);
  tail.rotation.x = -Math.PI * 0.35;
  tail.scale.set(1.4, 1, 0.45);
  group.add(tail);

  for (const side of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), beakMat);
    foot.position.set(side * 0.035, -0.095, 0.01);
    foot.scale.set(1, 0.6, 1.3);
    group.add(foot);
  }

  const headG = new THREE.Group();
  headG.position.set(0, 0.075, 0.01);
  group.add(headG);
  headG.add(new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 12), bodyMat));

  const eyes: { eye: THREE.Mesh; pupil: THREE.Mesh; side: number }[] = [];
  for (const side of [-1, 1]) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.032, 16), chestMat);
    disc.position.set(side * 0.028, 0.008, 0.052);
    headG.add(disc);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), eyeMat);
    eye.position.set(side * 0.028, 0.008, 0.058);
    headG.add(eye);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), pupilMat);
    pupil.position.set(side * 0.028, 0.008, 0.075);
    headG.add(pupil);
    eyes.push({ eye, pupil, side });

    const glint = new THREE.Mesh(
      new THREE.SphereGeometry(0.004, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    glint.position.set(side * 0.028 - 0.006, 0.015, 0.078);
    headG.add(glint);

    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.055, 6), darkMat);
    tuft.position.set(side * 0.048, 0.062, -0.005);
    tuft.rotation.z = side * -0.35;
    headG.add(tuft);
  }

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.038, 8), beakMat);
  beak.rotation.x = Math.PI / 2 + 0.15;
  beak.position.set(0, -0.012, 0.072);
  headG.add(beak);

  const makeWing = (side: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.075, 0.03, 0);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.045);
    shape.quadraticCurveTo(side * 0.13, 0.05, side * 0.19, 0.0);
    shape.quadraticCurveTo(side * 0.2, -0.02, side * 0.175, -0.035);
    shape.quadraticCurveTo(side * 0.185, -0.05, side * 0.155, -0.055);
    shape.quadraticCurveTo(side * 0.16, -0.07, side * 0.13, -0.065);
    shape.quadraticCurveTo(side * 0.07, -0.06, 0, -0.045);
    shape.closePath();
    pivot.add(new THREE.Mesh(new THREE.ShapeGeometry(shape, 6), wingMat));
    const tipShape = new THREE.Shape();
    tipShape.moveTo(side * 0.13, 0.01);
    tipShape.lineTo(side * 0.19, 0.0);
    tipShape.lineTo(side * 0.16, -0.055);
    tipShape.lineTo(side * 0.11, -0.03);
    tipShape.closePath();
    const tip = new THREE.Mesh(new THREE.ShapeGeometry(tipShape), wingTipMat);
    tip.position.z = 0.001;
    pivot.add(tip);
    group.add(pivot);
    return pivot;
  };
  const wingL = makeWing(-1);
  const wingR = makeWing(1);

  group.userData['updateAnim'] = ((time: number, delta: number): void => {
    const glide = 0.55 + 0.45 * Math.sin(time * 0.6);
    const amp = 0.18 + 0.5 * Math.max(0, glide);
    const flap = Math.sin(time * 10) * amp + Math.sin(time * 23) * 0.06;
    wingL.rotation.z = 0.12 + flap;
    wingR.rotation.z = -0.12 - flap;
    wingL.rotation.y = Math.sin(time * 10) * 0.08;
    wingR.rotation.y = -Math.sin(time * 10) * 0.08;
    const breathe = 1 + Math.sin(time * 3.1) * 0.018;
    body.scale.set(0.92, 1.05 * breathe, 0.9);
    group.rotation.x = Math.sin(time * 2.1) * 0.05;
    tail.rotation.x = -Math.PI * 0.35 + Math.sin(time * 10) * 0.08;
    const ud = group.userData as Record<string, number>;
    if (ud['nextLook'] === undefined || time > ud['nextLook']) {
      ud['lookTarget'] = (Math.random() - 0.5) * 0.9;
      ud['nextLook'] = time + 2.5 + Math.random() * 4;
    }
    headG.rotation.y += ((ud['lookTarget'] || 0) - headG.rotation.y) * Math.min(1, delta * 4);
    headG.rotation.z = Math.sin(time * 1.7) * 0.05;
    ud['blinkUntil'] ??= time + 2 + Math.random() * 3;
    if (time > ud['blinkUntil'] - 0.12 && time < ud['blinkUntil']) {
      for (const e of eyes) {
        e.eye.scale.y = 0.12;
        e.pupil.scale.y = 0.12;
      }
    } else {
      for (const e of eyes) {
        e.eye.scale.y = 1;
        e.pupil.scale.y = 1;
      }
      if (time >= ud['blinkUntil']) ud['blinkUntil'] = time + 2.5 + Math.random() * 3.5;
    }
    for (const e of eyes) e.pupil.position.x = e.side * 0.028 - 0.008;
  }) satisfies AnimTick;
  return group;
}

export function createFlyingBat(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'pet_bat';
  const bodyMat = std(0x1c1917, 0.6);
  const wingMat = std(0x292524, 0.8, 0);
  wingMat.side = THREE.DoubleSide;
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xa855f7,
    emissive: 0x9333ea,
    emissiveIntensity: 1.0,
  });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 12), bodyMat);
  body.scale.set(0.85, 1.05, 0.85);
  group.add(body);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.09, 6), bodyMat);
    ear.position.set(side * 0.045, 0.1, 0);
    ear.rotation.z = side * -0.25;
    ear.rotation.x = -0.15;
    group.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), eyeMat);
    eye.position.set(side * 0.03, 0.03, 0.07);
    group.add(eye);
  }

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), bodyMat);
  snout.position.set(0, 0.01, 0.075);
  group.add(snout);

  const createBatWing = (side: number): THREE.Group => {
    const wingGroup = new THREE.Group();
    wingGroup.position.set(side * 0.07, 0.02, 0);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(side * 0.18, 0.06);
    shape.lineTo(side * 0.24, -0.04);
    shape.lineTo(side * 0.16, -0.1);
    shape.lineTo(side * 0.08, -0.06);
    shape.lineTo(0, -0.08);
    shape.closePath();
    wingGroup.add(new THREE.Mesh(new THREE.ShapeGeometry(shape), wingMat));
    return wingGroup;
  };
  const wingL = createBatWing(-1);
  const wingR = createBatWing(1);
  group.add(wingL);
  group.add(wingR);

  group.userData['updateAnim'] = ((time: number): void => {
    const flap = Math.sin(time * 11) * 0.65;
    wingL.rotation.y = flap * 0.5;
    wingL.rotation.z = flap;
    wingR.rotation.y = -flap * 0.5;
    wingR.rotation.z = -flap;
  }) satisfies AnimTick;
  return group;
}

/** Ground chicken pet in world space (not child of the player): follows on a leash. */
export function createGroundChicken(loadScene: LoadSceneFn, variant = 'A'): THREE.Group {
  const group = new THREE.Group();
  group.name = 'chicken_' + variant;
  group.userData['isGroundPet'] = true;
  const file = variant === 'B' ? 'chicken_plushie_B.gltf' : 'chicken_plushie_A.gltf';
  loadScene(file)
    .then(scene => {
      if (!scene || group.children.length) return;
      const c = scene.clone(true);
      c.scale.setScalar(0.2);
      group.add(c);
    })
    .catch(() => undefined);
  return group;
}
