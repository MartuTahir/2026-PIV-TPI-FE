import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  NgZone,
  signal,
  viewChild,
} from '@angular/core';

import * as THREE from 'three';

// Avatar assembly stays owned by the harbor editor; reuse its cache and backend contract here.
import {
  AvatarModularService,
  type AvatarBuild,
} from '../../../harbor/data-access/avatar-modular.service';

/** Width of the canvas against its height: the whole body and the pet beside it. */
const ASPECT = 0.85;
/** Turn of the character per second while it idles on its step. */
const TURN_SPEED = 0.35;

/**
 * The student's own 3D character, with its pet, as "My character" draws it, standing on its step
 * of the podium. Only the own one: the backend serves no other student's character. The projected
 * content (the photo or the initials) shows while it loads, without WebGL or without a character.
 * Decorative: the step already says who holds it.
 */
@Component({
  selector: 'app-ranking-own-character',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas
      #canvas
      class="character"
      [class.ready]="ready()"
      [style.height.px]="height()"
      [style.width.px]="height() * aspect"
      aria-hidden="true"
    ></canvas>
    @if (!ready()) {
      <ng-content />
    }
  `,
  styleUrl: './ranking-own-character.component.css',
})
export class RankingOwnCharacterComponent {
  /** Height of the character in CSS pixels. */
  readonly height = input(120);

  protected readonly aspect = ASPECT;
  /** True once the character is drawn; until then the projected fallback shows. */
  protected readonly ready = signal(false);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly injector = inject(Injector);
  private readonly zone = inject(NgZone);

  private renderer: THREE.WebGLRenderer | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(26, ASPECT, 0.05, 50);
  private build: AvatarBuild | null = null;
  private frame = 0;
  private destroyed = false;

  constructor() {
    afterNextRender(() => void this.draw());
    inject(DestroyRef).onDestroy(() => this.cleanup());
  }

  private async draw(): Promise<void> {
    const canvas = this.canvas().nativeElement;
    // No WebGL (an old device, or the test DOM): the fallback stays, and the avatar service, which
    // needs the backend, is never asked.
    if (typeof WebGL2RenderingContext === 'undefined') return;
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      return;
    }
    const height = this.height();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(Math.round(height * ASPECT), height, false);

    /* ui-review: 3D scene lights (WebGL), not UI theme tokens */
    this.scene.add(new THREE.HemisphereLight(0xffedd5, 0x334155, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-1.5, 3, 2.5);
    this.scene.add(sun);

    const avatars = this.injector.get(AvatarModularService);
    try {
      await avatars.load();
      const config = avatars.read();
      if (!config || this.destroyed) return;
      this.build = await avatars.buildAvatar(config);
    } catch {
      return;
    }
    if (this.destroyed || !this.renderer) return;

    const { group, groundPet } = this.build;
    group.rotation.y = 0.3;
    this.scene.add(group);
    if (groundPet) this.scene.add(groundPet);
    this.frameBody(groundPet ? [group, groundPet] : [group]);
    this.renderer.render(this.scene, this.camera);
    this.ready.set(true);

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // The idle turn and the pet run outside Angular: they never change the template.
    this.zone.runOutsideAngular(() => {
      let last = performance.now();
      const loop = (now: number): void => {
        if (!this.renderer || !this.build) return;
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        this.build.group.rotation.y += TURN_SPEED * dt;
        this.build.tick(now / 1000, dt);
        this.renderer.render(this.scene, this.camera);
        this.frame = requestAnimationFrame(loop);
      };
      this.frame = requestAnimationFrame(loop);
    });
  }

  /** Points the camera at the whole body (and the pet), feet at the bottom of the canvas. */
  private frameBody(objects: THREE.Object3D[]): void {
    const box = new THREE.Box3();
    for (const object of objects) box.expandByObject(object);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const halfFov = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const fitHeight = size.y / 2 / Math.tan(halfFov);
    const fitWidth = Math.max(size.x, size.z) / 2 / (Math.tan(halfFov) * ASPECT);
    const distance = Math.max(fitHeight, fitWidth) * 1.15;
    this.camera.position.set(center.x, center.y, center.z + distance);
    this.camera.lookAt(center);
  }

  private cleanup(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frame);
    // The parts are shared with the avatar service caches: release them, never dispose them.
    this.build?.detach();
    this.build = null;
    this.scene.clear();
    if (this.renderer) {
      this.renderer.forceContextLoss();
      this.renderer.dispose();
      this.renderer = null;
    }
  }
}
