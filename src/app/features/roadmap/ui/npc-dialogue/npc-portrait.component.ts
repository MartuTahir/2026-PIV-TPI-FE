import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import * as THREE from 'three';
import { AvatarModularService } from '../../engine/avatar-modular.service';
import type { MentorLook } from '../../domain/npc/mentor-look';
import type { Biome } from '../../domain/world-gen/world-types';
import { DEFAULT_MENTOR_LOOK, mentorAvatarConfig } from '../../domain/npc/mentor-look';
import type { NpcCharacter } from '../../domain/npc/npc-dialogue';

const SCENE_BG = '#1e293b';

@Component({
  selector: 'app-npc-portrait',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="npc-portrait-frame" [attr.aria-hidden]="'true'">
      @if (isLibrarian()) {
        <!-- 3D Canvas rendering the active Hernán mentor model -->
        <canvas #canvas class="npc-portrait-canvas" width="80" height="80"></canvas>
      } @else if (character()?.kind === 'alien') {
        <svg
          class="npc-portrait-svg"
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle cx="16" cy="16" r="16" fill="var(--bg-surface-alt, #1f2937)" />
          <path d="M8 32 C8 25 12 22 16 22 C20 22 24 25 24 32 Z" fill="#047857" />
          <ellipse cx="16" cy="15" rx="7.5" ry="9" fill="#10b981" />
          <ellipse cx="13" cy="14" rx="2.5" ry="3.5" transform="rotate(-15 13 14)" fill="#064e3b" />
          <ellipse cx="19" cy="14" rx="2.5" ry="3.5" transform="rotate(15 19 14)" fill="#064e3b" />
          <circle cx="12.5" cy="13" r="0.8" fill="#a7f3d0" />
          <circle cx="18.5" cy="13" r="0.8" fill="#a7f3d0" />
          <path d="M16 7 L16 3" stroke="#10b981" stroke-width="1.5" stroke-linecap="round" />
          <circle cx="16" cy="3" r="2" fill="#34d399" />
        </svg>
      } @else if (character()?.kind === 'astronaut') {
        <svg
          class="npc-portrait-svg"
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle cx="16" cy="16" r="16" fill="var(--bg-surface-alt, #1f2937)" />
          <path d="M8 32 C8 24 11 21 16 21 C21 21 24 24 24 32 Z" fill="#e2e8f0" />
          <circle cx="16" cy="14" r="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" />
          <rect x="10.5" y="10" width="11" height="7" rx="3.5" fill="#0284c7" />
          <path
            d="M12 11 Q16 11.5 19 12"
            stroke="#bae6fd"
            stroke-width="1"
            stroke-linecap="round"
          />
        </svg>
      } @else if (character()?.kind === 'mech') {
        <svg
          class="npc-portrait-svg"
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle cx="16" cy="16" r="16" fill="var(--bg-surface-alt, #1f2937)" />
          <path d="M9 32 C9 24 12 21 16 21 C20 21 23 24 23 32 Z" fill="#475569" />
          <rect
            x="10"
            y="9"
            width="12"
            height="11"
            rx="2"
            fill="#64748b"
            stroke="#334155"
            stroke-width="1"
          />
          <rect x="12" y="12.5" width="8" height="3" rx="1.5" fill="#f59e0b" />
          <rect x="8.5" y="13" width="1.5" height="3" rx="0.5" fill="#94a3b8" />
          <rect x="22" y="13" width="1.5" height="3" rx="0.5" fill="#94a3b8" />
          <path d="M16 9 L16 5" stroke="#94a3b8" stroke-width="1.5" />
          <circle cx="16" cy="4.5" r="1.5" fill="#ef4444" />
        </svg>
      } @else {
        <span class="npc-portrait-emoji">{{ character()?.emoji ?? fallbackEmoji() }}</span>
      }
    </div>
  `,
  styles: `
    :host {
      display: inline-block;
      line-height: 1;
    }

    .npc-portrait-frame {
      width: 100%;
      height: 100%;
      border-radius: 9999px;
      overflow: hidden;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 3px solid var(--accent-primary, #6366f1);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
      background: var(--bg-surface-alt, #1e293b);
      flex-shrink: 0;
      position: relative;
    }

    .npc-portrait-canvas {
      width: 100%;
      height: 100%;
      display: block;
      object-fit: cover;
      border-radius: 9999px;
    }

    .npc-portrait-svg {
      width: 100%;
      height: 100%;
      display: block;
    }

    .npc-portrait-emoji {
      font-size: 2rem;
      line-height: 1;
    }
  `,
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
    this.scene.background = new THREE.Color(SCENE_BG);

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
    if (this.guide) this.scene.remove(this.guide);

    // Turn slightly towards camera
    group.rotation.y = 0.22;
    this.guide = group;
    this.scene.add(group);

    // Frame the head / wizard hat
    const box = new THREE.Box3().setFromObject(group);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    // Focus on head (upper 35% of avatar model)
    const headTargetY = box.max.y - size.y * 0.28;
    const distance = (size.y * 0.28) / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));

    this.camera.position.set(center.x, headTargetY, center.z + distance);
    this.camera.lookAt(center.x, headTargetY, center.z);

    this.renderer.render(this.scene, this.camera);
  }

  private cleanupThree(): void {
    this.destroyed = true;
    this.renderer?.dispose();
    this.renderer = null;
  }
}
