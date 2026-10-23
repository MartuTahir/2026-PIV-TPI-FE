import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  type Signal,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, catchError, map, of } from 'rxjs';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { SyncChannelService } from '../../data-access/roadmap/sync-channel.service';
import type { Biome, Section } from '../../domain/world-gen/world-types';
import { VisitService } from '../../data-access/roadmap/visit.service';
import { isContentStretch, worldSectionOf } from '../../domain/world-gen/from-nodes';
import {
  sectionLockState,
  unitLockMessage,
  unitLockOf,
  unitLockReasonKey,
} from '../../domain/unlock-rules';
import { unitOverviewsOf } from '../../domain/unit-overview';
import { IslandDockCardComponent } from '../../ui/island-card/island-dock-card.component';
import { IslandHoverCardComponent } from '../../ui/island-card/island-hover-card.component';
import { UnitOrderPanelComponent } from '../../ui/unit-order/unit-order-panel.component';
import {
  Archipelago3dService,
  type ArchipelagoSection,
  type ArchipelagoAtmosphere,
} from '../../engine/archipelago-3d.service';
import { ArchipelagoDockService } from '../../data-access/session/archipelago-dock.service';

import {
  GenericButton,
  GenericEmptyState,
  GenericPageLoading,
  GenericSegmented,
  type GenericSegmentedOption,
  GenericSelect,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

/** Whether the browser can draw the 3D archipelago; without WebGL the page shows a notice. */
function supportsWebgl(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl') ?? canvas.getContext('experimental-webgl'));
  } catch {
    return false;
  }
}

// Map of the course's island archipelago: one island per section with its biome and
// interactive navigation by little boat on the 3D diorama.
@Component({
  selector: 'app-worlds-page',
  standalone: true,
  host: {
    '[attr.data-shell-mode]': "'fullbleed'",
    '[attr.data-shell-fullbleed]': "''",
  },
  imports: [
    RouterLink,
    IslandHoverCardComponent,
    IslandDockCardComponent,
    UnitOrderPanelComponent,
    GenericButton,
    GenericEmptyState,
    GenericPageLoading,
    GenericSegmented,
    GenericSelect,
    TPipe,
  ],
  template: `
    @if (course()) {
      <div class="worlds rm-dark" data-theme="dark">
        <!-- Top HUD Header -->
        <header class="worlds-header">
          <div class="worlds-heading">
            <a routerLink="/courses" class="worlds-back" [title]="'worldsPage.backTitle' | t">
              {{ 'worldsPage.back' | t }}
            </a>
            <div>
              <h1 class="worlds-title">
                {{ 'worldsPage.title' | t: { name: courseName() } }}
              </h1>
            </div>
          </div>
          @if (groupOptions().length > 1) {
            <!-- A student in several groups picks which one to see (HU-44, T-33.1). -->
            <div class="worlds-group">
              <generic-select
                [label]="'worldsPage.groupLabel' | t"
                [options]="groupOptions()"
                [value]="store.selectedGroupId() ?? ''"
                (valueChange)="store.selectGroup($event)"
              />
            </div>
          }
        </header>

        <!-- Main Navigation Area -->
        <main class="worlds-stage">
          @if (webgl) {
            <!-- Three.js 3D Canvas -->
            <div class="worlds-3d" (pointerleave)="hoveredId.set(null)">
              <canvas #cv3d class="worlds-canvas"></canvas>
              <div class="worlds-hint">
                {{ 'worldsPage.hint' | t }}
              </div>

              <!-- Atmosphere Floating Controls HUD -->
              <div
                class="worlds-atmosphere-overlay"
                role="toolbar"
                [attr.aria-label]="'worldsPage.controlsAria' | t"
              >
                <generic-segmented
                  size="sm"
                  [label]="'worldsPage.atmosphereAria' | t"
                  [options]="atmosphereOptions()"
                  [value]="atmosphere()"
                  (valueChange)="onAtmosphereChange($event)"
                />
              </div>

              <!-- Glassmorphism Floating Card on Hover over the Island -->
              @if (hoveredSection(); as hu) {
                <app-island-hover-card
                  [section]="hu"
                  [emoji]="biomeEmoji(hu.biome)"
                  [complete]="complete(hu.id)"
                  [visited]="visitedOf(hu.id)"
                  [total]="attachmentsOf(hu.id)"
                  [x]="hoverPosClamped().x"
                  [y]="hoverPosClamped().y"
                  [above]="!hoverPosClamped().flipY"
                  [lockMessage]="lockMessage(hu.id)"
                />
              }
            </div>
          } @else {
            <generic-empty-state [title]="'worldsPage.no3d' | t" />
          }

          <!-- Explicit order of the units, with why a locked one cannot be entered yet. -->
          @if (unitOrder().length > 0) {
            <div class="worlds-order">
              <app-unit-order-panel [units]="unitOrder()" (picked)="chooseFromOrder($event)" />
            </div>
          }
        </main>

        <!-- Floating Glassmorphism Arcade Card (Bottom) -->
        @if (chosen(); as u) {
          <app-island-dock-card
            [section]="u"
            [emoji]="biomeEmoji(u.biome)"
            [complete]="complete(u.id)"
            [visited]="visitedOf(u.id)"
            [total]="attachmentsOf(u.id)"
            [docking]="docking()"
            [label]="enterLabel(u.id)"
            [lockedMessage]="lockMessage(u.id)"
            [nextStep]="nextStep(u.id)"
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
    } @else if (store.roadmapStatus() === 'group-required') {
      <div class="worlds-group-pick">
        <generic-empty-state
          [title]="'worldsPage.groupPickTitle' | t"
          [description]="'worldsPage.groupPickBody' | t"
        />
        <generic-select
          [label]="'worldsPage.groupLabel' | t"
          [placeholder]="'worldsPage.groupPlaceholder' | t"
          [options]="groupOptions()"
          value=""
          (valueChange)="store.selectGroup($event)"
        />
      </div>
    } @else if (store.roadmapStatus() === 'missing') {
      <generic-empty-state [title]="'worldsPage.notFound' | t">
        <generic-button action variant="primary" size="sm" routerLink="/courses">
          {{ 'worldsPage.backToClasses' | t }}
        </generic-button>
      </generic-empty-state>
    } @else if (store.roadmapStatus() === 'error') {
      <generic-empty-state [title]="'worldsPage.loadError' | t">
        <generic-button action variant="secondary" size="sm" (click)="store.reload()">
          {{ 'worldsPage.retry' | t }}
        </generic-button>
      </generic-empty-state>
    } @else {
      <generic-page-loading [title]="'worldsPage.loading' | t" [level]="1" />
    }
  `,
  styles: `
    :host {
      display: block;
      flex: 1;
      width: 100%;
      height: 100%;
      min-height: 0;
    }

    .worlds {
      position: relative;
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: var(--tpi-bg);
      color: var(--tpi-text);
      user-select: none;
    }

    .worlds-header {
      position: relative;
      z-index: 20;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      padding: 0.625rem 1rem;
      background: color-mix(in srgb, var(--tpi-surface) 90%, transparent);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid color-mix(in srgb, var(--tpi-text) 10%, transparent);
    }

    .worlds-group {
      min-width: 12rem;
    }

    .worlds-group-pick {
      display: grid;
      gap: 1rem;
      max-width: 28rem;
      margin: 0 auto;
      padding: 3rem 1.5rem;
    }

    .worlds-heading {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }

    .worlds-back {
      padding: var(--space-1) var(--space-2);
      border-radius: var(--tpi-radius-sm, 0.25rem);
      font-family: var(--font-ui);
      font-size: var(--fs-body-sm);
      line-height: 1;
      color: var(--tpi-text-secondary);
      text-decoration: none;
    }

    .worlds-back:hover {
      color: var(--tpi-text);
      background: color-mix(in srgb, var(--tpi-text) 10%, transparent);
    }

    .worlds-title {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      font-family: var(--font-display);
      font-size: var(--fs-h4);
      font-weight: 700;
      color: var(--accent-gold-fill);
    }

    .worlds-stage {
      position: relative;
      flex: 1;
      min-height: 0;
      overflow: hidden;
    }

    /* Order of the units: a panel over the diorama, collapsed by the student when it covers too
       much of the map. Its own height is capped so the dock card stays reachable. */
    .worlds-order {
      position: absolute;
      top: 2.75rem;
      left: var(--space-3);
      z-index: 15;
      width: min(22rem, calc(100% - 1.5rem));
      max-height: min(24rem, calc(100% - 11rem));
      overflow-y: auto;
      border-radius: var(--radius-card);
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
      top: var(--tpi-space-3, 0.75rem);
      left: var(--tpi-space-3, 0.75rem);
      z-index: 10;
      padding: var(--tpi-space-1, 0.25rem) var(--tpi-space-3, 0.625rem);
      border-radius: var(--tpi-radius-md, 0.5rem);
      background: color-mix(in srgb, var(--tpi-bg) 60%, transparent);
      backdrop-filter: blur(4px);
      font-family: var(--font-ui);
      font-size: var(--fs-micro);
      color: color-mix(in srgb, var(--tpi-text) 80%, transparent);
      pointer-events: none;
    }

    .worlds-atmosphere-overlay {
      position: absolute;
      top: var(--tpi-space-3, 0.75rem);
      right: var(--tpi-space-3, 0.75rem);
      z-index: 20;
      display: flex;
      align-items: center;
      gap: var(--tpi-space-2, 0.5rem);
      pointer-events: auto;
    }

    .toast {
      position: fixed;
      top: 4rem;
      left: 50%;
      z-index: 50;
      display: flex;
      align-items: center;
      gap: var(--space-2);
      padding: var(--space-2) var(--space-4);
      border: 1px solid color-mix(in srgb, var(--tpi-text) 20%, transparent);
      border-radius: var(--tpi-radius-lg, 0.75rem);
      background: var(--accent-primary-fill);
      box-shadow: var(--shadow-card);
      backdrop-filter: blur(4px);
      font-size: var(--fs-micro);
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
        padding-inline: var(--space-5);
      }
      .worlds-title {
        font-size: var(--fs-h3);
      }
    }
  `,
})
export class WorldsPageComponent implements OnDestroy {
  private readonly i18n = inject(I18nPort);
  readonly store = inject(RoadmapStore);
  /** Groups of the student, as options of the selector (HU-44, T-33.1). */
  protected readonly groupOptions = computed<GenericSelectOption[]>(() =>
    this.store.availableGroups().map(group => ({ value: group.id, label: group.name })),
  );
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
          sections: roadmap.sections.map(section => worldSectionOf(section)),
        }
      : null;
  });
  private readonly visits = inject(VisitService);
  private readonly router = inject(Router);
  protected readonly archipelago3d = inject(Archipelago3dService);
  private readonly syncChannel = inject(SyncChannelService);
  /** Where the boat was docked: coming back from a unit puts it there, not at the start. */
  private readonly docks = inject(ArchipelagoDockService);

  private readonly cv3d = viewChild<ElementRef<HTMLCanvasElement>>('cv3d');

  protected readonly courseId: string;
  /** Without WebGL the 3D archipelago cannot be drawn: the page shows a notice instead. */
  protected readonly webgl = supportsWebgl();
  /** Course name from Courses (the roadmap only knows the cohort id); empty until it arrives. */
  protected readonly courseName: Signal<string>;
  protected readonly atmosphere = signal<ArchipelagoAtmosphere>('day');
  protected readonly docking = signal(false);
  protected readonly toast = signal<string | null>(null);
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private syncSub?: Subscription;
  // Guards the automatic first init of the 3D engine.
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

  constructor() {
    const id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
    this.courseId = id;
    this.courseName = toSignal(
      inject(CoursesService)
        .getCohortById(id)
        .pipe(
          map(cohort => cohortDisplayName(cohort)),
          catchError(() => of('')),
        ),
      { initialValue: '' },
    );
    this.store.open(id);
    this.chosenId.set(this.startingIsland());

    // Listen to section updates emitted by the teacher in real time
    this.syncSub = this.syncChannel.events$.subscribe(msg => {
      if (msg.type === 'course_updated' && msg.courseId === this.courseId) {
        this.reloadCourseHot();
      }
    });

    // First start of the 3D engine. `store.open(id)` above is an HTTP call: `course()` (and the
    // canvas behind its `@if`) are not there yet on the first tick, so this effect keeps
    // re-checking both `course()` and the `cv3d` viewChild until they are both ready, then starts
    // it once, without depending on a fixed delay.
    effect(() => {
      if (this.engineStarted || !this.webgl) return;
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
      this.i18n.lang();
      // Switching groups brings another roadmap: when it lands after the progress, the islands of
      // the previous group must not stay on screen (T-33.1).
      this.course();
      if (!this.engineStarted) return;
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

    if (this.engineStarted) {
      const sections = this.sections3d();
      this.drawnProgressKey = this.progressKey(sections);
      this.archipelago3d.updateSections(sections);
    }

    if (!currentSections.some(u => u.id === this.chosenId())) {
      this.chosenId.set(currentSections[0]?.id ?? null);
    }

    this.showToast(this.i18n.t('worldsPage.updated'));
  }

  private showToast(msg: string): void {
    this.toast.set(msg);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast.set(null);
    }, 3200);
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
        onDock: id => {
          this.docks.remember(this.courseId, id);
          this.choose(id, false);
        },
        onDeselect: () => this.closeCard(),
        onHover: (id, x, y) => {
          this.hoveredId.set(id);
          if (id && x !== undefined && y !== undefined) {
            this.hoverPos.set({ x, y });
          }
        },
      },
      // The chosen island, or the one the boat was docked at before entering a unit
      this.chosenId() ?? this.docks.lastOf(this.courseId),
    );
  }

  @HostListener('window:resize')
  protected onResize(): void {
    const canvas = this.cv3d()?.nativeElement;
    if (canvas && this.engineStarted) {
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
    } else if (e.key === 'Escape') {
      this.closeCard();
    }
  }

  /**
   * Island the archipelago opens on: the one the boat was docked at before entering a unit, if the
   * course still has it, or the first one.
   */
  private startingIsland(): string | null {
    const sections = this.course()?.sections ?? [];
    const last = this.docks.lastOf(this.courseId);
    return sections.find(u => u.id === last)?.id ?? sections[0]?.id ?? null;
  }

  /**
   * Closes the unit's card: a click outside the islands, or Escape. Never while the boat docks to
   * open that unit, so the trip is not left without its card.
   */
  protected closeCard(): void {
    if (this.docking()) return;
    this.chosenId.set(null);
  }

  protected choose(id: string, navigate = true): void {
    const prev = this.chosenId();
    this.chosenId.set(id);
    if (this.engineStarted && navigate && prev !== id && !this.docking()) {
      this.archipelago3d.sailToward(id);
    }
  }

  protected enter(): void {
    const a = this.course();
    const uid = this.chosenId();
    if (!a || !uid || this.docking()) return;
    // A unit that waits for others is not entered: the card already says which ones.
    if (this.lockMessage(uid)) return;
    // Back from the unit, the boat waits at its island
    this.docks.remember(a.id, uid);

    // Without the 3D engine there is no boat to sail: the dock card enters the island directly.
    if (this.engineStarted) {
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

  /**
   * What the student has to complete before entering the unit, or null when it is open. The lock is
   * derived on the front (graph + progress + the unit's rules), so an island with no accessible node
   * cannot be sailed to either, not only from a direct link.
   */
  protected lockMessage(sectionId: string): string | null {
    this.i18n.lang();
    const section = this.store.sectionById(sectionId);
    const roadmap = this.store.roadmap();
    const progress = this.store.progress();
    if (!section || !roadmap || !progress) return null;
    const state = sectionLockState(section, roadmap, progress);
    if (!state.locked) return null;
    const lock = unitLockOf(this.store.sections(), progress, sectionId);
    if (lock) {
      const message = unitLockMessage(lock);
      return this.i18n.t(message.key, message.params);
    }
    return this.i18n.t(unitLockReasonKey(state.reason));
  }

  protected isLocked(sectionId: string): boolean {
    return this.lockMessage(sectionId) !== null;
  }

  /**
   * Units of the course in their explicit order (`Section.order`), with the state the student sees
   * and, for a locked one, why it is closed and what to do next. The order is the one the course
   * list edits, so the student reads which unit comes before which instead of guessing it.
   */
  protected readonly unitOrder = computed(() => {
    const roadmap = this.store.roadmap();
    const progress = this.store.progress();
    return roadmap && progress ? unitOverviewsOf(roadmap.sections, roadmap, progress) : [];
  });

  /** What the student has to do to open the unit, or null when it is open or complete. */
  protected nextStep(sectionId: string): string | null {
    this.i18n.lang();
    const unit = this.unitOrder().find(candidate => candidate.id === sectionId);
    if (!unit?.nextStep) return null;
    return this.i18n.t(unit.nextStep.key, unit.nextStep.params);
  }

  /** Picks a unit from the order list: the boat sails there and its card opens, as on the map. */
  protected chooseFromOrder(id: string): void {
    this.choose(id, true);
  }

  protected readonly atmosphereOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'day', label: this.i18n.t('worldsPage.day') },
      { value: 'sunset', label: this.i18n.t('worldsPage.sunset') },
      { value: 'night', label: this.i18n.t('worldsPage.night') },
    ];
  });

  protected onAtmosphereChange(value: string): void {
    if (value === 'day' || value === 'sunset' || value === 'night') {
      this.setAtmosphere(value);
    }
  }

  protected setAtmosphere(mode: ArchipelagoAtmosphere): void {
    this.atmosphere.set(mode);
    if (this.engineStarted) {
      this.archipelago3d.setAtmosphere(mode);
    }
  }

  private section(id: string): Section | undefined {
    return this.course()?.sections.find(x => x.id === id);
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

  /** Islands as the 3D engine draws them, with the student's current progress. */
  private sections3d(): ArchipelagoSection[] {
    return (this.course()?.sections ?? []).map(u => ({
      id: u.id,
      title: u.title,
      biome: u.biome,
      attachments: this.attachmentsOf(u.id),
      visited: this.visitedOf(u.id),
      complete: this.complete(u.id),
      locked: this.isLocked(u.id),
    }));
  }

  /** Fingerprint of the islands as drawn: equal keys mean `updateSections` would change nothing. */
  private progressKey(sections: ArchipelagoSection[]): string {
    return `${this.i18n.lang()}:${JSON.stringify(sections)}`;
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
    this.i18n.lang();
    return this.i18n.t(
      this.engineStarted && !this.archipelago3d.isDockedIn(sectionId)
        ? 'worldsPage.enterDock'
        : 'worldsPage.enterIn',
    );
  }

  /**
   * Same rule as inside the island (hex-world-page `allComplete`): every chest read and every
   * tower passed. Counting only the chests marked an island complete after its readings, with its
   * challenges still pending.
   */
  protected complete(sectionId: string): boolean {
    const a = this.course();
    const towers =
      this.section(sectionId)
        ?.modules.map(m => m.id)
        .filter(id => !isContentStretch(id)) ?? [];
    // A unit without challenges completes by reading its chests: it has none to pass.
    if (!a || (towers.length === 0 && this.attachmentsOf(sectionId) === 0)) return false;
    const passed = new Set([...this.visits.passed(a.id), ...this.store.completedNodeIds()]);
    return (
      this.visitedOf(sectionId) >= this.attachmentsOf(sectionId) &&
      towers.every(id => passed.has(id))
    );
  }
}
