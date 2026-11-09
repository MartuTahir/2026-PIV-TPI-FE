import * as THREE from 'three';
import type { RewardChestArea } from '../domain/world-gen/world-gen';

/** Owns a single unit box and a small shared palette for all planks and supports. */
export class RewardChestDeck {
  readonly root = new THREE.Group();
  private readonly geometry = new THREE.BoxGeometry(1, 1, 1);
  private readonly materials: THREE.MeshStandardMaterial[];
  private disposed = false;

  constructor(
    area: RewardChestArea,
    ax: (q: number, r: number) => [number, number],
    sx: number,
    sz: number,
    tileTop: number,
    terrainColor: number,
  ) {
    const wood = area.surface === 'wood';
    const metal = area.surface === 'metal';
    this.materials = [
      new THREE.MeshStandardMaterial({
        color: wood ? 0x9a6a3a : metal ? 0x526674 : terrainColor,
        roughness: metal ? 0.65 : 0.95,
      }),
      new THREE.MeshStandardMaterial({ color: wood ? 0x644226 : 0x33434d, roughness: 0.95 }),
    ];
    const [ex, ez] = ax(area.entry.q, area.entry.r);
    const [cx, cz] = ax(area.chest.q, area.chest.r);
    const heading = Math.atan2(cz - ez, cx - ex);
    for (const tile of area.connection) {
      const group = new THREE.Group();
      const [x, z] = ax(tile.q, tile.r);
      group.position.set(x, 0, z);
      group.rotation.y = -heading;
      this.root.add(group);
      const add = (
        px: number,
        py: number,
        pz: number,
        width: number,
        height: number,
        depth: number,
        material: number,
      ): void => {
        const mesh = new THREE.Mesh(this.geometry, this.materials[material]);
        mesh.position.set(px, py, pz);
        mesh.scale.set(width, height, depth);
        mesh.receiveShadow = true;
        group.add(mesh);
      };
      const count = wood ? 6 : 2;
      for (let i = 0; i < count; i++) {
        add(
          ((i + 0.5 - count / 2) * sx) / count,
          tileTop - 0.04,
          0,
          sx / count - 0.025,
          0.12,
          sz * 1.34,
          0,
        );
      }
      if (wood || metal)
        for (const side of [-1, 1]) {
          add(0, tileTop - 0.19, side * sz * 0.55, sx, 0.15, 0.12, 1);
        }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeFromParent();
    this.geometry.dispose();
    for (const material of this.materials) material.dispose();
  }
}
