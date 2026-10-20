import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';

import * as THREE from 'three';

import type { MentorLook } from '../../domain/npc/mentor-look';
import { DEFAULT_MENTOR_LOOK, mentorAvatarConfig } from '../../domain/npc/mentor-look';
import type { NpcCharacter } from '../../domain/npc/npc-dialogue';
import type { Biome } from '../../domain/world-gen/world-types';
import { AvatarModularService } from '../../engine/avatar-modular.service';

@Component({
  selector: 'app-npc-portrait',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './npc-portrait.component.html',
  styleUrl: './npc-portrait.component.css',
})
export class NpcPortraitComponent {
  readonly character = input<NpcCharacter | null>(null);
  readonly look = input<MentorLook | null>(null);
  readonly fallbackEmoji = input('🧙');
  readonly biome = input<string | null>(null);

  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly avatars = inject(AvatarModularService, { optional: true });

  private renderer: THREE.WebGLRenderer | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(28, 1, 0.05, 50);
  private guide: THREE.Group | null = null;
  private destroyed = false;

  protected readonly isLibrarian = computed(() => {
    const c = this.character();
    return (
      c?.kind === 'adventurer' || c?.name === 'npc.name.archibaldo' || (!c && !this.fallbackEmoji())
    );
  });

  protected readonly mentorLook = computed<MentorLook>(() => {
    return this.look() ?? DEFAULT_MENTOR_LOOK;
  });

  constructor() {
    afterNextRender(() => {
      if (this.isLibrarian()) {
        this.initThree();
      }
    });

    // Reactive update if look or biome changes while portrait is alive
    effect(() => {
      const look = this.mentorLook();
      const _biome = this.biome();
      if (this.renderer && !this.destroyed && this.isLibrarian()) {
        void this.renderHead(look);
      }
    });

    inject(DestroyRef).onDestroy(() => this.cleanupThree());
  }

  private initThree(): void {
    const canvasEl = this.canvas()?.nativeElement;
    if (!canvasEl || !this.avatars) return;

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: canvasEl,
        antialias: true,
        alpha: false,
      });
    } catch {
      return;
    }

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(80, 80, false);

    // Resolve background color from CSS variable or dark theme default
    const bgColor =
      typeof window !== 'undefined'
        ? getComputedStyle(canvasEl).getPropertyValue('--bg-surface-alt').trim()
        : '';
    this.scene.background = new THREE.Color(bgColor || 0x1e222d);

    const hemi = new THREE.HemisphereLight(0xffedd5, 0x334155, 1.6);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-1.5, 3, 2.5);
    this.scene.add(sun);

    void this.renderHead(this.mentorLook());
  }

  private async renderHead(look: MentorLook): Promise<void> {
    if (!this.avatars || this.destroyed || !this.renderer) return;

    let group: THREE.Group;
    try {
      group = (
        await this.avatars.buildAvatar(
          mentorAvatarConfig(look, (this.biome() as Biome) ?? undefined),
        )
      ).group;
    } catch {
      return;
    }

    if (this.destroyed) return;
    if (this.guide) {
      this.disposeGuide(this.guide);
      this.scene.remove(this.guide);
    }

    // Turn slightly towards camera
    group.rotation.y = 0.22;
    this.guide = group;
    this.scene.add(group);

    // Frame the head / wizard hat
    const box = new THREE.Box3().setFromObject(group);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    // Focus on head (upper 35% of avatar model)
    const headTargetY = box.max.y - size.y * 0.32;
    const distance = (size.y * 0.28) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));

    this.camera.position.set(center.x, headTargetY, center.z + distance);
    this.camera.lookAt(center.x, headTargetY, center.z);

    this.renderer.render(this.scene, this.camera);
  }

  private disposeGuide(group: THREE.Group): void {
    group.traverse(child => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach(m => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
  }

  private cleanupThree(): void {
    this.destroyed = true;
    if (this.guide) {
      this.disposeGuide(this.guide);
      this.scene.remove(this.guide);
      this.guide = null;
    }
    if (this.renderer) {
      this.renderer.forceContextLoss();
      this.renderer.dispose();
      this.renderer = null;
    }
  }
}
