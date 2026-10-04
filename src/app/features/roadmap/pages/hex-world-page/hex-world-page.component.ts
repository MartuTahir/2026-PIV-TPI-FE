import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, of, Subscription, firstValueFrom } from 'rxjs';
import type { Section as WorldSection } from '../../domain/world-gen/world-types';
import { SyncChannelService } from '../../data-access/roadmap/sync-channel.service';
import { VisitService } from '../../data-access/roadmap/visit.service';
import { RoadmapDataPort } from '../../data-access/roadmap/roadmap-data.port';
import { DEMO_STUDENT_ID } from '../../data-access/mocks/seed';
import type {
  Activity,
  NodeDetail,
  Roadmap,
  UnlockedNodeDetail,
} from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { ThemeService } from '../../data-access/theme/theme.service';
import { worldSectionOf } from '../../domain/world-gen/from-nodes';
import {
  ATTACHMENT_EMOJI,
  genSectionWorld,
  type AttachmentMarker,
  type Avatar,
  type Biome,
  type ModulePlaced,
  type WorldLayout,
} from '../../domain/world-gen/world-gen';
import { genQuestion, type Question } from '../../domain/quiz/math';
import { World3dService } from '../../engine/world-3d.service';
import { AudioService } from '../../engine/audio.service';
import type { View } from '../../engine/camera-controller';
import { AvatarModularService, type AvatarBuild } from '../../engine/avatar-modular.service';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { ToastService } from '../../../../core/services/toast.service';

const LOREM =
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.';

interface ShopItem {
  id: string;
  emoji: string;
  name: string;
  price: number;
  desc: string;
}

import { DungeonShopModalComponent } from '../../ui/dungeon-shop-modal/dungeon-shop-modal.component';
import { ShopBannerComponent } from '../../ui/dungeon-shop-modal/shop-banner.component';
import { NodeDetailComponent } from '../../ui/node-detail/node-detail.component';
import { UnitNodeListComponent } from '../../ui/unit-node-list/unit-node-list.component';
import {
  isUnitLocked,
  loadUnitContent,
  readingSummaryOf,
} from '../../data-access/roadmap/unit-content';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

@Component({
  selector: 'app-hex-world-page',
  standalone: true,
  imports: [
    RouterLink,
    DungeonShopModalComponent,
    ShopBannerComponent,
    GenericButton,
    GenericSpinner,
    GenericCallout,
    GenericEmptyState,
    NodeDetailComponent,
    UnitNodeListComponent,
  ],
  providers: [World3dService],
  template: `
    @if (missing()) {
      <generic-empty-state title="Mundo no encontrado">
        <generic-button action variant="cyan" size="sm" routerLink="/roadmap/student">
          ← Volver a Mis clases
        </generic-button>
      </generic-empty-state>
    } @else {
      <div
        class="hex rm-dark"
        [class.bg-[#1a110b]]="theme.environment() === 'tabletop'"
        [class.bg-[#0f0b1a]]="theme.environment() === 'arcade'"
      >
        <canvas #cv class="hex-canvas"></canvas>

        <div class="hex-hud">
          <generic-button
            variant="green"
            size="sm"
            routerLink="/roadmap/student"
            title="Volver a Mis clases"
          >
            ← Mis clases
          </generic-button>
          @if (aid()) {
            <generic-button variant="ghost" size="sm" [routerLink]="['/roadmap/play', aid()]">
              Mundos
            </generic-button>
          }
          <strong class="hex-name">{{ biomeEmoji() }} {{ title() }}</strong>
          <span class="hex-pill hex-pill-green">⭐ {{ visitedIds().length }}/{{ total() }}</span>
          <span class="hex-pill hex-pill-gold">🪙 {{ coins() }}</span>
          @if (readingProgressLabel(); as label) {
            <span
              class="hex-pill hex-pill-violet"
              title="Avance de lectura obligatoria de la unidad (HU-19)"
            >
              📖 {{ label }}
            </span>
          }
          <generic-button
            variant="ghost"
            size="sm"
            [attr.aria-expanded]="contentsOpen()"
            (click)="contentsOpen.set(!contentsOpen())"
            title="Mostrar u ocultar los contenidos de la unidad"
          >
            📚 Contenidos
          </generic-button>
          <span class="spacer"></span>
          @if (avatarName()) {
            <span class="hex-pill hex-pill-violet" title="Tu personaje creado en la ciudad">
              🧍 {{ avatarName() }}
            </span>
          }
          <generic-button
            variant="cyan"
            size="sm"
            (click)="toggleView()"
            title="Cambiar cámara (V): Tercera → Primera → Libre"
          >
            🎥 {{ view() === 'third' ? '3ª' : view() === 'first' ? '1ª' : 'Libre' }}
          </generic-button>
          <generic-button
            size="sm"
            [variant]="theme.effects() ? 'green' : 'gold'"
            [title]="
              theme.effects()
                ? 'Desactivar efectos visuales (clima, volcanes, fauna) [X]'
                : 'Activar efectos visuales (clima, volcanes, fauna) [X]'
            "
            (click)="toggleEffects()"
          >
            ✨ {{ theme.effects() ? 'FX: ON' : 'FX: OFF' }}
          </generic-button>
        </div>
        <p class="hex-hint ui-font">{{ hint() }} · arrastrar cámara · rueda zoom</p>

        <!-- HU-05 (T-05.4): content nodes of this unit with their status; each one takes the
             character to its chest, where the node detail and the reading are. -->
        @if (contentsOpen()) {
          <aside class="hud-panel hud-panel-contents" aria-label="Contenidos de la unidad">
            <h2 class="hud-title title-font">Contenidos de la unidad</h2>
            @if (unitContent.isLoading()) {
              <generic-spinner size="sm" label="Cargando contenidos de la unidad" />
            } @else if (unitContent.error()) {
              <generic-callout tone="red" title="No se pudieron cargar los contenidos">
                Intentá de nuevo en unos segundos.
              </generic-callout>
              <generic-button
                variant="cyan"
                size="sm"
                class="hud-btn"
                (click)="unitContent.reload()"
              >
                Reintentar
              </generic-button>
            } @else if (unitContent.hasValue()) {
              @if (unitLocked()) {
                <generic-callout tone="gold" title="Esta unidad está bloqueada">
                  Sus contenidos existen, pero vas a poder verlos cuando se desbloquee.
                </generic-callout>
              } @else if (readingSummary().available > 0) {
                <p class="hud-text">
                  Leíste {{ readingSummary().read }} de {{ readingSummary().available }}. Tocá uno
                  para ir a su cofre.
                </p>
              }
              @if (unitContent.value().nodes.length === 0) {
                <p class="hud-text">Esta unidad todavía no tiene contenidos.</p>
              } @else {
                <app-unit-node-list
                  [nodes]="unitContent.value().nodes"
                  [courseCohortId]="aid()"
                  [sectionId]="activeUnitId()"
                  [selectedNodeId]="near()?.attachmentId"
                />
              }
            }
          </aside>
        }

        @if (atCastle()) {
          <aside class="hud-panel hud-panel-center" aria-live="polite">
            @if (allComplete()) {
              <p class="hud-icon hud-icon-bounce">🏆</p>
              <h2 class="hud-title title-font">¡Unidad completada!</h2>
              <p class="hud-text">{{ title() }} · {{ visitedIds().length }}/{{ total() }} cofres</p>
              <generic-button
                variant="cyan"
                size="sm"
                class="hud-btn hud-btn-lg"
                routerLink="/roadmap/student"
              >
                ← MIS CLASES
              </generic-button>
            } @else {
              <p class="hud-icon">🔒</p>
              <h2 class="hud-title title-font">El castillo aguarda…</h2>
              <p class="hud-text">Completa torres y cofres. Sigue el camino 👣</p>
            }
          </aside>
        } @else if (reading(); as rd) {
          <aside class="hud-panel hud-panel-reading" aria-live="polite">
            <p class="hud-icon">{{ emoji(rd.type) }}</p>
            <h2 class="hud-title title-font">{{ rd.title }}</h2>
            <div class="hud-reading">
              {{ textReading(rd) }}
            </div>
            @if (rd.url) {
              <a [href]="rd.url" target="_blank" rel="noopener" class="hud-link">
                Abrir recurso 🔗
              </a>
            }
            <generic-button
              variant="cyan"
              size="sm"
              class="hud-btn hud-btn-lg"
              (click)="finishReading()"
            >
              Finalizar ✅
            </generic-button>
          </aside>
        } @else if (challenge(); as ch) {
          <aside class="hud-panel hud-panel-center" aria-live="polite">
            <p class="hud-icon">🗼</p>
            <h2 class="hud-title title-font">Desafío: {{ ch.title }}</h2>
            @if (question(); as q) {
              <p class="hud-question">{{ q.text }}</p>
              <div class="hud-options">
                @for (o of q.options; track o) {
                  <generic-button variant="cyan" size="sm" class="hud-answer" (click)="answer(o)">
                    {{ o }}
                  </generic-button>
                }
              </div>
              @if (wrongMsg()) {
                <p class="hud-wrong ui-font">{{ wrongMsg() }} ¡Inténtalo de nuevo! 💪</p>
              }
            }
            <button (click)="challenge.set(null)" class="hud-linkbtn ui-font">
              seguir explorando
            </button>
          </aside>
        } @else if (near(); as m) {
          <aside class="hud-panel" aria-live="polite">
            <p class="hud-icon">{{ emoji(m.type) }}</p>
            @if (isContentNode(m.attachmentId)) {
              <!-- HU-05: a content chest shows the node detail from the backend, which applies
                 the unlock rule. A locked one only says it exists: no title and no reading. -->
              @if (nodeDetail.isLoading()) {
                <generic-spinner size="sm" label="Cargando contenido" />
              } @else if (nodeDetail.error()) {
                <generic-callout tone="red" title="No se pudo cargar el contenido">
                  {{ nodeDetailErrorMessage() }}
                </generic-callout>
              } @else if (currentNodeDetail(); as detail) {
                <app-node-detail [detail]="detail" />
                @if (unlockedNodeDetail(); as d) {
                  <generic-button
                    [variant]="d.readByMe ? 'gold' : 'cyan'"
                    size="sm"
                    class="hud-btn"
                    (click)="startReading(m)"
                  >
                    {{ d.readByMe ? 'Releer 🔁' : 'Leer 📖' }}
                  </generic-button>
                }
              }
            } @else {
              <h2 class="hud-title title-font">{{ m.title }}</h2>
              @if (isVisited(m.attachmentId)) {
                <p class="hud-ok">✅ Ya leído</p>
                <generic-button variant="gold" size="sm" class="hud-btn" (click)="startReading(m)">
                  Releer 🔁
                </generic-button>
              } @else {
                <generic-button variant="cyan" size="sm" class="hud-btn" (click)="startReading(m)">
                  Leer 📖
                </generic-button>
              }
            }
          </aside>
        } @else if (nearTower(); as t) {
          <aside class="hud-panel hud-panel-center" aria-live="polite">
            <p class="hud-icon">{{ towerPassed(t.moduleId) ? '✅' : '🗼' }}</p>
            <h2 class="hud-title title-font">{{ t.title }}</h2>
            @if (!towerPassed(t.moduleId)) {
              @if (canChallenge(t.moduleId)) {
                <generic-button variant="cyan" size="sm" class="hud-btn" (click)="openChallenge(t)">
                  Desafío ⚔️
                </generic-button>
              } @else {
                <generic-button class="hud-btn" size="sm" [disabled]="true">
                  🔒 Desafío ⚔️
                </generic-button>
                <p class="hud-hint">
                  📦 Lee los cofres {{ attachmentsRead(t.moduleId).done }}/{{
                    attachmentsRead(t.moduleId).total
                  }}
                  primero
                </p>
              }
            } @else {
              <p class="hud-ok">Torre superada ✅</p>
              <generic-button
                variant="gold"
                size="sm"
                class="hud-btn"
                (click)="openChallenge(t, true)"
              >
                Repetir 🔁
              </generic-button>
            }
          </aside>
        } @else if (nearMarket() && !inShop()) {
          <app-shop-banner (enter)="openShop()" />
        }

        @if (inShop()) {
          <app-dungeon-shop-modal [(coins)]="coins" [(owned)]="owned" (closed)="closeShop()" />
        }

        @if (loading()) {
          <div class="hex-overlay">
            <generic-spinner size="lg" label="Cargando mundo hexagonal" />
            <p class="hex-loading ui-font">Cargando mundo hexagonal… {{ pct() }}%</p>
          </div>
        }
        @if (error()) {
          <div class="hex-overlay hex-overlay-error">
            <generic-callout tone="red" title="No se pudo cargar el mundo">
              {{ error() }}
            </generic-callout>
            <generic-button variant="cyan" size="sm" (click)="reload()">Reintentar</generic-button>
          </div>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .hex {
      position: relative;
      width: 100%;
      height: calc(100dvh - var(--roadmap-navbar-h));
      overflow: hidden;
    }

    .hex-canvas {
      display: block;
      width: 100%;
      height: 100%;
      touch-action: none;
    }

    .hex-hud {
      position: absolute;
      top: 0.5rem;
      right: 0.5rem;
      left: 0.5rem;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      padding: 0.5rem;
      border: 1px solid rgb(255 255 255 / 0.1);
      border-radius: 0.75rem;
      background: rgb(0 0 0 / 0.6);
      backdrop-filter: blur(4px);
      box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.3);
      font-size: 0.875rem;
      color: #fff;
    }

    .hex-name {
      overflow: hidden;
      font-weight: 700;
      color: var(--accent-gold-fill);
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .hex-pill {
      padding: 0.125rem 0.5rem;
      border-radius: 9999px;
      font:
        0.75rem ui-monospace,
        monospace;
      color: #fff;
    }

    .hex-pill-green {
      background: rgb(22 163 74 / 0.8);
    }

    .hex-pill-gold {
      background: rgb(245 158 11 / 0.8);
    }

    .hex-pill-violet {
      background: rgb(124 58 237 / 0.8);
    }

    .spacer {
      flex: 1;
    }

    .hex-hint {
      position: absolute;
      bottom: 0.5rem;
      left: 0.5rem;
      padding: 0.25rem 0.5rem;
      border-radius: 0.25rem;
      background: rgb(0 0 0 / 0.5);
      font-size: 8px;
      color: rgb(255 255 255 / 0.8);
    }

    .hud-panel {
      position: absolute;
      top: 4rem;
      right: 0.5rem;
      width: 18rem;
      padding: 1rem;
      border: 1px solid color-mix(in srgb, var(--accent-primary-fill) 40%, transparent);
      border-radius: 0.75rem;
      background: #1c1e2b;
      box-shadow: 0 25px 50px -12px rgb(0 0 0 / 0.5);
      color: #fff;
    }

    .hud-panel-center {
      text-align: center;
    }

    .hud-panel-contents {
      right: auto;
      left: 0.5rem;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      width: 20rem;
      max-height: calc(100% - 6rem);
      overflow-y: auto;
    }

    .hud-panel-contents .hud-title {
      margin: 0;
      font-size: 1.125rem;
    }

    .hud-panel-reading {
      bottom: 0.5rem;
      display: flex;
      flex-direction: column;
      width: 20rem;
    }

    .hud-icon {
      font-size: 1.875rem;
    }

    .hud-icon-bounce {
      animation: hud-bounce 1s infinite;
    }

    @keyframes hud-bounce {
      0%,
      100% {
        transform: translateY(-25%);
      }
      50% {
        transform: none;
      }
    }

    .hud-title {
      margin-top: 0.25rem;
      font-weight: 700;
      color: var(--accent-primary-fill);
    }

    .hud-text {
      font-size: 0.875rem;
      color: #9ca3af;
    }

    .hud-reading {
      flex: 1;
      margin-top: 0.5rem;
      overflow-y: auto;
      font-size: 0.875rem;
      line-height: 1.6;
      color: #d1d5db;
    }

    .hud-link {
      display: inline-block;
      margin-top: 0.5rem;
      font-size: 0.875rem;
      color: var(--accent-primary-fill);
      text-decoration: underline;
    }

    .hud-question {
      margin-top: 0.5rem;
      font:
        700 1.5rem ui-monospace,
        monospace;
      color: var(--accent-gold-fill);
    }

    .hud-options {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.5rem;
      margin-top: 0.75rem;
    }

    .hud-wrong {
      margin-top: 0.5rem;
      font-size: 0.75rem;
      color: #fca5a5;
    }

    .hud-linkbtn {
      margin-top: 0.5rem;
      padding: 0;
      border: 0;
      background: none;
      font-size: 0.75rem;
      color: #9ca3af;
      text-decoration: underline;
      cursor: pointer;
    }

    .hud-ok {
      margin-top: 0.25rem;
      font-size: 0.875rem;
      font-weight: 500;
      color: #86efac;
    }

    .hud-hint {
      margin-top: 0.25rem;
      font-size: 0.75rem;
      color: #9ca3af;
    }

    .hex-overlay {
      position: absolute;
      inset: 0;
      z-index: 50;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background: rgb(0 0 0 / 0.7);
      color: #fff;
    }

    .hex-overlay-error {
      gap: 0.75rem;
      background: rgb(0 0 0 / 0.8);
    }

    .hex-loading {
      font-size: 0.75rem;
      letter-spacing: 0.05em;
    }

    .hud-btn {
      display: flex;
      width: 100%;
      margin-top: 0.5rem;
    }

    .hud-btn ::ng-deep .btn {
      flex: 1;
    }

    .hud-btn-lg {
      margin-top: 0.75rem;
    }

    .hud-answer ::ng-deep .btn {
      font-family: ui-monospace, monospace;
      font-size: 1rem;
    }
  `,
})
export class HexWorldPageComponent implements AfterViewInit, OnDestroy {
  private store = inject(RoadmapStore);
  private port = inject(RoadmapDataPort);
  private visits = inject(VisitService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private syncChannel = inject(SyncChannelService);
  private world3d = inject(World3dService);
  private audio = inject(AudioService);
  private avatarModular = inject(AvatarModularService);
  public theme = inject(ThemeService);
  private challengesService = inject(ChallengesService);
  private auth = inject(AuthService);
  private toastService = inject(ToastService);
  protected readonly openingAttempt = signal(false);
  private readonly cv = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');

  readonly aid = signal('');
  readonly activeUnitId = signal('');
  readonly title = signal('');
  readonly missing = signal(false);
  readonly loading = signal(true);
  readonly pct = signal(0);
  readonly error = signal('');
  readonly near = signal<AttachmentMarker | null>(null);
  readonly nearTower = signal<ModulePlaced | null>(null);
  readonly nearMarket = signal<ModulePlaced | null>(null);
  readonly inShop = signal(false);
  readonly coins = signal(100);
  readonly owned = signal<string[]>([]);
  shop: ShopItem[] = [
    {
      id: 'espada',
      emoji: '🗡️',
      name: 'Espada de madera',
      price: 30,
      desc: 'Para practicar desafíos',
    },
    { id: 'escudo', emoji: '🛡️', name: 'Escudo', price: 25, desc: 'Protección mock' },
    { id: 'pocion', emoji: '🧪', name: 'Poción', price: 15, desc: 'Sabe a fresa (demo)' },
    {
      id: 'map',
      emoji: '🗺️',
      name: 'Mapa del tesoro',
      price: 50,
      desc: 'No lleva a ningún lado (demo)',
    },
  ];
  readonly reading = signal<AttachmentMarker | null>(null);

  /**
   * HU-05: detail of the content chest the student is at, from GET /courses/{c}/nodes/{n}
   * instead of the roadmap payload, so the backend's unlock rule decides what is shown. Chests
   * keep the node id; idle for chests that are not content nodes (e.g. milestones).
   */
  protected readonly nodeDetail = rxResource({
    params: () => {
      const m = this.reading() ?? this.near();
      return m && this.isContentNode(m.attachmentId)
        ? { courseCohortId: this.aid(), nodeId: m.attachmentId }
        : undefined;
    },
    stream: ({ params }) => this.port.getNodeDetail(params.courseCohortId, params.nodeId),
  });

  protected readonly currentNodeDetail = computed((): NodeDetail | undefined =>
    this.nodeDetail.hasValue() ? this.nodeDetail.value() : undefined,
  );

  protected readonly unlockedNodeDetail = computed((): UnlockedNodeDetail | undefined => {
    const detail = this.currentNodeDetail();
    return detail?.status === 'unlocked' ? detail : undefined;
  });

  protected readonly nodeDetailErrorMessage = computed((): string => {
    const error: unknown = this.nodeDetail.error();
    const status =
      typeof error === 'object' && error !== null && 'status' in error ? error.status : undefined;
    return status === 403
      ? 'Este contenido no pertenece a tu curso.'
      : 'Intentá de nuevo en unos segundos.';
  });

  /** `?node=<id>` from the unit's content list (T-05.4): the character goes to that chest. */
  readonly node = input<string>();
  /** Whether the panel with the unit's content list is shown. */
  readonly contentsOpen = signal(true);

  /**
   * HU-05 (T-05.4): content nodes of this unit with their status, each one through the node detail
   * endpoint, so the list applies the same unlock rule as the chest detail. Idle until the world
   * knows its course and unit.
   */
  protected readonly unitContent = rxResource({
    params: () =>
      this.aid() && this.activeUnitId()
        ? { courseCohortId: this.aid(), sectionId: this.activeUnitId() }
        : undefined,
    stream: ({ params }) => loadUnitContent(this.port, params.courseCohortId, params.sectionId),
  });

  private readonly unitNodes = computed(() =>
    this.unitContent.hasValue() ? this.unitContent.value().nodes : [],
  );
  protected readonly unitLocked = computed(() => isUnitLocked(this.unitNodes()));
  protected readonly readingSummary = computed(() => readingSummaryOf(this.unitNodes()));

  protected readonly readingProgress = rxResource({
    params: () =>
      this.aid() && this.activeUnitId()
        ? { courseCohortId: this.aid(), sectionId: this.activeUnitId() }
        : undefined,
    stream: ({ params }) =>
      this.port
        .getSectionReadingProgress(
          this.auth.currentUser()?.id ?? DEMO_STUDENT_ID,
          params.courseCohortId,
          params.sectionId,
        )
        .pipe(catchError(() => of(undefined))),
  });

  /** «3 de 5» with mandatory content, «sin lecturas obligatorias» without any (CA1/CA3). */
  protected readonly readingProgressLabel = computed(() => {
    const p = this.readingProgress.value();
    if (!p) return null;
    return p.mandatoryTotal === 0
      ? 'sin lecturas obligatorias'
      : `${p.readCount} de ${p.mandatoryTotal}`;
  });

  readonly challenge = signal<ModulePlaced | null>(null);
  readonly question = signal<Question | null>(null);
  readonly wrongMsg = signal('');
  readonly atCastle = signal(false);
  // What this browser marked (VisitService). Kept so the island still plays offline, but the
  // backend's completed nodes (RoadmapStore.completedNodeIds) are merged in below: a content read
  // or a challenge the Motor approved on another device also shows up here.
  private readonly localVisited = signal<string[]>([]);
  private readonly localPassed = signal<string[]>([]);
  // Chest and tower ids of this island's layout, so a completed node is counted only where it is.
  private readonly layoutIds = signal({ chests: new Set<string>(), towers: new Set<string>() });
  readonly visitedIds = computed(() =>
    this.mergeWithCompleted(this.localVisited(), this.layoutIds().chests),
  );
  readonly passedIds = computed(() =>
    this.mergeWithCompleted(this.localPassed(), this.layoutIds().towers),
  );
  /** Class of the character created in the city (informative badge, no selector). */
  readonly avatarName = signal('');
  /** Camera view: free (orbital), third (behind) or first (eyes). */
  readonly view = signal<View>('free');
  /** Movement help according to the view (in 3rd person A/D turn, they do not strafe). */
  readonly hint = computed(() =>
    this.view() === 'third'
      ? 'W/S avanzar · A/D girar · Shift correr · V cámara · X efectos · entra en las 🏠'
      : 'WASD/flechas moverse · Shift correr · V cámara · X efectos · entra en las 🏠',
  );
  readonly biome = signal<Biome>('meadow');
  readonly biomeEmoji = computed(() =>
    this.biome() === 'desert'
      ? '🏜️'
      : this.biome() === 'snow'
        ? '❄️'
        : this.biome() === 'lava'
          ? '🌋'
          : '🌿',
  );
  // From `layoutIds` (a signal), not `layout` (a plain field): the HUD reads this before the
  // island loads, and a computed over the field would stay at 0 for good.
  readonly total = computed(() => this.layoutIds().chests.size);
  emoji = (t: AttachmentMarker['type']): string => ATTACHMENT_EMOJI[t];
  textReading = (m: AttachmentMarker): string => m.description?.trim() || LOREM;

  private layout: WorldLayout | null = null;
  private prevUnlocked = -1;
  private celebrated = false;
  private syncSub?: Subscription;

  constructor() {
    effect(() => {
      const currentEnv = this.theme.environment();
      this.world3d.applyTheme(currentEnv);
    });
    effect(() => {
      this.world3d.setEffectsEnabled(this.theme.effects());
    });
    // T-05.4: a link of the content list (`?node=<id>`) takes the character to that chest once
    // the world is loaded; the proximity check then opens the chest detail.
    effect(() => {
      const node = this.node();
      if (node && !this.loading()) untracked(() => this.world3d.goToAttachment(node));
    });
    // The backend progress arrives after the world is drawn (and changes after each read): open
    // the fog segments and towers it unlocks without reloading the island.
    effect(() => {
      this.visitedIds();
      this.passedIds();
      if (this.loading()) return;
      this.world3d.refreshVisibility();
      this.checkNewClearSegment();
    });

    // Listen to real-time events (removal or edition of the section)
    this.syncSub = this.syncChannel.events$.subscribe(msg => {
      if (msg.type === 'unit_deleted') {
        if (msg.courseId === this.aid() && msg.unitId === this.activeUnitId()) {
          this.handleDeletedSection();
        }
      } else if (msg.type === 'course_updated') {
        if (msg.courseId === this.aid()) {
          this.handleCourseUpdated();
        }
      }
    });
  }

  ngAfterViewInit(): void {
    void this.initWorld();
  }

  private async initWorld(): Promise<void> {
    let id = this.route.snapshot.paramMap.get('id') ?? '';
    let sectionId = this.route.snapshot.paramMap.get('sectionId') ?? '';
    if (!sectionId && id) {
      sectionId = id;
      id = '';
    }
    const found = await this.findSection(id, sectionId);
    if (!found) {
      this.missing.set(true);
      return;
    }
    id = found.courseCohortId;
    const u = found.section;
    this.aid.set(id);
    this.store.open(id);
    this.activeUnitId.set(u.id);
    this.title.set(u.title);
    this.layout = genSectionWorld(u, id);
    this.biome.set(this.layout.biome ?? 'meadow');
    this.layoutIds.set({
      chests: new Set(this.layout.attachments.map(a => a.attachmentId)),
      towers: new Set(this.layout.modules.map(m => m.moduleId)),
    });
    this.localVisited.set(this.visits.list(id));
    this.localPassed.set(this.visits.passed(id));

    // Character created in the city (modular config); without config, legacy Knight.
    let avatarSpec: Avatar | AvatarBuild = 'Knight';
    const saved = this.avatarModular.read();
    if (saved) {
      this.avatarName.set(saved.characterClass);
      try {
        avatarSpec = await this.avatarModular.buildAvatar(saved);
      } catch {
        avatarSpec = 'Knight';
      }
    }

    this.world3d
      .init(
        this.cv().nativeElement,
        this.layout,
        avatarSpec,
        {
          onProgress: p => this.pct.set(p),
          onNearAttachment: attachment => this.near.set(attachment),
          onNearTower: tower => this.nearTower.set(tower),
          onNearMarket: market => this.nearMarket.set(market),
          onAtCastle: atCastle => {
            this.atCastle.set(atCastle);
            if (atCastle) this.maybeCelebrate();
          },
          onHitFogBarrier: () => this.showToast('🌫️ Completa este tramo para avanzar'),
          isOpenGroup: key => this.isOpenGroup(key),
          unlockedCount: () => this.unlockedCount(),
          towerIds: () => this.towerIds(),
        },
        this.theme.environment(),
      )
      .then(() => {
        this.world3d.setEffectsEnabled(this.theme.effects());
        this.loading.set(false);
      })
      .catch(e => {
        this.error.set(e instanceof Error ? e.message : 'No se pudo cargar el mundo');
        this.loading.set(false);
      });
  }

  reload(): void {
    window.location.reload();
  }

  /** Toggles first/third person camera (also with the V key). */
  protected toggleView(): void {
    this.view.set(this.world3d.toggleView());
  }

  /** Toggles visual effects (weather, volcanoes, fauna) and updates the 3D engine. */
  protected toggleEffects(): void {
    const next = this.theme.toggleEffects();
    this.world3d.setEffectsEnabled(next);
    this.showToast(next ? '✨ Efectos activados' : '⏸️ Efectos desactivados');
  }

  @HostListener('document:keydown', ['$event'])
  protected onKeyDown(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === 'v' || e.key === 'V') {
      this.toggleView();
    } else if (e.key === 'x' || e.key === 'X') {
      this.toggleEffects();
    } else if (
      (e.key === 'e' || e.key === 'E' || e.key === 'Enter') &&
      this.nearMarket() &&
      !this.inShop() &&
      !this.reading() &&
      !this.challenge()
    ) {
      e.preventDefault();
      this.openShop();
    }
  }

  towerIds(): string[] {
    return (this.layout?.modules ?? [])
      .filter(m => !m.moduleId.startsWith('__'))
      .map(m => m.moduleId);
  }

  towerPassed(moduleId: string): boolean {
    return this.passedIds().includes(moduleId);
  }

  isVisited(attachmentId: string): boolean {
    return this.visitedIds().includes(attachmentId);
  }

  /** Whether a chest is a content node of the open course (the only kind with a node detail). */
  protected isContentNode(nodeId: string): boolean {
    return (this.store.roadmap()?.sections ?? []).some(section =>
      section.activities.some(activity => activity.id === nodeId && activity.type === 'theory'),
    );
  }

  /** Real Activity (type, challengeId) behind a tower's moduleId — towers keep the node id (see worldSectionOf). */
  private activityOf(nodeId: string): Activity | undefined {
    for (const section of this.store.roadmap()?.sections ?? []) {
      const found = section.activities.find(activity => activity.id === nodeId);
      if (found) return found;
    }
    return undefined;
  }

  private moduleComplete(moduleId: string): boolean {
    const done = new Set(this.visitedIds());
    const mine = (this.layout?.attachments ?? []).filter(x => x.moduleId === moduleId);
    return this.towerPassed(moduleId) && mine.every(x => done.has(x.attachmentId));
  }

  attachmentsRead(moduleId: string): { done: number; total: number } {
    const done = new Set(this.visitedIds());
    const mine = (this.layout?.attachments ?? []).filter(x => x.moduleId === moduleId);
    return { done: mine.filter(x => done.has(x.attachmentId)).length, total: mine.length };
  }

  canChallenge(moduleId: string): boolean {
    const r = this.attachmentsRead(moduleId);
    return r.total === 0 || r.done >= r.total;
  }

  allComplete(): boolean {
    return this.towerIds().every(id => this.moduleComplete(id));
  }

  unlockedCount(): number {
    const ids = this.towerIds();
    let n = 0;
    for (let i = 0; i < ids.length; i++) {
      if (i === 0 || this.moduleComplete(ids[i - 1])) n++;
      else break;
    }
    return n;
  }

  isOpenGroup(key: string): boolean {
    if (key === '__start') return true;
    const ids = this.towerIds();
    if (key === '__end') return ids.every(id => this.moduleComplete(id));
    const i = ids.indexOf(key);
    return i === 0 || (i > 0 && this.moduleComplete(ids[i - 1]));
  }

  private showToast(msg: string): void {
    this.toastService.info(msg);
  }

  private checkNewClearSegment(): void {
    const n = this.unlockedCount();
    if (this.prevUnlocked >= 0 && n > this.prevUnlocked) {
      this.showToast('🌫️ ¡Nuevo tramo despejado!');
      this.audio.playUnlock();
    }
    this.prevUnlocked = n;
  }

  startReading(m: AttachmentMarker): void {
    this.audio.playClick();
    this.reading.set(m);
    this.challenge.set(null);
    this.world3d.startReading();
  }

  finishReading(): void {
    const m = this.reading();
    if (m && !this.visitedIds().includes(m.attachmentId)) {
      this.localVisited.set(this.visits.mark(this.aid(), m.attachmentId));
      // Chests keep the node id (worldSectionOf), so this registers the reading in the backend
      // (HU-06); the refetched progress then keeps it on any device.
      this.store.markContentRead(m.attachmentId);
      this.audio.playUnlock();
      if (!this.towerPassed(m.moduleId) && this.canChallenge(m.moduleId)) {
        this.showToast('⚔️ ¡Torre desbloqueada!');
      }
    }
    this.reading.set(null);
    this.world3d.finishReading();
    this.unitContent.reload();
    this.checkNewClearSegment();
    this.maybeCelebrate();
  }

  openChallenge(t: ModulePlaced, practice = false): void {
    this.audio.playClick();
    if (!practice && !this.canChallenge(t.moduleId)) {
      const r = this.attachmentsRead(t.moduleId);
      this.showToast(`🔒 Lee los cofres ${r.done}/${r.total} primero`);
      return;
    }
    const activity = this.activityOf(t.moduleId);
    if (
      activity &&
      (activity.type === 'practical-challenge' || activity.type === 'theoretical-challenge') &&
      activity.challengeId
    ) {
      this.startChallengeAttempt(t, activity.type, activity.challengeId);
      return;
    }
    this.challenge.set(t);
    this.wrongMsg.set('');
    this.question.set(genQuestion(`${this.aid()}:${t.moduleId}`));
  }

  /**
   * Real challenge (practical/theoretical): opens the Motor de Desafíos attempt in a new
   * route instead of the local quiz. Towers without a real challengeId keep the local mock
   * above (⚠️ real approval otherwise reaches this island later via the backend's progress).
   */
  private startChallengeAttempt(
    t: ModulePlaced,
    type: 'practical-challenge' | 'theoretical-challenge',
    challengeId: string,
  ): void {
    if (this.openingAttempt()) return;
    const studentId = this.auth.currentUser()?.id;
    if (!studentId) {
      this.showToast('⚠️ No se pudo identificar la sesión del alumno.');
      return;
    }
    this.openingAttempt.set(true);
    this.challengesService
      .startAttempt(challengeId, {
        courseId: this.aid(),
        nodeId: t.moduleId,
        attemptType: 'NORMAL',
      })
      .subscribe({
        next: attempt => {
          this.openingAttempt.set(false);
          if (type === 'theoretical-challenge') {
            void this.router.navigate(['/challenges/theoretical/attempts', attempt.attemptId]);
          } else {
            void this.router.navigate(['/challenges/practical/attempts', attempt.attemptId], {
              queryParams: { desafioId: attempt.challengeId, alumnoId: studentId },
            });
          }
        },
        error: () => {
          this.openingAttempt.set(false);
          this.showToast('⚠️ No se pudo abrir el intento. Intentá nuevamente.');
        },
      });
  }

  answer(n: number): void {
    const q = this.question();
    const t = this.challenge();
    if (!q || !t) return;
    if (n === q.answer) {
      if (this.towerPassed(t.moduleId)) {
        this.challenge.set(null);
        this.audio.playUnlock();
        this.showToast('✅ ¡Correcto! (práctica)');
        return;
      }
      // ⚠️ The tower quiz is a local mock: approving a challenge for real is the Motor's result
      // (HU-03, over Kafka), which reaches this island through the backend progress.
      this.localPassed.set(this.visits.pass(this.aid(), t.moduleId));
      this.challenge.set(null);
      this.audio.playUnlock();
      this.showToast('✅ ¡Torre superada!');
      this.world3d.refreshVisibility();
      this.checkNewClearSegment();
      this.maybeCelebrate();
    } else {
      this.wrongMsg.set('❌ Esa no es.');
    }
  }

  private maybeCelebrate(): void {
    if (this.celebrated || !this.allComplete()) return;
    this.celebrated = true;
    this.audio.playFanfare();
    this.showToast('🏆 ¡Unidad completada!');
    this.world3d.startCelebration();
  }

  buy(id: string): void {
    const item = this.shop.find(x => x.id === id);
    if (!item || this.owned().includes(id) || this.coins() < item.price) return;
    this.coins.set(this.coins() - item.price);
    this.owned.set([...this.owned(), id]);
    this.audio.playCoin();
    this.showToast(`🛒 ¡${item.name} comprado! (demo)`);
  }

  openShop(): void {
    this.audio.playClick();
    this.world3d.startReading();
    this.inShop.set(true);
  }

  closeShop(): void {
    this.inShop.set(false);
    this.world3d.finishReading();
  }

  private handleDeletedSection(): void {
    this.showToast('⚠️ Esta unidad fue eliminada por el profesor');
    setTimeout(() => {
      void this.router.navigate(['/roadmap/play', this.aid()]);
    }, 1400);
  }

  private handleCourseUpdated(): void {
    this.store.open(this.aid());
    const u = this.store.sectionById(this.activeUnitId());
    if (!u) {
      this.handleDeletedSection();
      return;
    }
    if (this.title() !== u.name) {
      this.title.set(u.name);
      this.showToast(`📝 Unidad actualizada: ${u.name}`);
    }
  }

  /**
   * Local marks plus the backend's completed nodes, only those that belong to `ids` (this island)
   * and without repeats. The local marks are per course, so unfiltered they would count the
   * chests read on the other islands too.
   */
  private mergeWithCompleted(local: string[], ids: ReadonlySet<string>): string[] {
    return [...new Set([...local, ...this.store.completedNodeIds()])].filter(id => ids.has(id));
  }

  /**
   * Finds the section to play (phase 4b: in the node model) and translates it to towers and
   * chests. Same fallbacks as before the move: the section in the given course, then in any
   * course; else, in the given course (or the first one), by number ("u2") or by id prefix, or
   * its first section.
   */
  private async findSection(
    courseCohortId: string,
    sectionId: string,
  ): Promise<{ courseCohortId: string; section: WorldSection } | null> {
    const courses = await firstValueFrom(this.port.listCourses()).catch(() => []);
    const ids = [
      ...(courseCohortId ? [courseCohortId] : []),
      ...courses.map(c => c.courseCohortId).filter(c => c !== courseCohortId),
    ];
    const roadmaps: Roadmap[] = [];
    for (const id of ids) {
      const roadmap = await firstValueFrom(this.port.getRoadmap(id)).catch(() => null);
      if (roadmap) roadmaps.push(roadmap);
    }
    const exact = roadmaps.find(r => r.sections.some(s => s.id === sectionId));
    if (exact) {
      const section = exact.sections.find(s => s.id === sectionId)!;
      return { courseCohortId: exact.courseCohortId, section: worldSectionOf(section) };
    }
    const fallback = roadmaps.find(r => r.sections.length > 0);
    if (!fallback) return null;
    const num = parseInt(sectionId.replace(/\D/g, ''), 10);
    const sections = fallback.sections;
    const section =
      !isNaN(num) && num >= 1 && num <= sections.length
        ? sections[num - 1]
        : (sections.find(x => x.id.startsWith(sectionId) || sectionId.startsWith(x.id)) ??
          sections[0]);
    return { courseCohortId: fallback.courseCohortId, section: worldSectionOf(section) };
  }

  ngOnDestroy(): void {
    this.syncSub?.unsubscribe();
    this.world3d.destroy();
  }
}
