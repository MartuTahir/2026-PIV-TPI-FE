import {
  AfterViewInit,
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  OnDestroy,
  output,
  signal,
  viewChild,
} from '@angular/core';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import {
  GenericButton,
  GenericButtonStyle,
  GenericSelect,
  type GenericSelectOption,
  type GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { LoggerService } from '../../../../core/logger/logger.service';

import { AvatarModularConfig, sanitizeConfigModular } from '../../engine/avatar-config';
import { AvatarModularService, type AvatarBuild } from '../../engine/avatar-modular.service';
import {
  STAR_COLORS,
  BACKPACK_COLORS,
  HAIR_COLORS,
  SHOES_COLORS,
  ARCHETYPE_OPTIONS,
  avatarOptionLabel,
  BEARD_OPTIONS,
  HEAD_OPTIONS,
  HEAD_ITEM_OPTIONS,
  BACK_OPTIONS,
  HAND_RIGHT_OPTIONS,
  HAND_LEFT_OPTIONS,
  PET_OPTIONS,
  PANTS_OPTIONS,
  HAIR_OPTIONS,
  TORSO_OPTIONS,
  SHOES_OPTIONS,
  AvatarOption,
  ColorSwatch,
} from '../../data-access/avatar/avatar-options';

type ConfigField = keyof AvatarModularConfig;

/** Extra select that depends on a row (a colour or a variant). */
interface RowExtra {
  readonly label: string;
  readonly field: ConfigField;
  readonly options: readonly AvatarOption[];
  /** Shown only while this holds for the current config. */
  readonly when?: (config: AvatarModularConfig) => boolean;
}

interface Row {
  readonly label: string;
  readonly field: ConfigField;
  readonly options: readonly AvatarOption[];
  /** Archetype and head change other fields too (same as the city editor). */
  readonly apply?: 'archetype' | 'head';
  readonly extras?: readonly RowExtra[];
}

interface Group {
  readonly id: string;
  readonly label: string;
  readonly rows: readonly Row[];
}

const palette = (colors: readonly ColorSwatch[]): AvatarOption[] =>
  colors.map(c => ({ value: c.hex, label: c.name, swatch: c.swatch }));

/** The editor is data-driven: each colour sits under the piece it paints. */
const GROUPS: readonly Group[] = [
  {
    id: 'head',
    label: 'avatarPanel.group.head',
    rows: [
      {
        label: 'avatarPanel.row.headStyle',
        field: 'headStyle',
        options: HEAD_OPTIONS,
        apply: 'head',
      },
      {
        label: 'avatarPanel.row.hairStyle',
        field: 'hairStyle',
        options: HAIR_OPTIONS,
        extras: [
          {
            label: 'avatarPanel.extra.hairColor',
            field: 'hairColor',
            options: palette(HAIR_COLORS),
          },
        ],
      },
      {
        label: 'avatarPanel.row.beardStyle',
        field: 'beardStyle',
        options: BEARD_OPTIONS,
        extras: [
          {
            label: 'avatarPanel.extra.beardColor',
            field: 'beardColor',
            options: palette(HAIR_COLORS),
          },
        ],
      },
      {
        label: 'avatarPanel.row.headItem',
        field: 'headItem',
        options: HEAD_ITEM_OPTIONS,
        extras: [
          {
            label: 'avatarPanel.extra.starOrbitColor',
            field: 'starOrbitColor',
            options: STAR_COLORS,
            when: c => c.headItem === 'star_orbit',
          },
        ],
      },
    ],
  },
  {
    id: 'body',
    label: 'avatarPanel.group.body',
    rows: [
      {
        label: 'avatarPanel.row.characterClass',
        field: 'characterClass',
        options: ARCHETYPE_OPTIONS,
        apply: 'archetype',
      },
      { label: 'avatarPanel.row.topStyle', field: 'topStyle', options: TORSO_OPTIONS },
      { label: 'avatarPanel.row.pantsStyle', field: 'pantsStyle', options: PANTS_OPTIONS },
      {
        label: 'avatarPanel.row.shoesStyle',
        field: 'shoesStyle',
        options: SHOES_OPTIONS,
        extras: [
          {
            label: 'avatarPanel.extra.shoesColor',
            field: 'shoesColor',
            options: palette(SHOES_COLORS),
          },
        ],
      },
    ],
  },
  {
    id: 'gear',
    label: 'avatarPanel.group.gear',
    rows: [
      {
        label: 'avatarPanel.row.backItem',
        field: 'backItem',
        options: BACK_OPTIONS,
        extras: [
          {
            label: 'avatarPanel.extra.backpackColor',
            field: 'backpackColor',
            options: palette(BACKPACK_COLORS),
            when: c => c.backItem === 'backpack',
          },
          {
            label: 'avatarPanel.extra.guitarColor',
            field: 'guitarColor',
            options: [
              { value: 'A', label: 'avatarPanel.guitar.A' },
              { value: 'B', label: 'avatarPanel.guitar.B' },
            ],
            when: c => c.backItem === 'guitar',
          },
        ],
      },
      {
        label: 'avatarPanel.row.rightHandItem',
        field: 'rightHandItem',
        options: HAND_RIGHT_OPTIONS,
      },
      { label: 'avatarPanel.row.leftHandItem', field: 'leftHandItem', options: HAND_LEFT_OPTIONS },
      {
        label: 'avatarPanel.row.pet',
        field: 'pet',
        options: PET_OPTIONS,
        extras: [
          {
            label: 'avatarPanel.extra.chickenVariant',
            field: 'chickenVariant',
            options: [
              { value: 'A', label: 'avatarPanel.chicken.A' },
              { value: 'B', label: 'avatarPanel.chicken.B' },
            ],
            when: c => c.pet === 'chicken',
          },
          {
            label: 'avatarPanel.extra.robotVariant',
            field: 'robotVariant',
            options: [
              { value: 'A', label: 'A' },
              { value: 'B', label: 'B' },
            ],
            when: c => c.pet === 'robot',
          },
        ],
      },
    ],
  },
];

/**
 * My character panel: modifies the 3D character with the same groups and values as
 * the city editor. Instant save (same `modular_character_config` key
 * that the city writes) and live native Three.js 3D preview rendered via
 * `AvatarModularService`.
 *
 * Layout: the 3D stage stays fixed on one side and the controls are grouped by body zone in
 * tabs (head, body, gear); each piece has the colour it paints on its own row. Every panel
 * stays in the DOM (hidden when inactive), so each control keeps its state.
 */
@Component({
  selector: 'app-avatar-panel',
  standalone: true,
  imports: [GenericButton, GenericButtonStyle, GenericSelect, GenericTabs, TPipe],
  template: `
    <div class="panel-grid">
      <aside class="stage" [attr.aria-label]="'avatarPanel.previewAria' | t">
        <canvas
          #stageCanvas
          class="stage-canvas"
          role="img"
          tabindex="0"
          [attr.aria-label]="'avatarPanel.previewTitle' | t"
          (keydown)="onCanvasKeydown($event)"
        ></canvas>
        @if (!webglAvailable()) {
          <p class="stage-fallback">{{ 'avatarPanel.webglError' | t }}</p>
        }
        <p class="stage-note">
          {{ 'avatarPanel.saveNote' | t }}
        </p>
      </aside>

      <section class="controls" [attr.aria-label]="'avatarPanel.controls' | t">
        <generic-tabs
          #zoneTabs
          idPrefix="avatar-zone"
          align="center"
          [tabs]="tabItems()"
          [activeId]="tab()"
          (activeIdChange)="tab.set($event)"
        />

        @for (group of groups; track group.id) {
          <div
            role="tabpanel"
            class="group"
            [id]="zoneTabs.panelId(group.id)"
            [attr.aria-labelledby]="zoneTabs.tabId(group.id)"
            [hidden]="tab() !== group.id"
          >
            <div class="group-rows">
              @for (row of group.rows; track row.field) {
                <div class="row field">
                  <div class="stepper">
                    <button
                      type="button"
                      genericButton
                      variant="ghost"
                      [iconOnly]="true"
                      [attr.aria-label]="'avatarPanel.previous' | t: { label: row.label | t }"
                      (click)="step(row, -1)"
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
                    </button>
                    <generic-select
                      class="row-select"
                      [label]="row.label | t"
                      [options]="selectOptions(row.options)"
                      [value]="current(row.field)"
                      (valueChange)="change(row, $event)"
                    />
                    <button
                      type="button"
                      genericButton
                      variant="ghost"
                      [iconOnly]="true"
                      [attr.aria-label]="'avatarPanel.next' | t: { label: row.label | t }"
                      (click)="step(row, 1)"
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
                    </button>
                  </div>

                  @for (extra of row.extras ?? []; track extra.field) {
                    @if (!extra.when || extra.when(config())) {
                      <div class="extra">
                        @if (isHex(current(extra.field))) {
                          <span
                            class="dot"
                            [style.background]="swatchColor(extra, current(extra.field))"
                          ></span>
                        }
                        <generic-select
                          class="row-select"
                          [label]="extra.label | t"
                          [options]="selectOptions(extraOptions(extra))"
                          [value]="current(extra.field)"
                          (valueChange)="setField(extra.field, $event)"
                        />
                      </div>
                    }
                  }
                </div>
              }
            </div>
          </div>
        }

        <div class="actions">
          <generic-button variant="secondary" size="sm" type="button" (click)="randomize()">
            {{ 'avatarPanel.randomize' | t }}
          </generic-button>
          <generic-button variant="ghost" size="sm" type="button" (click)="reset()">
            {{ 'avatarPanel.reset' | t }}
          </generic-button>
        </div>
      </section>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .panel-grid {
      display: grid;
      gap: var(--space-5);
      align-items: stretch;
      max-width: 64rem;
      margin: 3rem auto 0;
    }

    .stage {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      padding: var(--space-3);
      border-radius: var(--radius-card, 12px);
      background: var(--bg-surface-alt);
    }

    .stage-canvas {
      flex: 1;
      width: 100%;
      min-height: 24rem;
      border: 0;
      border-radius: var(--radius-control, 8px);
      background: var(--tpi-surface);
      touch-action: none;
      cursor: grab;
      display: block;
    }

    .stage-canvas:active {
      cursor: grabbing;
    }

    .stage-canvas:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    .stage-fallback {
      margin: 0;
      padding: var(--space-3) var(--space-4);
      border-radius: var(--radius-control, 8px);
      background: var(--bg-surface);
      color: var(--text-muted);
      font-size: var(--fs-small);
      text-align: center;
      border: 1px dashed var(--border-subtle);
    }

    .stage-note {
      margin: 0;
      font-size: var(--fs-small);
      color: var(--text-muted);
    }

    .controls {
      display: grid;
      gap: 1.75rem;
    }

    .group {
      display: grid;
      gap: var(--space-3);
    }

    .group[hidden] {
      display: none;
    }

    .group-rows {
      display: grid;
    }

    .row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 11rem;
      gap: var(--space-2) var(--space-4);
      align-items: end;
      padding: 0.875rem 0;
      border-bottom: 1px solid var(--border-subtle);
    }

    .stepper {
      display: flex;
      align-items: flex-end;
      gap: 0.375rem;
    }

    .stepper svg {
      width: 1rem;
      height: 1rem;
      fill: none;
      stroke: currentcolor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .row-select {
      flex: 1;
      min-width: 0;
    }

    .extra {
      display: flex;
      align-items: flex-end;
      gap: var(--space-2);
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--space-3);
      margin-top: var(--space-2);
    }

    .dot {
      flex: none;
      width: 1.25rem;
      height: 1.25rem;
      border: 1px solid var(--border-subtle);
      border-radius: 50%;
    }

    @media (width <= 40rem) {
      .row {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    @media (width >= 56rem) {
      .panel-grid {
        grid-template-columns: minmax(18rem, 22rem) minmax(0, 1fr);
      }
    }
  `,
})
export class AvatarPanelComponent implements AfterViewInit, OnDestroy {
  readonly closed = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('stageCanvas');
  private readonly i18n = inject(I18nPort);
  private readonly avatarModular = inject(AvatarModularService);
  private readonly logger = inject(LoggerService);

  protected readonly groups = GROUPS;
  protected readonly tab = signal(GROUPS[0].id);
  protected readonly webglAvailable = signal(true);

  protected readonly config = signal<AvatarModularConfig>(
    this.avatarModular.read() ?? sanitizeConfigModular({}),
  );

  // -------------------------------------------------------------
  // Native Three.js Preview Setup (harbor parity)
  // -------------------------------------------------------------
  private readonly AVATAR_TARGET_HEIGHT = 1.6;
  private readonly CANONICAL_BASE_HEIGHT = 0.5824;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private playerGroup: THREE.Group | null = null;
  private playerMesh: THREE.Object3D | null = null;
  private groundPet: THREE.Group | null = null;
  private playerMixer: THREE.AnimationMixer | null = null;
  private customAvatarBuild: AvatarBuild | null = null;
  private currentAvatarConfig: AvatarModularConfig | null = null;
  private generalAnims: THREE.AnimationClip[] | null = null;

  private animId = 0;
  private isDestroyed = false;
  private buildId = 0;
  private startTime = 0;
  private lastTime = 0;
  private resizeObserver: ResizeObserver | null = null;
  private cleanupListeners: (() => void) | null = null;

  // Camera framing matching Harbor avatar editor
  private readonly camPos = new THREE.Vector3(-4.35, 1.95, 6.2);
  private readonly camLook = new THREE.Vector3(-0.95, 1.15, 1.4);
  private readonly camFov = 44;
  private basePlayerRotY = 0;

  ngAfterViewInit(): void {
    const canvas =
      this.canvasRef()?.nativeElement ??
      this.host.nativeElement.querySelector<HTMLCanvasElement>('canvas');
    if (!canvas) return;

    this.initThree(canvas);
  }

  private initThree(canvas: HTMLCanvasElement): void {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(rect.width, 320);
    const h = Math.max(rect.height, 384);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a); // Slate-900 background

    this.camera = new THREE.PerspectiveCamera(this.camFov, w / h, 0.1, 100);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    } catch (err) {
      this.webglAvailable.set(false);
      this.logger.warn('[AvatarPanel] WebGL unsupported, 3D preview disabled:', err);
      return;
    }
    this.renderer.setSize(w, h, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Lighting (matching harbor warm daylight)
    const hemiLight = new THREE.HemisphereLight(0xffedd5, 0x0284c7, 1.25);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffedd5, 2.35);
    sunLight.position.set(-10, 16, 14);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.85);
    fillLight.position.set(10, 8, -8);
    this.scene.add(fillLight);

    // Dock platform matching harbor pedestal
    const platformGeo = new THREE.CylinderGeometry(1.6, 1.7, 0.4, 32);
    const platformMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.8,
      metalness: 0.2,
    });
    const platform = new THREE.Mesh(platformGeo, platformMat);
    platform.position.set(-0.95, 0.38, 1.4);
    platform.receiveShadow = true;
    this.scene.add(platform);

    this.playerGroup = new THREE.Group();
    this.scene.add(this.playerGroup);

    this.setupInteractions(canvas);
    this.setupResize(canvas);

    // Preload general animations and build initial avatar
    const loader = new GLTFLoader();
    loader
      .loadAsync('assets/harbor/world/characters/Rig_Medium_General.glb')
      .then(gltf => {
        if (this.isDestroyed) return;
        this.generalAnims = gltf.animations;
        void this.rebuildAvatar(this.config());
      })
      .catch(() => {
        if (!this.isDestroyed) {
          void this.rebuildAvatar(this.config());
        }
      });

    this.startTime = performance.now() * 0.001;
    this.lastTime = this.startTime;
    this.renderLoop();
  }

  private setupInteractions(canvas: HTMLCanvasElement): void {
    let isPointerDown = false;
    let lastX = 0;

    const onPointerDown = (e: PointerEvent): void => {
      isPointerDown = true;
      lastX = e.clientX;
    };

    const onPointerMove = (e: PointerEvent): void => {
      if (!isPointerDown || !this.playerMesh) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      this.playerMesh.rotation.y += dx * 0.012;
    };

    const onPointerUp = (): void => {
      isPointerDown = false;
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    this.cleanupListeners = (): void => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }

  private setupResize(canvas: HTMLCanvasElement): void {
    if (typeof ResizeObserver === 'undefined') return;
    this.resizeObserver = new ResizeObserver(() => {
      if (!this.renderer || !this.camera || this.isDestroyed) return;
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (!w || !h) return;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(this.camLook);
      this.renderer.setSize(w, h, false);
    });
    this.resizeObserver.observe(canvas);
  }

  private async rebuildAvatar(newConfig: AvatarModularConfig): Promise<void> {
    if (this.isDestroyed || !this.scene || !this.playerGroup) return;
    const currentId = ++this.buildId;

    try {
      const scaleFactor = this.AVATAR_TARGET_HEIGHT / this.CANONICAL_BASE_HEIGHT;

      // Fast-path: update in place
      if (
        this.customAvatarBuild?.updateInPlace &&
        this.currentAvatarConfig?.topStyle === newConfig.topStyle
      ) {
        const prevSnapshot = structuredClone(this.currentAvatarConfig);
        this.currentAvatarConfig = structuredClone(newConfig);
        await this.customAvatarBuild.updateInPlace(prevSnapshot, newConfig);
        if (currentId !== this.buildId || this.isDestroyed) return;

        const prevRotY = this.playerMesh ? this.playerMesh.rotation.y : this.basePlayerRotY;
        if (this.groundPet && this.groundPet !== this.customAvatarBuild.groundPet) {
          this.scene.remove(this.groundPet);
          this.groundPet = null;
        }
        if (this.customAvatarBuild.groundPet) {
          this.groundPet = this.customAvatarBuild.groundPet;
          this.groundPet.scale.setScalar(scaleFactor);
          this.groundPet.position.set(-0.95 + 0.38 * scaleFactor, 0.58, 1.4 + 0.18 * scaleFactor);
          this.groundPet.rotation.y = prevRotY - 0.35;
          if (!this.scene.children.includes(this.groundPet)) {
            this.scene.add(this.groundPet);
          }
        }
        return;
      }

      const newBuild = await this.avatarModular.buildAvatar(newConfig);
      if (currentId !== this.buildId || this.isDestroyed) {
        newBuild.detach();
        return;
      }

      const prevRotY = this.playerMesh ? this.playerMesh.rotation.y : this.basePlayerRotY;

      if (this.customAvatarBuild) {
        this.customAvatarBuild.detach();
        this.customAvatarBuild = null;
      }
      if (this.groundPet) {
        this.scene.remove(this.groundPet);
        this.groundPet = null;
      }
      if (this.playerMixer) {
        this.playerMixer.stopAllAction();
        this.playerMixer = null;
      }
      if (this.playerMesh && this.playerGroup.children.includes(this.playerMesh)) {
        this.playerGroup.remove(this.playerMesh);
      }

      this.customAvatarBuild = newBuild;
      this.currentAvatarConfig = structuredClone(newConfig);
      this.playerMesh = newBuild.group;

      if (this.customAvatarBuild.groundPet) {
        this.groundPet = this.customAvatarBuild.groundPet;
        this.scene.add(this.groundPet);
      }

      // Exact same scaling and framing as Harbor
      this.playerMesh.scale.setScalar(scaleFactor);
      if (this.groundPet) {
        this.groundPet.scale.setScalar(scaleFactor);
        this.groundPet.position.set(-0.95 + 0.38 * scaleFactor, 0.58, 1.4 + 0.18 * scaleFactor);
        this.groundPet.rotation.y = prevRotY - 0.35;
      }

      this.playerMesh.position.set(-0.95, 0.58, 1.4);
      this.playerMesh.rotation.y = prevRotY;

      this.playerMesh.traverse(c => {
        if (c instanceof THREE.Mesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });

      this.playerGroup.add(this.playerMesh);

      // Play Idle_A animation
      if (this.generalAnims) {
        const animTarget = this.customAvatarBuild.body ?? this.playerMesh;
        this.playerMixer = new THREE.AnimationMixer(animTarget);
        const idle =
          THREE.AnimationClip.findByName(this.generalAnims, 'Idle_A') ?? this.generalAnims[0];
        if (idle) this.playerMixer.clipAction(idle).play();
      }
    } catch (err) {
      this.logger.warn('[AvatarPanel] Failed to rebuild avatar:', err);
    }
  }

  /** Rotates the preview character when using ArrowLeft / ArrowRight keys. */
  protected onCanvasKeydown(e: KeyboardEvent): void {
    if (!this.playerMesh) return;
    const step = 0.15;
    if (e.key === 'ArrowLeft') {
      this.playerMesh.rotation.y -= step;
      e.preventDefault();
    } else if (e.key === 'ArrowRight') {
      this.playerMesh.rotation.y += step;
      e.preventDefault();
    }
  }

  private readonly renderLoop = (): void => {
    if (this.isDestroyed) return;
    this.animId = requestAnimationFrame(this.renderLoop);

    const now = performance.now() * 0.001;
    const dt = Math.min(0.1, now - (this.lastTime || now));
    this.lastTime = now;
    const time = now - (this.startTime || now);

    if (this.playerMixer) this.playerMixer.update(dt);
    if (this.customAvatarBuild?.tick) this.customAvatarBuild.tick(time, dt);

    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  };

  /** Label of an option, read in the active language. */
  protected optionLabel(option: AvatarOption): string {
    this.i18n.lang();
    return avatarOptionLabel(this.i18n, option);
  }

  /** Body zones as kit tabs, translated. */
  protected readonly tabItems = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return GROUPS.map(group => ({ id: group.id, label: this.i18n.t(group.label) }));
  });

  /** Options of a row or extra as kit select options, translated. */
  protected selectOptions(options: readonly AvatarOption[]): GenericSelectOption[] {
    return options.map(o => ({ value: o.value, label: this.optionLabel(o) }));
  }

  protected current(field: ConfigField): string {
    return String(this.config()[field]);
  }

  /** Whether a value is a colour (`#rrggbb`), which is what gets its own dot. */
  protected isHex(value: string): boolean {
    return value.startsWith('#');
  }

  /**
   * Colour of the dot next to an extra: the option's own swatch when it paints another colour
   * ("original" hair is black, not the white sentinel it stores), else the stored value itself.
   */
  protected swatchColor(extra: RowExtra, value: string): string {
    return extra.options.find(option => option.value === value)?.swatch ?? value;
  }

  /** Options of an extra select, plus the current value when it is not in the palette. */
  protected extraOptions(extra: RowExtra): readonly AvatarOption[] {
    const current = this.current(extra.field);
    return extra.options.some(o => o.value === current)
      ? extra.options
      : [...extra.options, { value: current, label: 'avatarPanel.custom' }];
  }

  /** Sets one config field (the controls are generic, so the value type is checked by the data). */
  protected setField(field: ConfigField, value: string): void {
    this.saveYPreview({ ...this.config(), [field]: value });
  }

  protected change(row: Row, value: string): void {
    if (row.apply === 'archetype') this.archetype(value);
    else if (row.apply === 'head') this.head(value);
    else this.setField(row.field, value);
  }

  /** Moves to the previous / next option of a row, wrapping around. */
  protected step(row: Row, direction: 1 | -1): void {
    const { options } = row;
    const index = options.findIndex(o => o.value === this.current(row.field));
    const next = options[(index + direction + options.length) % options.length];
    this.change(row, next.value);
  }

  /** Picks a random option for every piece and colour, then saves once. */
  protected randomize(): void {
    const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];
    const rows = GROUPS.flatMap(group => group.rows);
    // Archetype and head rewrite other pieces, so they go first and the rest overrides them.
    const ordered = [
      ...rows.filter(row => row.apply === 'archetype'),
      ...rows.filter(row => row.apply === 'head'),
      ...rows.filter(row => !row.apply),
    ];
    let next = this.config();
    for (const row of ordered) {
      const value = pick(row.options).value;
      if (row.apply === 'archetype') next = this.avatarModular.applyArchetype(next, value);
      else if (row.apply === 'head') next = this.avatarModular.applyHead(next, value);
      else next = { ...next, [row.field]: value };
      for (const extra of row.extras ?? []) {
        if (!extra.when || extra.when(next))
          next = { ...next, [extra.field]: pick(extra.options).value };
      }
    }
    this.saveYPreview(next);
  }

  /** Back to the default character. */
  protected reset(): void {
    this.saveYPreview(sanitizeConfigModular({}));
  }

  /** Archetype: propagates to head, torso, pants, shoes, hair and beard (same as the city). */
  protected archetype(characterClass: string): void {
    this.saveYPreview(this.avatarModular.applyArchetype(this.config(), characterClass));
  }

  /** Head: resets hair and adjusts beard (same as the city). */
  protected head(head: string): void {
    this.saveYPreview(this.avatarModular.applyHead(this.config(), head));
  }

  private saveYPreview(next: AvatarModularConfig): void {
    const saved = this.avatarModular.save(next);
    this.config.set(saved);
    void this.rebuildAvatar(saved);
  }

  ngOnDestroy(): void {
    this.isDestroyed = true;
    cancelAnimationFrame(this.animId);
    this.resizeObserver?.disconnect();
    this.cleanupListeners?.();

    if (this.customAvatarBuild) {
      this.customAvatarBuild.detach();
      this.customAvatarBuild = null;
    }
    if (this.playerMixer) {
      this.playerMixer.stopAllAction();
      this.playerMixer = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;

    // The saves are debounced: send the last one now so the world, which reads the backend on every
    // entry, does not show the previous avatar.
    this.avatarModular.flush();
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.closed.emit();
  }
}
