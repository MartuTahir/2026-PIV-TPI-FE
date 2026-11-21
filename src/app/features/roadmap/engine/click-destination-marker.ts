import * as THREE from 'three';

const LIFETIME = 0.8;

/** Four raised arrows converge on a movement click; one reusable mesh and two draw calls. */
export class ClickDestinationMarker {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial[]>;
  private readonly positions: THREE.Float32BufferAttribute;
  private readonly base: Float32Array;
  private readonly directions: Float32Array;
  private started = 0;
  private active = false;
  private disposed = false;

  constructor(
    scene: THREE.Scene,
    private readonly ground: (x: number, z: number) => number,
  ) {
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.18);
    for (const [x, z] of [
      [-0.23, 0.42],
      [-0.1, 0.42],
      [-0.1, 0.7],
      [0.1, 0.7],
      [0.1, 0.42],
      [0.23, 0.42],
    ])
      shape.lineTo(x, -z);
    shape.closePath();
    const arrowGeometry = new THREE.ExtrudeGeometry(shape, {
      depth: 0.14,
      steps: 1,
      bevelEnabled: true,
      bevelSegments: 1,
      bevelSize: 0.025,
      bevelThickness: 0.025,
    });
    arrowGeometry.rotateX(-Math.PI / 2);
    const source = arrowGeometry.getAttribute('position'),
      normal = arrowGeometry.getAttribute('normal');
    const vertices: number[] = [],
      normals: number[] = [],
      directions: number[] = [];
    const geometry = new THREE.BufferGeometry();
    // Batch all red faces together, then all darker sides, retaining the bevel normals.
    for (let material = 0; material < 2; material++) {
      const start = vertices.length / 3;
      for (let arrow = 0; arrow < 4; arrow++) {
        const a = (arrow * Math.PI) / 2,
          cos = Math.cos(a),
          sin = Math.sin(a);
        for (const group of arrowGeometry.groups.filter(g => g.materialIndex === material)) {
          for (let i = group.start; i < group.start + group.count; i++) {
            vertices.push(
              source.getX(i) * cos - source.getZ(i) * sin,
              source.getY(i),
              source.getX(i) * sin + source.getZ(i) * cos,
            );
            normals.push(
              normal.getX(i) * cos - normal.getZ(i) * sin,
              normal.getY(i),
              normal.getX(i) * sin + normal.getZ(i) * cos,
            );
            directions.push(-sin, cos);
          }
        }
      }
      geometry.addGroup(start, vertices.length / 3 - start, material);
    }
    arrowGeometry.dispose();
    this.base = new Float32Array(vertices);
    this.directions = new Float32Array(directions);
    this.positions = new THREE.Float32BufferAttribute(this.base.slice(), 3);
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    const materials = [0xff3030, 0x650d19].map(
      (color, i) =>
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: i ? 0.12 : 0.45,
          roughness: 0.4,
          transparent: true,
          depthWrite: false,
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
    this.paint(0.22, 0.12);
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
      const inward = 1 - Math.pow(1 - progress, 3);
      this.paint(0.22 - 0.28 * inward, 0.12 - 0.075 * inward);
      this.mesh.material.forEach(m => {
        m.opacity = 1 - Math.max(0, progress - 0.5) * 2;
      });
    }
  }

  private paint(offset: number, lift: number): void {
    for (let i = 0; i < this.positions.count; i++) {
      const x = this.base[i * 3] + this.directions[i * 2] * offset;
      const z = this.base[i * 3 + 2] + this.directions[i * 2 + 1] * offset;
      const y =
        this.base[i * 3 + 1] +
        this.ground(this.mesh.position.x + x, this.mesh.position.z + z) +
        lift;
      this.positions.setXYZ(i, x, y, z);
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
