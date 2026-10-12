import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { SyncChannelService } from '../../data-access/roadmap/sync-channel.service';
import type { Biome, Section } from '../../domain/world-gen/world-types';
import { VisitService } from '../../data-access/roadmap/visit.service';
import { worldSectionOf } from '../../domain/world-gen/from-nodes';
import { genIslandsLayout } from '../../domain/world-gen/world-gen';
import { IslandDockCardComponent } from '../../ui/island-card/island-dock-card.component';
import { IslandHoverCardComponent } from '../../ui/island-card/island-hover-card.component';
import { Archipelago3dService, type ArchipelagoSection } from '../../engine/archipelago-3d.service';

import { GenericButton, GenericEmptyState } from '@2026-p4-fe/ui';

const MODE_STORAGE_KEY = 'educa_islands_mode';

// Map of the course's island archipelago: one island per section with its biome,
// interactive navigation by little boat and a dual selector (3D Diorama / 2.5D Nautical Chart).
@Component({
  selector: 'app-worlds-page',
  standalone: true,
  imports: [
    RouterLink,
    IslandHoverCardComponent,
    IslandDockCardComponent,
    GenericButton,
    GenericEmptyState,
  ],
  template: `
    @if (course(); as a) {
      <div class="worlds rm-dark" data-theme="dark">
        <!-- Top HUD Header -->
        <header class="worlds-header">
          <div class="worlds-heading">
            <a routerLink="/roadmap/student" class="worlds-back" title="Volver a mis clases">
              ← Mis clases
            </a>
            <div>
              <h1 class="worlds-title title-font">🌍 Archipiélago de {{ a.name }}</h1>
              <p class="worlds-subtitle">
                Zarpa en tu barquito por el mapa náutico 3D y explora cada isla.
              </p>
            </div>
          </div>

          <!-- View mode selector (3D map vs Nautical Chart) -->
          <div class="worlds-modes" role="tablist" aria-label="Modo de vista">
            <button
              (click)="changeMode('3d')"
              class="worlds-mode ui-font"
              [class.worlds-mode-on]="mode() === '3d'"
              role="tab"
              [attr.aria-selected]="mode() === '3d'"
              title="Vista Diorama 3D interactiva en tiempo real sobre el mapa náutico"
            >
              🗺️ Mapa 3D
            </button>
            <button
              (click)="changeMode('2.5d')"
              class="worlds-mode ui-font"
              [class.worlds-mode-on]="mode() === '2.5d'"
              role="tab"
              [attr.aria-selected]="mode() === '2.5d'"
              title="Vista Carta Náutica marítima ilustrada"
            >
              🧭 Carta Náutica
            </button>
          </div>

          <generic-button
            variant="gold"
            size="sm"
            title="Modificar tu personaje 3D"
            routerLink="/roadmap/student/avatar"
          >
            🧍 Mi personaje
          </generic-button>
        </header>

        <!-- Main Navigation Area -->
        <main class="worlds-stage">
          @if (mode() === '3d') {
            <!-- Three.js 3D Canvas -->
            <div class="worlds-3d" (pointerleave)="hoveredId.set(null)">
              <canvas #cv3d class="worlds-canvas"></canvas>
              <div class="worlds-hint ui-font">
                ⛵ Clic o arrastra en el agua para navegar · Clic en una isla para atracar
              </div>

              <!-- Glassmorphism Floating Card on Hover over the Island -->
              @if (hoveredSection(); as hu) {
                <app-island-hover-card
                  [section]="hu"
                  [emoji]="biomeEmoji(hu.biome)"
                  [biomeLabel]="biomeLabel(hu.biome)"
                  [complete]="complete(hu.id)"
                  [visited]="visitedOf(hu.id)"
                  [total]="attachmentsOf(hu.id)"
                  [x]="hoverPosClamped().x"
                  [y]="hoverPosClamped().y"
                  [above]="!hoverPosClamped().flipY"
                />
              }
            </div>
          } @else {
            <!-- Illustrated 2.5D Nautical Chart -->
            <div class="nautical-map-container">
              <div
                class="parchment-map"
                tabindex="0"
                (keydown.arrowright)="move(1)"
                (keydown.arrowdown)="move(1)"
                (keydown.arrowleft)="move(-1)"
                (keydown.arrowup)="move(-1)"
                (keydown.enter)="enter()"
                role="listbox"
                aria-label="Islas del archipiélago"
              >
                <svg
                  [attr.viewBox]="'0 0 ' + map().w + ' ' + map().h"
                  class="chart-svg"
                  role="presentation"
                >
                  <defs>
                    <radialGradient id="oceanShine" cx="50%" cy="50%" r="60%">
                      <stop offset="0%" stop-color="#fff8e7" stop-opacity="0.3" />
                      <stop offset="100%" stop-color="#1e3a8a" stop-opacity="0" />
                    </radialGradient>
                    <filter id="shadowDrop" x="-10%" y="-10%" width="130%" height="130%">
                      <feDropShadow
                        dx="3"
                        dy="5"
                        stdDeviation="4"
                        flood-color="#000000"
                        flood-opacity="0.4"
                      />
                    </filter>
                  </defs>

                  <!-- Decorative compass rose -->
                  <g
                    transform="translate(140, 110) scale(0.65)"
                    opacity="0.35"
                    pointer-events="none"
                  >
                    <circle
                      cx="0"
                      cy="0"
                      r="50"
                      fill="none"
                      stroke="#8b5a2b"
                      stroke-width="2"
                      stroke-dasharray="4 3"
                    />
                    <polygon points="0,-75 14,-14 0,0 -14,-14" fill="#8b5a2b" />
                    <polygon points="0,-75 0,0 -14,-14" fill="#582f0e" />
                    <polygon points="75,0 14,14 0,0 14,-14" fill="#8b5a2b" />
                    <polygon points="75,0 0,0 14,-14" fill="#582f0e" />
                    <polygon points="0,75 -14,14 0,0 14,14" fill="#8b5a2b" />
                    <polygon points="0,75 0,0 14,14" fill="#582f0e" />
                    <polygon points="-75,0 -14,-14 0,0 -14,14" fill="#8b5a2b" />
                    <polygon points="-75,0 0,0 -14,14" fill="#582f0e" />
                    <text
                      x="0"
                      y="-82"
                      text-anchor="middle"
                      font-family="serif"
                      font-weight="bold"
                      font-size="22"
                      fill="#582f0e"
                    >
                      N
                    </text>
                  </g>

                  <!-- Bathymetry curves and water ripples -->
                  @for (f of rows(); track f) {
                    <path
                      [attr.d]="wave(f)"
                      fill="none"
                      stroke="#a07844"
                      stroke-opacity="0.22"
                      stroke-width="2.5"
                      stroke-linecap="round"
                    />
                  }

                  <!-- Traced sea route -->
                  <path
                    [attr.d]="map().route"
                    fill="none"
                    stroke="#a06020"
                    stroke-opacity="0.6"
                    stroke-width="5"
                    stroke-dasharray="14 10"
                    stroke-linecap="round"
                  />

                  <!-- Archipelago Islands -->
                  @for (s of map().islands; track s.id) {
                    <g
                      (click)="choose(s.id)"
                      (dblclick)="enter()"
                      role="option"
                      tabindex="0"
                      [attr.aria-selected]="s.id === chosenId()"
                      [attr.aria-label]="nameOf(s.id)"
                      (keydown.enter)="choose(s.id); enter()"
                      class="island"
                    >
                      <!-- Outer beach -->
                      <circle
                        [attr.cx]="s.cx"
                        [attr.cy]="s.cy"
                        [attr.r]="s.r + 14"
                        [attr.fill]="beachColor(s.id)"
                        fill-opacity="0.95"
                        filter="url(#shadowDrop)"
                      />

                      <!-- Biome terrain -->
                      <circle
                        [attr.cx]="s.cx"
                        [attr.cy]="s.cy"
                        [attr.r]="s.r"
                        [attr.fill]="colorFor(s.id)"
                        stroke="#ffffff"
                        stroke-opacity="0.4"
                        stroke-width="3"
                      />

                      <!-- Completed or selected ring -->
                      @if (complete(s.id)) {
                        <circle
                          [attr.cx]="s.cx"
                          [attr.cy]="s.cy"
                          [attr.r]="s.r + 6"
                          fill="none"
                          stroke="#10b981"
                          stroke-width="5"
                        />
                      }
                      @if (s.id === chosenId()) {
                        <circle
                          [attr.cx]="s.cx"
                          [attr.cy]="s.cy"
                          [attr.r]="s.r + 6"
                          fill="none"
                          stroke="#8b5cf6"
                          stroke-width="6"
                          class="island-pulse"
                        />
                      }

                      <!-- Biome icon -->
                      <text
                        [attr.x]="s.cx"
                        [attr.y]="s.cy + 15"
                        text-anchor="middle"
                        font-size="44"
                      >
                        {{ emojiFor(s.id) }}
                      </text>

                      @if (complete(s.id)) {
                        <text
                          [attr.x]="s.cx + s.r - 8"
                          [attr.y]="s.cy - s.r + 22"
                          text-anchor="middle"
                          font-size="26"
                        >
                          ✅
                        </text>
                      }

                      <text
                        [attr.x]="s.cx"
                        [attr.y]="s.cy + s.r + 28"
                        text-anchor="middle"
                        font-size="22"
                        fill="#2b1a09"
                        font-weight="bold"
                        font-family="sans-serif"
                      >
                        {{ shortTitle(s.id) }}
                      </text>

                      <rect
                        [attr.x]="s.cx - 56"
                        [attr.y]="s.cy + s.r + 38"
                        width="112"
                        height="28"
                        rx="8"
                        fill="#3b2311"
                        fill-opacity="0.85"
                      />
                      <text
                        [attr.x]="s.cx"
                        [attr.y]="s.cy + s.r + 58"
                        text-anchor="middle"
                        font-size="18"
                        fill="#fef08a"
                      >
                        ⭐ {{ visitedOf(s.id) }}/{{ attachmentsOf(s.id) }}
                      </text>
                    </g>
                  }

                  <!-- Navigable 2.5D little boat -->
                  <g
                    class="boat-2d"
                    [attr.transform]="'translate(' + boat2dPos().x + ',' + boat2dPos().y + ')'"
                  >
                    <!-- Hull -->
                    <path
                      d="M-18,6 L-12,16 L12,16 L18,6 Z"
                      fill="#854d0e"
                      stroke="#451a03"
                      stroke-width="2.5"
                    />
                    <!-- Mast -->
                    <line x1="0" y1="6" x2="0" y2="-22" stroke="#451a03" stroke-width="3" />
                    <!-- Sail -->
                    <path
                      d="M0,-20 Q16,-8 0,4 Z"
                      fill="#ffffff"
                      stroke="#cbd5e1"
                      stroke-width="2"
                    />
                    <!-- Flag -->
                    <polygon points="0,-22 9,-18 0,-14" fill="#ef4444" />
                    <!-- Wake ripple -->
                    <path
                      d="M-22,14 Q-12,18 0,14 Q12,18 22,14"
                      fill="none"
                      stroke="#ffffff"
                      stroke-width="2.5"
                      stroke-linecap="round"
                    />
                  </g>
                </svg>
              </div>
            </div>
          }
        </main>

        <!-- Floating Glassmorphism Arcade Card (Bottom) -->
        @if (chosen(); as u) {
          <app-island-dock-card
            [section]="u"
            [emoji]="biomeEmoji(u.biome)"
            [biomeLabel]="biomeLabel(u.biome)"
            [complete]="complete(u.id)"
            [visited]="visitedOf(u.id)"
            [total]="attachmentsOf(u.id)"
            [docking]="docking()"
            [label]="enterLabel(u.id)"
            (enter)="enter()"
          />
        }

        <!-- Real-Time Notification Toast -->
        @if (toast()) {
          <div class="toast">
            <span>{{ toast() }}</span>
          </div>
        }
      </div>
    } @else {
      <generic-empty-state title="Archipiélago no encontrado">
        <generic-button action variant="cyan" size="sm" routerLink="/roadmap/student">
          Volver a Mis clases
        </generic-button>
      </generic-empty-state>
    }
  `,
  styles: `
    .nautical-map-container {
      background:
        radial-gradient(120% 90% at 50% 0%, #1e3a5f 0%, transparent 60%),
        linear-gradient(180deg, #0b1f3a 0%, #061224 100%);
    }

    .parchment-map {
      background: radial-gradient(circle at 50% 40%, #fdf6e2 0%, #faecd0 50%, #f1d7ac 100%);
      box-shadow:
        inset 0 0 40px rgba(92, 53, 17, 0.35),
        0 16px 36px rgba(0, 0, 0, 0.6);
    }

    .parchment-map:focus-visible {
      outline: 2px solid #8b5cf6;
      outline-offset: 4px;
    }

    svg g:focus-visible {
      outline: none;
    }

    svg g:focus-visible circle {
      stroke: #8b5cf6;
      stroke-width: 6;
    }

    :host {
      display: block;
    }

    .worlds {
      position: relative;
      display: flex;
      flex-direction: column;
      height: calc(100vh - var(--roadmap-navbar-h));
      overflow: hidden;
      background: #071326;
      color: #fff;
      user-select: none;
    }

    .worlds-header {
      position: relative;
      z-index: 20;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.625rem 1rem;
      background: rgb(10 25 47 / 0.9);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid rgb(255 255 255 / 0.1);
    }

    .worlds-heading {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .worlds-back {
      padding: 0.25rem 0.5rem;
      border-radius: 0.25rem;
      font:
        0.75rem/1 ui-monospace,
        monospace;
      color: #d1d5db;
      text-decoration: none;
    }

    .worlds-back:hover {
      color: #fff;
      background: rgb(255 255 255 / 0.1);
    }

    .worlds-title {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      font-size: 0.875rem;
      font-weight: 700;
      color: var(--accent-gold-fill);
    }

    .worlds-subtitle {
      display: none;
      font-size: 10px;
      color: #9ca3af;
    }

    .worlds-modes {
      display: flex;
      align-items: center;
      gap: 0.25rem;
      padding: 0.25rem;
      border-radius: 0.75rem;
      background: rgb(0 0 0 / 0.6);
      border: 1px solid rgb(255 255 255 / 0.15);
      box-shadow: inset 0 2px 4px rgb(0 0 0 / 0.3);
    }

    .worlds-mode {
      padding: 0.25rem 0.625rem;
      border: 0;
      border-radius: 0.5rem;
      background: transparent;
      font-size: 9px;
      color: #d1d5db;
      cursor: pointer;
      transition: all 0.15s;
    }

    .worlds-mode:hover {
      color: #fff;
    }

    .worlds-mode-on {
      background: var(--accent-primary-fill);
      color: #fff;
    }

    .worlds-stage {
      position: relative;
      flex: 1;
      min-height: 0;
      overflow: hidden;
    }

    .worlds-3d {
      position: relative;
      width: 100%;
      height: 100%;
    }

    .worlds-canvas {
      display: block;
      width: 100%;
      height: 100%;
      cursor: crosshair;
    }

    .worlds-canvas:active {
      cursor: grabbing;
    }

    .worlds-hint {
      position: absolute;
      top: 0.75rem;
      left: 0.75rem;
      z-index: 10;
      padding: 0.25rem 0.625rem;
      border-radius: 0.5rem;
      background: rgb(0 0 0 / 0.6);
      backdrop-filter: blur(4px);
      font-size: 8px;
      color: rgb(255 255 255 / 0.8);
      pointer-events: none;
    }

    .nautical-map-container {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 100%;
      padding: 1rem;
      overflow: auto;
    }

    .parchment-map {
      position: relative;
      width: 100%;
      max-width: 64rem;
      padding: 0.5rem;
      border: 4px solid #b48a4e;
      border-radius: 1rem;
    }

    .chart-svg {
      display: block;
      width: 100%;
      height: auto;
    }

    .island {
      cursor: pointer;
    }

    .island-pulse {
      animation: generic-pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
    }

    .boat-2d {
      transition: all 0.7s ease-out;
      pointer-events: none;
    }

    .toast {
      position: fixed;
      top: 4rem;
      left: 50%;
      z-index: 50;
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.5rem 1rem;
      border: 1px solid rgb(255 255 255 / 0.2);
      border-radius: 0.75rem;
      background: var(--accent-primary-fill);
      box-shadow: 0 25px 50px -12px rgb(0 0 0 / 0.5);
      backdrop-filter: blur(4px);
      font-size: 0.75rem;
      font-weight: 700;
      color: var(--text-primary);
      transform: translateX(-50%);
      animation: toast-bounce 1s infinite;
    }

    /* Bounces with a transform so it never triggers layout. Each step repeats the
       horizontal centering of .toast, which the animation would otherwise replace. */
    @keyframes toast-bounce {
      0%,
      100% {
        transform: translate(-50%, -0.25rem);
      }
      50% {
        transform: translate(-50%, 0);
      }
    }
    /* The global reduced-motion baseline cannot override the animation shorthand above
       (WCAG 2.2.2 / 2.3.3). The toast stays centred through its base transform. */
    @media (prefers-reduced-motion: reduce) {
      .toast {
        animation: none;
      }
    }
    @media (min-width: 640px) {
      .worlds-header {
        padding-inline: 1.5rem;
      }
      .worlds-title {
        font-size: 1rem;
      }
    }
    @media (min-width: 768px) {
      .worlds-subtitle {
        display: block;
      }
    }
  `,
})
export class WorldsPageComponent implements OnDestroy {
  readonly store = inject(RoadmapStore);
  /**
   * The open course as the archipelago draws it (phase 4b): each section of nodes translated to
   * towers and chests by `worldSectionOf`, so the islands, the boat and the 3D keep working as is.
   */
  protected readonly course = computed(() => {
    const roadmap = this.store.roadmap();
    return roadmap
      ? {
          id: roadmap.courseCohortId,
          name: roadmap.name,
          sections: roadmap.sections.map(worldSectionOf),
        }
      : null;
  });
  private readonly visits = inject(VisitService);
  private readonly router = inject(Router);
  protected readonly archipelago3d = inject(Archipelago3dService);
  private readonly syncChannel = inject(SyncChannelService);

  private readonly cv3d = viewChild<ElementRef<HTMLCanvasElement>>('cv3d');

  protected readonly courseId: string;
  protected readonly mode = signal<'3d' | '2.5d'>(this.detectModeInitial());
  protected readonly docking = signal(false);
  protected readonly toast = signal<string | null>(null);
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private syncSub?: Subscription;
  // Guards the automatic first init: `changeMode()` still starts the engine on its own (with its
  // own setTimeout) whenever the teacher toggles back into 3D by hand.
  private engineStarted = false;
  // What the 3D engine last drew (see `progressKey`), to skip rebuilding identical islands.
  private drawnProgressKey = '';

  protected readonly chosenId = signal<string | null>(null);
  protected readonly chosen = computed(
    () => this.course()?.sections.find(x => x.id === this.chosenId()) ?? null,
  );

  protected readonly hoveredId = signal<string | null>(null);
  protected readonly hoverPos = signal<{ x: number; y: number }>({ x: 0, y: 0 });
  protected readonly hoveredSection = computed(() => {
    const id = this.hoveredId();
    if (!id) return null;
    return this.course()?.sections.find(u => u.id === id) ?? null;
  });
  protected readonly hoverPosClamped = computed(() => {
    const { x, y } = this.hoverPos();
    if (typeof window === 'undefined') return { x, y, flipY: false };
    const w = window.innerWidth || 800;
    const clampedX = Math.max(160, Math.min(w - 160, x));
    const flipY = y < 190;
    return { x: clampedX, y, flipY };
  });

  protected readonly map = computed(() => {
    const sections = this.course()?.sections ?? [];
    return genIslandsLayout(
      sections.map(u => ({ id: u.id, attachments: this.attachmentsOf(u.id) })),
    );
  });

  protected readonly rows = computed(() => {
    const n = this.map().islands.length;
    return Array.from({ length: Math.ceil(n / 3) }, (_, f) => f);
  });

  // Position of the animated little boat on the 2.5D Nautical Chart
  protected readonly boat2dPos = computed(() => {
    const eid = this.chosenId();
    const isl = this.map().islands.find(s => s.id === eid) ?? this.map().islands[0];
    if (!isl) return { x: 200, y: 150 };
    // Located next to the island's edge
    return { x: isl.cx + isl.r * 0.8, y: isl.cy + isl.r * 0.4 };
  });

  constructor() {
    const id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
    this.courseId = id;
    this.store.open(id);
    this.chosenId.set(this.course()?.sections[0]?.id ?? null);

    // Listen to section updates emitted by the teacher in real time
    this.syncSub = this.syncChannel.events$.subscribe(msg => {
      if (msg.type === 'course_updated' && msg.courseId === this.courseId) {
        this.reloadCourseHot();
      }
    });

    // First automatic start of the 3D engine. `store.open(id)` above is an HTTP call: `course()`
    // (and the canvas behind its `@if`) are not there yet on the tick ngAfterViewInit used to run
    // on, so the engine never started until the teacher toggled the view mode by hand (which does
    // work, since `changeMode()` waits for the canvas with its own setTimeout). This effect keeps
    // re-checking both `course()` and the `cv3d` viewChild until they are both ready, then starts
    // it once — same fix, without depending on a fixed delay.
    effect(() => {
      if (this.engineStarted || this.mode() !== '3d') return;
      if (!this.course() || !this.cv3d()) return;
      this.engineStarted = true;
      this.startEngine3d();
    });

    // The student's real progress (RoadmapStore.completedNodeIds) arrives after the islands are
    // drawn and changes after each reading: repaint which ones are complete without a reload.
    // `updateSections` rebuilds every island (the screen hitches), so it only runs when what the
    // islands show actually changed, not on every progress refetch.
    effect(() => {
      this.store.completedNodeIds();
      if (!this.engineStarted || this.mode() !== '3d') return;
      untracked(() => {
        const sections = this.sections3d();
        const key = this.progressKey(sections);
        if (key === this.drawnProgressKey) return;
        this.drawnProgressKey = key;
        this.archipelago3d.updateSections(sections);
      });
    });
  }

  ngOnDestroy(): void {
    this.syncSub?.unsubscribe();
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.archipelago3d.destroy();
  }

  private reloadCourseHot(): void {
    this.store.open(this.courseId);
    const currentSections = this.course()?.sections ?? [];

    if (this.mode() === '3d') {
      const sections = this.sections3d();
      this.drawnProgressKey = this.progressKey(sections);
      this.archipelago3d.updateSections(sections);
    }

    if (!currentSections.some(u => u.id === this.chosenId())) {
      this.chosenId.set(currentSections[0]?.id ?? null);
    }

    this.showToast('🗺️ Archipiélago actualizado');
  }

  private showToast(msg: string): void {
    this.toast.set(msg);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast.set(null);
    }, 3200);
  }

  private detectModeInitial(): '3d' | '2.5d' {
    if (typeof window === 'undefined') return '2.5d';
    try {
      const saved = localStorage.getItem(MODE_STORAGE_KEY);
      if (saved === '3d' || saved === '2.5d') return saved;
      // Test whether the environment supports WebGL (for compatibility in headless tests)
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') ?? canvas.getContext('experimental-webgl');
      if (!gl) return '2.5d';
    } catch {
      return '2.5d';
    }
    return '3d';
  }

  protected changeMode(m: '3d' | '2.5d'): void {
    this.mode.set(m);
    try {
      localStorage.setItem(MODE_STORAGE_KEY, m);
    } catch {
      /* Storage unavailable: the preference is just not persisted. */
    }

    if (m === '3d') {
      setTimeout(() => this.startEngine3d(), 50);
    } else {
      this.archipelago3d.destroy();
    }
  }

  private startEngine3d(): void {
    const canvas = this.cv3d()?.nativeElement;
    if (!canvas || !this.course()) return;

    const sections = this.sections3d();
    this.drawnProgressKey = this.progressKey(sections);
    this.archipelago3d.init(
      canvas,
      sections,
      {
        onSelect: id => this.choose(id, true),
        onDock: id => this.choose(id, false),
        onHover: (id, x, y) => {
          this.hoveredId.set(id);
          if (id && x !== undefined && y !== undefined) {
            this.hoverPos.set({ x, y });
          }
        },
      },
      this.chosenId() ?? undefined,
    );
  }

  @HostListener('window:resize')
  protected onResize(): void {
    const canvas = this.cv3d()?.nativeElement;
    if (canvas && this.mode() === '3d') {
      this.archipelago3d.resize(canvas.clientWidth, canvas.clientHeight);
    }
  }

  @HostListener('document:keydown', ['$event'])
  protected onKeyGlobal(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    // Keys 1-9 to select islands quickly
    const num = parseInt(e.key, 10);
    const sections = this.course()?.sections ?? [];
    if (!isNaN(num) && num >= 1 && num <= sections.length) {
      this.choose(sections[num - 1].id, true);
    } else if (e.key === 'Enter') {
      this.enter();
    }
  }

  protected choose(id: string, navigate = true): void {
    const prev = this.chosenId();
    this.chosenId.set(id);
    if (this.mode() === '3d' && navigate && prev !== id && !this.docking()) {
      this.archipelago3d.sailToward(id);
    }
  }

  protected move(dir: 1 | -1): void {
    const ids = this.course()?.sections.map(u => u.id) ?? [];
    if (ids.length === 0) return;
    const i = ids.indexOf(this.chosenId() ?? '');
    const nextId = ids[(i + dir + ids.length) % ids.length];
    this.choose(nextId, true);
  }

  protected enter(): void {
    const a = this.course();
    const uid = this.chosenId();
    if (!a || !uid || this.docking()) return;

    if (this.mode() === '3d') {
      if (this.archipelago3d.isDockedIn(uid)) {
        void this.router.navigate(['/roadmap/play', a.id, uid]);
      } else {
        this.docking.set(true);
        this.archipelago3d.sailYDock(uid, () => {
          this.docking.set(false);
          void this.router.navigate(['/roadmap/play', a.id, uid]);
        });
      }
    } else {
      void this.router.navigate(['/roadmap/play', a.id, uid]);
    }
  }

  protected wave(row: number): string {
    const y = 60 + row * 270;
    return `M80,${y} q40,-16 80,0 t80,0 t80,0 t80,0 t80,0 t80,0 t80,0 t80,0 t80,0 t80,0 t80,0 t80,0`;
  }

  private section(id: string): Section | undefined {
    return this.course()?.sections.find(x => x.id === id);
  }

  protected nameOf(id: string): string {
    return this.section(id)?.title ?? id;
  }

  protected shortTitle(id: string): string {
    const t = this.nameOf(id);
    return t.length > 22 ? t.slice(0, 21) + '…' : t;
  }

  protected colorFor(id: string): string {
    const b = this.section(id)?.biome;
    if (b === 'desert') return '#f59e0b';
    if (b === 'snow') return '#e0f2fe';
    if (b === 'lava') return '#1f242d';
    if (b === 'space') return '#475569';
    if (b === 'japan') return '#f43f5e';
    if (b === 'zombie') return '#5d634f';
    if (b === 'cyberpunk') return '#2b0a4a';
    if (b === 'cemetery') return '#4f5d58';
    if (b === 'pirate') return '#0891b2';
    return this.section(id)?.color ?? '#22c55e';
  }

  protected beachColor(id: string): string {
    const b = this.section(id)?.biome;
    if (b === 'lava') return '#44403c';
    if (b === 'space') return '#9ca3af';
    if (b === 'cyberpunk') return '#00e5ff';
    if (b === 'snow') return '#bae6fd';
    if (b === 'japan') return '#fecdd3';
    if (b === 'zombie') return '#4d5242';
    if (b === 'cemetery') return '#6f7480';
    if (b === 'pirate') return '#ead9a0';
    return '#fde68a';
  }

  protected emojiFor(id: string): string {
    return this.biomeEmoji(this.section(id)?.biome);
  }

  private attachmentIds(sectionId: string): string[] {
    const u = this.section(sectionId);
    return u?.modules.flatMap(m => m.attachments.map(x => x.id)) ?? [];
  }

  protected attachmentsOf(sectionId: string): number {
    return this.attachmentIds(sectionId).length;
  }

  protected biomeEmoji(biome: Biome | undefined): string {
    if (biome === 'desert') return '🏜️';
    if (biome === 'snow') return '❄️';
    if (biome === 'lava') return '🌋';
    if (biome === 'space') return '🚀';
    if (biome === 'japan') return '⛩️';
    if (biome === 'zombie') return '🧟';
    if (biome === 'cyberpunk') return '🌃';
    if (biome === 'cemetery') return '🪦';
    if (biome === 'pirate') return '🏝️';
    return '🌿';
  }

  protected biomeLabel(biome: Biome | undefined): string {
    if (biome === 'desert') return 'Desert';
    if (biome === 'snow') return 'Snow';
    if (biome === 'lava') return 'Lava';
    if (biome === 'space') return 'Moon';
    if (biome === 'japan') return 'Japón';
    if (biome === 'zombie') return 'Zombie';
    if (biome === 'cyberpunk') return 'Cyberpunk';
    if (biome === 'cemetery') return 'Cementerio';
    if (biome === 'pirate') return 'Isla pirata';
    return 'Pradera';
  }

  /** Islands as the 3D engine draws them, with the student's current progress. */
  private sections3d(): ArchipelagoSection[] {
    return (this.course()?.sections ?? []).map(u => ({
      id: u.id,
      title: u.title,
      biome: u.biome,
      attachments: this.attachmentsOf(u.id),
      visited: this.visitedOf(u.id),
      complete: this.complete(u.id),
    }));
  }

  /** Fingerprint of the islands as drawn: equal keys mean `updateSections` would change nothing. */
  private progressKey(sections: ArchipelagoSection[]): string {
    return JSON.stringify(sections);
  }

  /**
   * Chests read in the section: the backend's completed nodes (HU-06, on any device) plus what
   * this browser marked before the reading reached the backend.
   */
  protected visitedOf(sectionId: string): number {
    const a = this.course();
    if (!a) return 0;
    const done = new Set([...this.visits.list(a.id), ...this.store.completedNodeIds()]);
    return this.attachmentIds(sectionId).filter(id => done.has(id)).length;
  }

  /** Text of the button of the island card, depending on whether the boat is already docked there. */
  protected enterLabel(sectionId: string): string {
    return this.mode() === '3d' && !this.archipelago3d.isDockedIn(sectionId)
      ? '⛵ ZARPAR HACIA ESTA ISLA →'
      : '⛵ ZARPAR / ENTRAR A LA ISLA →';
  }

  /**
   * Same rule as inside the island (hex-world-page `allComplete`): every chest read and every
   * tower passed. Counting only the chests marked an island complete after its readings, with its
   * challenges still pending.
   */
  protected complete(sectionId: string): boolean {
    const a = this.course();
    const towers = this.section(sectionId)?.modules.map(m => m.id) ?? [];
    if (!a || towers.length === 0) return false;
    const passed = new Set([...this.visits.passed(a.id), ...this.store.completedNodeIds()]);
    return (
      this.visitedOf(sectionId) >= this.attachmentsOf(sectionId) &&
      towers.every(id => passed.has(id))
    );
  }
}
