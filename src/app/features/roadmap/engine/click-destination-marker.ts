import * as THREE from 'three';

const LIFETIME = 0.65;
const CHEVRON = [
  [-0.18, 0.43],
  [0, 0.25],
  [0.18, 0.43],
  [0.12, 0.49],
  [0, 0.37],
  [-0.12, 0.49],
];
const TRIANGLES = [0, 1, 5, 1, 4, 5, 1, 2, 3, 1, 3, 4];

/** Four inward chevrons acknowledge a movement click; one reusable mesh for the whole map. */
export class ClickDestinationMarker {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial[]>;
  private readonly positions = new THREE.Float32BufferAttribute(new Float32Array(48 * 3), 3);
  private started = 0;
  private active = false;
  private disposed = false;

  constructor(
    scene: THREE.Scene,
    private readonly ground: (x: number, z: number) => number,
  ) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.positions);
    const indices: number[] = [];
    for (let layer = 0; layer < 2; layer++) {
      const start = indices.length;
      for (let arrow = 0; arrow < 4; arrow++)
        indices.push(...TRIANGLES.map(i => i + layer * 24 + arrow * 6));
      geometry.addGroup(start, indices.length - start, layer);
    }
    geometry.setIndex(indices);
    const materials = [0x163b2b, 0x71f6a2].map(
      color =>
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
    );
    this.mesh = new THREE.Mesh(geometry, materials);
    this.mesh.name = 'world-click-marker';
    this.mesh.renderOrder = 45;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  show(x: number, z: number, t: number): void {
    this.started = t;
    this.active = true;
    this.mesh.position.set(x, 0, z);
    this.mesh.visible = true;
    this.mesh.material.forEach(m => {
      m.opacity = 1;
    });
    this.paint(1);
  }

  update(t: number, animate: boolean): void {
    if (!this.active) return;
    const progress = Math.max(0, (t - this.started) / LIFETIME);
    if (progress >= 1) {
      this.active = false;
      this.mesh.visible = false;
      return;
    }
    if (animate) {
      this.paint(1.15 - 0.35 * (1 - Math.pow(1 - progress, 3)));
      this.mesh.material.forEach(m => {
        m.opacity = 1 - Math.max(0, progress - 0.5) * 2;
      });
    }
  }

  private paint(scale: number): void {
    for (let layer = 0; layer < 2; layer++) {
      for (let arrow = 0; arrow < 4; arrow++) {
        const a = (arrow * Math.PI) / 2,
          cos = Math.cos(a),
          sin = Math.sin(a);
        CHEVRON.forEach(([px, pz], i) => {
          const x = px * (layer ? 1 : 1.3),
            z = 0.37 + (pz - 0.37) * (layer ? 1 : 1.5);
          const dx = (x * cos - z * sin) * scale,
            dz = (x * sin + z * cos) * scale;
          const y =
            this.ground(this.mesh.position.x + dx, this.mesh.position.z + dz) +
            0.06 +
            layer * 0.004;
          this.positions.setXYZ(layer * 24 + arrow * 6 + i, dx, y, dz);
        });
      }
    }
    this.positions.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.active = false;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.forEach(m => m.dispose());
  }
}
