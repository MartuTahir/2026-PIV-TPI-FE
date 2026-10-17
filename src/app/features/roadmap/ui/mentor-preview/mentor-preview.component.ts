import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import * as THREE from 'three';

import { TPipe } from '../../../../core/i18n';
import { AvatarModularService } from '../../engine/avatar-modular.service';
import { mentorAvatarConfig, type MentorLook } from '../../domain/npc/mentor-look';

/* ui-review: 3D scene colors (WebGL clear color and lights), not UI theme tokens */
const SCENE_BACKGROUND = 0x0f172a;

/**
 * 3D preview of the course's guide (T-69.2): the same modular avatar the world builds, in the
 * mage's robe, turning slowly (still when the user prefers reduced motion). Rebuilt on every look
 * change. Without WebGL it shows a short note instead. Only presentation.
 */
@Component({
  selector: 'app-mentor-preview',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="preview">
      <canvas
        #canvas
        class="preview-canvas"
        role="img"
        [attr.aria-label]="'mentorEditor.previewAria' | t: { name: name() }"
      ></canvas>
      @if (!webgl()) {
        <p class="preview-note">{{ 'mentorEditor.noPreview' | t }}</p>
      }
    </div>
  `,
  styles: `
    .preview {
      position: relative;
      width: 100%;
      aspect-ratio: 3 / 4;
      overflow: hidden;
      border-radius: var(--radius-card);
      background: var(--tpi-surface);
    }
    .preview-canvas {
      display: block;
      width: 100%;
      height: 100%;
    }
    .preview-note {
      position: absolute;
      inset: auto var(--space-3) var(--space-3);
      margin: 0;
      font-size: var(--fs-small);
      color: var(--tpi-text-secondary);
    }
  `,
})
export class MentorPreviewComponent {
  /** Look to show. */
  readonly look = input.required<MentorLook>();
  /** Name of the guide, for the screen reader description. */
  readonly name = input.required<string>();

  protected readonly webgl = signal(true);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly avatars = inject(AvatarModularService);

  private renderer: THREE.WebGLRenderer | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 3 / 4, 0.01, 100);
  private guide: THREE.Group | null = null;
  private frame = 0;
  private build = 0;
  private destroyed = false;

  constructor() {
    afterNextRender(() => this.start());
    effect(() => {
      const look = this.look();
      if (this.renderer) void this.show(look);
    });
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  private start(): void {
    const canvas = this.canvas().nativeElement;
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    } catch {
      this.webgl.set(false);
      return;
    }
    const { width, height } = canvas.getBoundingClientRect();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(Math.max(width, 240), Math.max(height, 320), false);
    this.scene.background = new THREE.Color(SCENE_BACKGROUND);
    this.scene.add(new THREE.HemisphereLight(0xffedd5, 0x334155, 1.4));
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(-2, 4, 3);
    this.scene.add(sun);
    void this.show(this.look());
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const loop = (): void => {
      if (this.destroyed || !this.renderer) return;
      if (this.guide && !still) this.guide.rotation.y += 0.008;
      this.renderer.render(this.scene, this.camera);
      this.frame = requestAnimationFrame(loop);
    };
    loop();
  }

  /** Builds the guide with the look and frames it; a slower build never replaces a newer one. */
  private async show(look: MentorLook): Promise<void> {
    const ticket = ++this.build;
    let group: THREE.Group;
    try {
      group = (await this.avatars.buildAvatar(mentorAvatarConfig(look))).group;
    } catch {
      return;
    }
    if (this.destroyed || ticket !== this.build) return;
    if (this.guide) this.scene.remove(this.guide);
    group.rotation.y = this.guide?.rotation.y ?? 0.4;
    this.guide = group;
    this.scene.add(group);
    const box = new THREE.Box3().setFromObject(group);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const distance = (size.y / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) * 1.25;
    this.camera.position.set(center.x, center.y + size.y * 0.05, center.z + distance);
    this.camera.lookAt(center);
  }

  private stop(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frame);
    this.renderer?.dispose();
    this.renderer = null;
  }
}
