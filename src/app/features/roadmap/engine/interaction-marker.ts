import * as THREE from 'three';

/** Persistent preview of the selected interaction, independent of the movement click effect. */
export class InteractionMarker {
  readonly group = new THREE.Group();
  private target: THREE.Object3D | null = null;
  private top = 0;
  private readonly position = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.group.name = 'world-interaction-marker';
    const outline = new THREE.Mesh(
      new THREE.ConeGeometry(0.21, 0.45, 4),
      new THREE.MeshBasicMaterial({
        color: 0x172033,
        depthTest: false,
        depthWrite: false,
        fog: false,
      }),
    );
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.34, 4),
      new THREE.MeshBasicMaterial({
        color: 0xffd23f,
        depthTest: false,
        depthWrite: false,
        fog: false,
      }),
    );
    outline.rotation.x = arrow.rotation.x = Math.PI;
    outline.renderOrder = 1000;
    arrow.renderOrder = 1001;
    this.group.add(outline, arrow);
    this.group.visible = false;
    scene.add(this.group);
  }

  setTarget(target: THREE.Object3D | null): void {
    if (target !== this.target) {
      this.target = target;
      if (target) {
        target.updateWorldMatrix(true, true);
        target.getWorldPosition(this.position);
        this.top = new THREE.Box3().setFromObject(target, true).max.y - this.position.y;
      }
    }
    this.update(0, false);
  }

  update(t: number, animate: boolean): void {
    this.group.visible = false;
    if (!this.target) return;
    for (let parent: THREE.Object3D | null = this.target; parent; parent = parent.parent)
      if (!parent.visible) return;
    this.target.getWorldPosition(this.position);
    this.group.position.copy(this.position);
    this.group.position.y += this.top + 0.45 + (animate ? Math.sin(t * 3) * 0.06 : 0);
    this.group.visible = true;
  }

  dispose(): void {
    this.target = null;
    this.group.removeFromParent();
    this.group.traverse(o => {
      if (o instanceof THREE.Mesh) {
        (o.geometry as THREE.BufferGeometry).dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    this.group.clear();
  }
}
