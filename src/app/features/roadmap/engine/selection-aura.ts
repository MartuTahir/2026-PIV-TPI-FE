import * as THREE from 'three';

export const SELECTION_GOLD = 0xf6ce65;

/** A low golden energy envelope follows the coast, leaving the centre and buildings clear. */
export function addSelectionAura(
  group: THREE.Group,
  radius: number,
  radiusAt: (angle: number) => number = () => radius,
): void {
  for (const outer of [false, true]) {
    const segments = 96;
    const levels = 8;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let row = 0; row <= levels; row++) {
      const height = row / levels;
      for (let column = 0; column <= segments; column++) {
        const angle = (column / segments) * Math.PI * 2;
        const crown = 2.5 + 0.35 * Math.sin(angle * 11) + 0.2 * Math.sin(angle * 17);
        const distance = radiusAt(angle) + (outer ? 1.05 : 0.5) + height * height * 0.65;
        positions.push(
          Math.cos(angle) * distance,
          0.32 + height * crown * (outer ? 0.8 : 1),
          Math.sin(angle) * distance,
        );
        uvs.push(column / segments, height);
        if (row < levels && column < segments) {
          const current = row * (segments + 1) + column;
          indices.push(
            current,
            current + 1,
            current + segments + 1,
            current + 1,
            current + segments + 2,
            current + segments + 1,
          );
        }
      }
    }
    const shellGeometry = new THREE.BufferGeometry();
    shellGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    shellGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    shellGeometry.setIndex(indices);
    const shellMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMotion: { value: 1 },
        uOpacity: { value: outer ? 0.3 : 0.7 },
        uGold: { value: new THREE.Color(0xffc43d) },
        uAmber: { value: new THREE.Color(0xff790f) },
      },
      vertexShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uMotion;
        void main() {
          vUv = uv;
          vec3 transformed = position;
          float ripple = sin(uv.x * 75.398 - uTime * 3.0) * 0.09 * uv.y * uMotion;
          transformed.xz *= 1.0 + ripple * 0.12;
          transformed.y += ripple;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uMotion;
        uniform float uOpacity;
        uniform vec3 uGold;
        uniform vec3 uAmber;
        void main() {
          float streak = pow(0.5 + 0.5 * sin(vUv.x * 150.796 + sin(vUv.y * 8.0 - uTime * 3.0 * uMotion)), 4.0);
          float rise = 0.8 + 0.2 * sin(vUv.y * 18.0 - uTime * 4.0 * uMotion);
          float fade = pow(1.0 - vUv.y, 1.2);
          float alpha = fade * (0.55 + streak * 0.45) * rise * uOpacity;
          vec3 color = mix(uAmber, uGold, 0.35 + streak * 0.65);
          gl_FragColor = vec4(color, alpha);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const shell = new THREE.Mesh(shellGeometry, shellMaterial);
    shell.name = 'selection-aura-shell';
    group.add(shell);
  }
  const shape = new THREE.Shape();
  shape.moveTo(-0.4, 0);
  shape.quadraticCurveTo(-0.5, 1.1, 0.12, 2.6);
  shape.quadraticCurveTo(0.06, 1.3, 0.4, 0);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape);
  const material = new THREE.MeshBasicMaterial({
    color: SELECTION_GOLD,
    transparent: true,
    opacity: 0.75,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    const flame = new THREE.Mesh(geometry, material);
    flame.name = 'selection-energy';
    const distance = radiusAt(angle) + 0.65;
    flame.position.set(Math.cos(angle) * distance, 0.35, Math.sin(angle) * distance);
    flame.rotation.y = -angle + Math.PI / 2;
    flame.userData['phase'] = i * 2.4;
    group.add(flame);
  }
}

export function animateSelectionAura(
  group: THREE.Group,
  time: number,
  reducedMotion: boolean,
): void {
  for (const flame of group.children) {
    if (flame.name === 'selection-aura-shell') {
      const material = (flame as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material;
      material.uniforms['uTime'].value = reducedMotion ? 0 : time;
      material.uniforms['uMotion'].value = reducedMotion ? 0 : 1;
      continue;
    }
    if (flame.name !== 'selection-energy') continue;
    flame.visible = !reducedMotion;
    if (reducedMotion) continue;
    const phase = flame.userData['phase'] as number;
    flame.scale.y = 0.8 + (Math.sin(time * 3 + phase) + 1) * 0.1;
    flame.position.y = 0.35 + (Math.sin(time * 2 + phase) + 1) * 0.15;
  }
}
