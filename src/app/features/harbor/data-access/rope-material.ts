import * as THREE from 'three';

export interface RopeMaterialOptions {
  repeatU?: number;
  repeatV?: number;
  bumpScale?: number;
  roughness?: number;
  metalness?: number;
  vertexColors?: boolean;
}

export interface RopeTextures {
  diffuse: THREE.CanvasTexture | THREE.Texture;
  bump: THREE.CanvasTexture | THREE.Texture;
}

let cachedRopeTextures: RopeTextures | null = null;

/**
 * Generates in-memory procedural textures (diffuse map + relief/bump map)
 * to mimic braided nautical hemp rope in a stylized / semi-cartoon look:
 * 3 thick, well-defined helical strands in a spiral with dark grooves,
 * convex volume and tactile relief reacting to dynamic lighting.
 */
export function generateRopeTextures(size = 512): RopeTextures {
  if (typeof document === 'undefined') {
    return createFallbackTextures();
  }

  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const diffCtx = diffCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bumpCtx = bumpCanvas.getContext('2d');

  if (!diffCtx || !bumpCtx) {
    return createFallbackTextures();
  }

  const diffImg = diffCtx.createImageData(size, size);
  const bumpImg = bumpCtx.createImageData(size, size);
  const diffData = diffImg.data;
  const bumpData = bumpImg.data;

  // 3 hebras helicoidales entrelazadas (cabo clásico de 3 cordones náutico)
  const STRANDS = 3;
  const PI2 = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;

      // Envoltura diagonal continua y seamless a 45 grados:
      // (nx - ny) repetido periódicamente en [0, 1) garantiza continuidad matemática perfecta en bordes.
      let d = (nx - ny) % 1.0;
      if (d < 0) d += 1.0;

      // Coordenada interna de la hebra [0, 1)
      const strandCoord = (d * STRANDS) % 1.0;

      // Perfil transversal de la hebra: convexo y redondeado con valles profundos
      const sinH = Math.sin(Math.PI * strandCoord);
      const h = Math.pow(Math.max(0, sinH), 0.72);

      // Microfibras y variación longitudinal a lo largo del cabo (dirección nx + ny)
      const along = (nx + ny) * 16.0;
      const acrossFiber = Math.sin(strandCoord * Math.PI * 16);
      const fiberVariation = Math.sin(along * Math.PI) * 0.05 + acrossFiber * 0.04;

      // Sombras de bisel en la ranura (ambient occlusion procedural)
      const bevel = (strandCoord - 0.5) * 0.12;
      const profile = Math.max(0, Math.min(1, h + fiberVariation - bevel));

      // Paleta cromática seleccionada: Cáñamo náutico clásico tostado / miel con hendiduras oscuras
      let r: number, g: number, b: number;
      if (profile < 0.28) {
        // Hendidura profunda (#361e0c) a borde de hebra (#70431e)
        const t = profile / 0.28;
        r = 54 + (112 - 54) * t;
        g = 30 + (67 - 30) * t;
        b = 12 + (30 - 12) * t;
      } else if (profile < 0.78) {
        // Flanco a lomo de la hebra (#70431e a #b07a3e)
        const t = (profile - 0.28) / 0.5;
        r = 112 + (176 - 112) * t;
        g = 67 + (122 - 67) * t;
        b = 30 + (62 - 30) * t;
      } else {
        // Lomo a cresta iluminada (#b07a3e a #c99553)
        const t = (profile - 0.78) / 0.22;
        r = 176 + (201 - 176) * t;
        g = 122 + (149 - 122) * t;
        b = 62 + (83 - 62) * t;
      }

      // Grano sutil de fibra que preserva la periodicidad (frecuencias enteras de PI2)
      const grain =
        (Math.sin(nx * PI2 * 28 + ny * PI2 * 28) + Math.cos(nx * PI2 * 14 - ny * PI2 * 14)) * 3.5;
      r = Math.min(255, Math.max(0, Math.round(r + grain)));
      g = Math.min(255, Math.max(0, Math.round(g + grain)));
      b = Math.min(255, Math.max(0, Math.round(b + grain)));

      const idx = (y * size + x) * 4;
      diffData[idx] = r;
      diffData[idx + 1] = g;
      diffData[idx + 2] = b;
      diffData[idx + 3] = 255;

      // Grayscale Bump Map para cálculo de normales con relieve físico pronunciado
      const bumpHeight = Math.min(255, Math.max(0, Math.round(profile * 240 + 15)));
      bumpData[idx] = bumpHeight;
      bumpData[idx + 1] = bumpHeight;
      bumpData[idx + 2] = bumpHeight;
      bumpData[idx + 3] = 255;
    }
  }

  diffCtx.putImageData(diffImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);

  const diffuse = new THREE.CanvasTexture(diffCanvas);
  diffuse.wrapS = THREE.RepeatWrapping;
  diffuse.wrapT = THREE.RepeatWrapping;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;

  return { diffuse, bump };
}

function createFallbackTextures(): RopeTextures {
  const data = new Uint8Array([184, 130, 67, 255]);
  const diff = new THREE.DataTexture(data, 1, 1);
  diff.wrapS = THREE.RepeatWrapping;
  diff.wrapT = THREE.RepeatWrapping;
  diff.needsUpdate = true;

  const bumpData = new Uint8Array([128, 128, 128, 255]);
  const bump = new THREE.DataTexture(bumpData, 1, 1);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.needsUpdate = true;

  return { diffuse: diff, bump };
}

export function getCachedRopeTextures(): RopeTextures {
  cachedRopeTextures ??= generateRopeTextures(512);
  return cachedRopeTextures;
}

/**
 * Crea un `MeshStandardMaterial` configurado con las texturas de soga trenzada,
 * permitiendo configurar el número de repeticiones en U y V sin duplicar la memoria gráfica.
 */
export function createRopeMaterial(options: RopeMaterialOptions = {}): THREE.MeshStandardMaterial {
  const textures = getCachedRopeTextures();
  const repeatU = options.repeatU ?? 1;
  const repeatV = options.repeatV ?? 1;

  const map = textures.diffuse.clone();
  map.repeat.set(repeatU, repeatV);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.needsUpdate = true;

  const bumpMap = textures.bump.clone();
  bumpMap.repeat.set(repeatU, repeatV);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.needsUpdate = true;

  return new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: options.bumpScale ?? 0.065,
    roughness: options.roughness ?? 0.88,
    metalness: options.metalness ?? 0.02,
    vertexColors: options.vertexColors ?? false,
  });
}

/**
 * Crea una malla 3D de tramo de soga colgante a lo largo de una curva 3D,
 * con relieve geométrico helicoidal de 3 cordones trenzados (silueta ondulada con bultos reales)
 * y sombreado ambient-occluded de hendiduras oscuras en los vértices.
 */
export function createRopeTubeMesh(
  curve: THREE.Curve<THREE.Vector3>,
  length: number,
  radius = 0.034,
  tubularSegments = 36,
  radialSegments = 16,
): THREE.Mesh {
  const effTubularSegs = Math.max(tubularSegments, Math.round(length * 28));
  const effRadialSegs = Math.max(16, radialSegments);
  const geo = new THREE.TubeGeometry(curve, effTubularSegs, radius, effRadialSegs, false);

  const pos = geo.attributes['position'] as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const turns = Math.round(length * 7.5);

  for (let i = 0; i <= effTubularSegs; i++) {
    const t = i / effTubularSegs;
    const P = curve.getPointAt(t);
    const psi = t * turns * Math.PI * 2;
    for (let j = 0; j <= effRadialSegs; j++) {
      const idx = i * (effRadialSegs + 1) + j;
      const phi = (j / effRadialSegs) * Math.PI * 2;
      const alpha = 3 * (phi - psi);
      const lobe = Math.cos(alpha);
      const mod = 1.0 + 0.22 * lobe - 0.04 * Math.cos(2 * alpha);

      const vx = pos.getX(idx) - P.x;
      const vy = pos.getY(idx) - P.y;
      const vz = pos.getZ(idx) - P.z;
      const len = Math.hypot(vx, vy, vz) || 1;
      const ux = vx / len;
      const uy = vy / len;
      const uz = vz / len;

      pos.setXYZ(idx, P.x + ux * radius * mod, P.y + uy * radius * mod, P.z + uz * radius * mod);

      // Color de cáñamo tostado náutico con sombreado de hendidura en cada hebra
      const normLobe = (lobe + 1) / 2; // [0, 1]
      let r: number, g: number, b: number;
      if (normLobe < 0.35) {
        const k = normLobe / 0.35;
        r = 0.22 + (0.44 - 0.22) * k;
        g = 0.13 + (0.26 - 0.13) * k;
        b = 0.06 + (0.12 - 0.06) * k;
      } else if (normLobe < 0.75) {
        const k = (normLobe - 0.35) / 0.4;
        r = 0.44 + (0.69 - 0.44) * k;
        g = 0.26 + (0.48 - 0.26) * k;
        b = 0.12 + (0.24 - 0.12) * k;
      } else {
        const k = (normLobe - 0.75) / 0.25;
        r = 0.69 + (0.84 - 0.69) * k;
        g = 0.48 + (0.64 - 0.48) * k;
        b = 0.24 + (0.36 - 0.24) * k;
      }
      colors[idx * 3] = r;
      colors[idx * 3 + 1] = g;
      colors[idx * 3 + 2] = b;
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  // ~13 a 14 vueltas de trenzado por metro para proporción náutica realista
  const repeatV = Math.max(16, Math.round(length * 13.5));
  const mat = createRopeMaterial({ repeatU: 1, repeatV, bumpScale: 0.065, vertexColors: true });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Crea una malla 3D de collar / aro de soga náutica abrazando un poste o bita de amarre,
 * con relieve geométrico helicoidal de 3 cordones trenzados y sombreado de hendidura en los vértices.
 */
export function createRopeCollarMesh(
  radius = 0.138,
  tubeRadius = 0.038,
  radialSegments = 16,
  tubularSegments = 32,
): THREE.Mesh {
  const radSegs = Math.max(16, radialSegments);
  const tubSegs = Math.max(32, tubularSegments);
  const geo = new THREE.TorusGeometry(radius, tubeRadius, radSegs, tubSegs);

  const pos = geo.attributes['position'] as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const ringPerimeter = 2 * Math.PI * radius;
  const turns = Math.max(6, Math.round(ringPerimeter * 8.0));

  for (let j = 0; j <= radSegs; j++) {
    const u = (j / radSegs) * Math.PI * 2;
    for (let i = 0; i <= tubSegs; i++) {
      const v = (i / tubSegs) * Math.PI * 2;
      const idx = j * (tubSegs + 1) + i;

      const cx = radius * Math.cos(v);
      const cy = radius * Math.sin(v);
      const cz = 0;

      const psi = v * turns;
      const alpha = 3 * (u - psi);
      const lobe = Math.cos(alpha);
      const mod = 1.0 + 0.22 * lobe - 0.04 * Math.cos(2 * alpha);

      const vx = pos.getX(idx) - cx;
      const vy = pos.getY(idx) - cy;
      const vz = pos.getZ(idx) - cz;
      const len = Math.hypot(vx, vy, vz) || 1;
      const ux = vx / len;
      const uy = vy / len;
      const uz = vz / len;

      pos.setXYZ(
        idx,
        cx + ux * tubeRadius * mod,
        cy + uy * tubeRadius * mod,
        cz + uz * tubeRadius * mod,
      );

      const normLobe = (lobe + 1) / 2;
      let r: number, g: number, b: number;
      if (normLobe < 0.35) {
        const k = normLobe / 0.35;
        r = 0.22 + (0.44 - 0.22) * k;
        g = 0.13 + (0.26 - 0.13) * k;
        b = 0.06 + (0.12 - 0.06) * k;
      } else if (normLobe < 0.75) {
        const k = (normLobe - 0.35) / 0.4;
        r = 0.44 + (0.69 - 0.44) * k;
        g = 0.26 + (0.48 - 0.26) * k;
        b = 0.12 + (0.24 - 0.12) * k;
      } else {
        const k = (normLobe - 0.75) / 0.25;
        r = 0.69 + (0.84 - 0.69) * k;
        g = 0.48 + (0.64 - 0.48) * k;
        b = 0.24 + (0.36 - 0.24) * k;
      }
      colors[idx * 3] = r;
      colors[idx * 3 + 1] = g;
      colors[idx * 3 + 2] = b;
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const repeatU = Math.max(10, Math.round(ringPerimeter * 13.5));
  const mat = createRopeMaterial({ repeatU, repeatV: 1, bumpScale: 0.065, vertexColors: true });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
