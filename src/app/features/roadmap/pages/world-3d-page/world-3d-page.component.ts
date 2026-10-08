import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { RoadmapRoleService } from '../../data-access/session/roadmap-role.service';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import {
  defaultDescription,
  defaultIconKeyOf,
  Section,
  XP_BY_DIFFICULTY,
} from '../../data-access/roadmap/roadmap.models';
import { RankingPanelComponent } from '../../../ranking/ui/ranking-panel/ranking-panel.component';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { toEmbedUrl } from '../../domain/resource-embed.util';
import { TutorialCardComponent } from '../../ui/tutorial-card/tutorial-card.component';
import { isTutorialScene, TutorialState } from '../../data-access/tutorial/tutorial-state';
import { RoleSwitchComponent } from '../../ui/role-switch/role-switch.component';
import { InventoryDataPort } from '../../data-access/inventory/inventory-data.port';
import { inventoryErrorCopyOf } from '../../ui/inventory-hud/inventory-error-copy';
import { InventoryHudComponent } from '../../ui/inventory-hud/inventory-hud.component';
import {
  BIOME_TO_WORLD_THEME,
  GeneratedWorld,
  generateVerticalWorld,
  QuestionData,
  VerticalChallenge,
  WorldTheme,
} from '../../domain/vertical-world/vertical-world.engine';

import { GenericButton, GenericCallout, GenericModal, GenericSpinner } from '@2026-p4-fe/ui';
import { ActivityModalStylesComponent } from '../../ui/activity-modal-styles/activity-modal-styles.component';

/**
 * Contract of the messages the Three.js scene sends to the host via
 * `window.parent.postMessage` when the player touches a playable challenge node on
 * their 3D island (the city↔island teleport is handled by the 3D world itself; it is no longer
 * necessary to navigate to another route for that).
 */
interface MessageEnterActivity {
  type: 'enterActivity';
  unitId: string;
  activityId: string;
}

function isMessageEnterActivity(data: unknown): data is MessageEnterActivity {
  return (
    !!data &&
    typeof data === 'object' &&
    (data as { type?: unknown }).type === 'enterActivity' &&
    typeof (data as { unitId?: unknown }).unitId === 'string' &&
    typeof (data as { activityId?: unknown }).activityId === 'string'
  );
}

/**
 * Message to navigate to the hexagonal map corresponding to the section.
 */
interface MessageOpenUnitPlay {
  type: 'openUnitPlay';
  unitId: string;
}

function isMessageOpenUnitPlay(data: unknown): data is MessageOpenUnitPlay {
  return (
    !!data &&
    typeof data === 'object' &&
    (data as { type?: unknown }).type === 'openUnitPlay' &&
    typeof (data as { unitId?: unknown }).unitId === 'string'
  );
}

/**
 * Message the Three.js scene sends when the player touches "Ver Ranking" near
 * the holographic podium next to the Trophy (see `buildRankingPodium` in
 * index.html) — the 3D world knows nothing about the ranking itself, it only signals that it has to be
 * shown; Angular already has the full `RankingPanel` (same component used by
 * the 2D map) and mounts it as an overlay over the iframe.
 */
function isMessageOpenRanking(data: unknown): data is { type: 'openRanking' } {
  return !!data && typeof data === 'object' && (data as { type?: unknown }).type === 'openRanking';
}

/**
 * Message the Three.js scene sends when the player enters the hub's Temple
 * (see `Structures/Temple-dec.glb` in index.html) — opens the theory material
 * tab (static mock until the content service is connected).
 */
function isMessageOpenMaterials(data: unknown): data is { type: 'openMaterials' } {
  return (
    !!data && typeof data === 'object' && (data as { type?: unknown }).type === 'openMaterials'
  );
}

@Component({
  selector: 'app-world-3d-page',
  standalone: true,
  imports: [
    ActivityModalStylesComponent,
    RankingPanelComponent,
    TutorialCardComponent,
    RoleSwitchComponent,
    GenericButton,
    GenericModal,
    GenericCallout,
    GenericSpinner,
    InventoryHudComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-activity-modal-styles />
    <div class="world-3d">
      <div class="role-actions">
        <app-role-switch />
        <!-- T-40.3: the inventory is a panel next to the bar, so it never covers the world.
             Only a real student session sees it, for the same reason as in the hex world:
             for any other role the endpoint answers 403 and "not enrolled" would be a lie. -->
        @if (isStudentSession()) {
          <generic-button
            #inventoryToggle
            variant="ghost"
            size="sm"
            class="inventory-toggle"
            [attr.aria-expanded]="inventoryOpen()"
            [attr.aria-controls]="'inventory-panel'"
            (click)="inventoryOpen.set(!inventoryOpen())"
            title="Mostrar u ocultar tu inventario"
          >
            🎒 Inventario
            @if (inventoryView()?.stale) {
              <span class="inventory-stale-mark">· desactualizado</span>
            }
          </generic-button>
        }
      </div>

      @if (isStudentSession() && inventoryOpen()) {
        <aside
          #inventoryPanel
          id="inventory-panel"
          class="inventory-panel"
          aria-label="Tu inventario"
        >
          @if (inventory.isLoading()) {
            <generic-spinner size="sm" label="Cargando inventario" />
          } @else if (inventoryError(); as copy) {
            <generic-callout [tone]="copy.retryable ? 'danger' : 'gold'" [title]="copy.title">
              <p>{{ copy.body }}</p>
            </generic-callout>
            @if (copy.retryable) {
              <generic-button variant="primary" size="sm" (click)="inventory.reload()">
                Reintentar
              </generic-button>
            }
          } @else if (inventoryView(); as view) {
            <app-inventory-hud [view]="view" (refresh)="inventory.reload()" />
          }
        </aside>
      }
      <iframe
        #frame
        title="Mundo 3D"
        [src]="world3dUrl"
        allow="autoplay; fullscreen; gamepad; pointer-lock"
        allowfullscreen
        (load)="onFrameLoad()"
      ></iframe>

      <div class="reward-announcement" role="status" aria-live="polite" aria-atomic="true">
        @if (rewardNotice(); as reward) {
          <div class="reward-toast">
            <span aria-hidden="true">✦</span>
            <div>
              <strong>
                {{ reward.unitCompleted ? '¡Unidad completada!' : '¡Desafío completado!' }}
              </strong>
              <p>{{ reward.unitCompleted ? reward.unitName : 'Un paso más en tu camino' }}</p>
            </div>
            @if (reward.xp > 0) {
              <b>+{{ reward.xp }} XP</b>
            }
          </div>
        }
      </div>

      @if (tutorialAvailable()) {
        @if (tutorialVisible()) {
          <app-tutorial-card
            class="tutorial-dock"
            [step]="tutorial.step()"
            [targetName]="
              tutorial.step() === 3
                ? tutorial.destination()!.activityName
                : tutorial.destination()!.unitName
            "
            [returnToCity]="tutorial.scene()!.zone !== 'city' && tutorial.step() === 2"
            (skip)="skipTutorial()"
          />
        }
        @if (tutorial.helpEmpty()) {
          <section class="tutorial-notice tutorial-dock" role="status">
            <strong>Explorá a tu ritmo</strong>
            <p>Todavía no hay desafíos disponibles para practicar.</p>
            <p>WASD: moverte · Shift: correr · Rueda: zoom.</p>
            <button type="button" (click)="tutorial.helpEmpty.set(false); focusWorld()">
              Entendido
            </button>
          </section>
        }
        @if (tutorial.celebration()) {
          <div class="tutorial-notice tutorial-dock" role="status">
            ✓ ¡Listo! Ya sabés explorar.
            <p>Podés repetir la guía desde Ayuda.</p>
          </div>
        }
        <button
          class="tutorial-help"
          type="button"
          aria-label="Repetir tutorial de primeros pasos"
          (click)="restartTutorial()"
        >
          <span aria-hidden="true">?</span>
          Ayuda
        </button>
      }

      <!-- Real challenge attempts (practical/theoretical) navigate away instead of opening
           the modal below, so their loading/error feedback has to live outside it. -->
      @if (openingAttempt()) {
        <div class="quest-attempt-status" role="status">Abriendo desafío…</div>
      }
      @if (attemptError()) {
        <generic-callout tone="red" class="quest-attempt-status">
          {{ attemptError() }}
        </generic-callout>
      }

      <!-- ACTIVITY AND QUESTIONS MODAL (Interactive quiz) — same visual component
           as the 2D map (section-map.ts), reused as an overlay on top of the persistent
           3D iframe: tapping a challenge node on the 3D island opens this instead of
           navigating to another route. -->
      @if (activeChallenge(); as c) {
        <generic-modal
          [open]="true"
          size="lg"
          tone="cyan"
          [title]="c.title"
          [subtitle]="kicker(c)"
          (closed)="closeActivity()"
        >
          <div class="quest-body">
            @if (c.type === 'theory') {
              <!-- Theory content node: embedded material (PDF/video/PPT via external
                     link), no quiz — reading/watching is enough to continue. -->
              <p class="quest-text">{{ c.description }}</p>
              <div class="quest-frame" style="aspect-ratio: 16/9">
                <iframe [src]="embedUrl(c)" frameborder="0" allowfullscreen></iframe>
              </div>
              <a [href]="c.resourceUrl" target="_blank" rel="noopener" class="quest-link">
                Abrir en pestaña nueva ↗
              </a>
            } @else if (!isQuizResolved()) {
              <p class="quest-question">
                {{ currentQuestion(c).question }}
              </p>

              <div class="quest-options" role="group" aria-label="Opciones de respuesta">
                @for (opt of currentQuestion(c).options; track $index) {
                  <button
                    type="button"
                    class="quest-option"
                    [class.quest-option-on]="selectedAnswer() === $index"
                    (click)="selectedAnswer.set($index)"
                  >
                    <span class="quest-option-main">
                      <span class="quest-letter ui-font">{{ ['A', 'B', 'C', 'D'][$index] }}.</span>
                      <span>{{ opt }}</span>
                    </span>
                    @if (selectedAnswer() === $index) {
                      <span class="quest-mark">●</span>
                    }
                  </button>
                }
              </div>

              @if (quizFeedback()) {
                <generic-callout tone="red">{{ quizFeedback() }}</generic-callout>
              }
            } @else {
              <div class="quest-done">
                <div class="quest-trophy">
                  {{ c.recovery ? '♥' : '🏆' }}
                </div>
                <span class="quest-letter ui-font">
                  {{
                    isCompleted(c)
                      ? '¡CONOCIMIENTO REFORZADO!'
                      : c.recovery
                        ? '¡VIDA RECUPERADA!'
                        : '¡DESAFÍO COMPLETADO!'
                  }}
                </span>
                <h3 class="quest-done-title title-font">
                  {{
                    c.id === activeWorld()?.mainCount
                      ? '¡HAS LLEGADO A LA META!'
                      : '¡Excelente trabajo explorador!'
                  }}
                </h3>
                <p class="quest-explain">
                  {{ currentQuestion(c).explanation }}
                </p>

                <div class="quest-reward">
                  <span class="quest-reward-label ui-font">
                    {{ isCompleted(c) ? 'Práctica completada' : 'Recompensa al continuar:' }}
                  </span>
                  <strong class="quest-reward-value ui-font">
                    @if (!isCompleted(c)) {
                      +{{ c.xp }} XP
                    }
                    @if (c.recovery) {
                      · +1 VIDA ♥
                    }
                  </strong>
                </div>
              </div>
            }
          </div>

          <div footer class="quest-actions">
            @if (saveError()) {
              <p role="alert" class="quest-save-error">{{ saveError() }}</p>
            }
            @if (c.type === 'theory') {
              <generic-button
                variant="cyan"
                size="md"
                class="quest-cta"
                type="button"
                [disabled]="savingProgress()"
                (click)="onCompleteActivity(c)"
              >
                {{
                  c.id < (activeWorld()?.mainCount ?? c.id)
                    ? 'CONTINUAR AL DESAFÍO ' + (c.id + 1) + ' →'
                    : 'CONTINUAR →'
                }}
              </generic-button>
            } @else if (!isQuizResolved()) {
              <generic-button
                variant="cyan"
                size="md"
                class="quest-cta"
                type="button"
                [disabled]="selectedAnswer() === null"
                (click)="checkAnswer(c)"
              >
                COMPROBAR RESPUESTA →
              </generic-button>
            } @else {
              <generic-button
                variant="cyan"
                size="md"
                class="quest-cta"
                type="button"
                [disabled]="savingProgress()"
                (click)="onCompleteActivity(c)"
              >
                {{
                  c.optional
                    ? 'VOLVER AL MAPA →'
                    : c.id < (activeWorld()?.mainCount ?? c.id)
                      ? 'CONTINUAR AL DESAFÍO ' + (c.id + 1) + ' →'
                      : '¡FINALIZAR UNIDAD! →'
                }}
              </generic-button>
            }
          </div>
        </generic-modal>
      }

      <!-- RANKING PANEL — same component used by the 2D map (map.ts), reused
           as an overlay on top of the 3D iframe: tapping "Ver Ranking" on the podium next
           to the Trophy opens this instead of a separate screen. -->
      @if (rankingOpen()) {
        <app-ranking-panel (closed)="rankingOpen.set(false)" />
      }
    </div>
  `,
  styles: `
    .quest-attempt-status {
      position: absolute;
      top: 20px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 27;
      width: max-content;
      max-width: calc(100% - 40px);
      padding: 10px 18px;
      border-radius: 10px;
      background: #121620f2;
      color: #fff8dd;
      box-shadow: 0 8px 32px #0005;
      font-family: var(--font-pixel);
      font-size: 11px;
    }
    .reward-announcement {
      position: absolute;
      bottom: 145px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 26;
      pointer-events: none;
      width: max-content;
      max-width: calc(100% - 40px);
    }
    .reward-toast {
      display: flex;
      align-items: center;
      gap: 18px;
      padding: 16px 22px;
      border: 1px solid #facc1570;
      border-radius: 12px;
      background: #121620f2;
      color: #fff8dd;
      box-shadow: 0 8px 32px #0005;
      animation: reward-in 0.2s ease-out;
    }
    .reward-toast > span {
      color: #facc15;
      font-size: 28px;
    }
    .reward-toast strong,
    .reward-toast b {
      font-family: var(--font-pixel);
      font-size: 11px;
    }
    .reward-toast b {
      color: #facc15;
      white-space: nowrap;
    }
    .reward-toast p {
      margin: 6px 0 0;
      font-size: 13px;
      color: #ded9c7;
      max-width: 320px;
      overflow-wrap: anywhere;
    }
    @keyframes reward-in {
      from {
        opacity: 0;
        transform: translateY(6px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .reward-toast {
        animation: none;
      }
    }
    .world-3d {
      position: fixed;
      inset: 0;
      background: #000;
    }
    iframe {
      width: 100%;
      height: 100%;
      border: 0;
      display: block;
    }
    .role-actions {
      position: absolute;
      top: 0.6rem;
      left: 0.6rem;
      z-index: 20;
      display: flex;
      gap: 0.4rem;
    }

    /* T-40.3: the inventory takes the bar's own row and opens below it, over the dark city
       frame rather than over any of the hex world's panels. */
    .inventory-panel {
      position: absolute;
      top: 3.2rem;
      left: 0.6rem;
      z-index: 20;
      width: min(20rem, calc(100vw - 1.2rem));
      max-height: calc(100vh - 4.4rem);
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding: 0.75rem;
      border-radius: var(--radius-control);
      background: rgb(12 16 24 / 92%);
      border: var(--border-width) solid var(--accent-primary-fill);
    }
    .inventory-panel p {
      margin: 0;
      font-size: 0.875rem;
    }

    /* Text, not only a colour: the bar marks that the reading is out of date. */
    .inventory-stale-mark {
      font-size: 0.625rem;
      color: var(--accent-gold-fill);
    }
    .tutorial-dock {
      position: absolute;
      left: 20px;
      bottom: 20px;
      z-index: 25;
    }
    .tutorial-help {
      position: absolute;
      right: 20px;
      bottom: 20px;
      z-index: 25;
      display: flex;
      align-items: center;
      gap: 7px;
      border: 1px solid #57747d;
      border-radius: 6px;
      padding: 8px 12px;
      background: #121620ed;
      color: #cfe9ed;
      font-size: 12px;
      cursor: pointer;
    }
    .tutorial-help span {
      display: grid;
      place-items: center;
      border: 1px solid #82b5bd;
      border-radius: 50%;
      width: 18px;
      height: 18px;
      color: #7ffaff;
    }
    .tutorial-help:hover {
      border-color: #7ffaff;
    }
    .tutorial-help:focus-visible,
    .tutorial-notice button:focus-visible {
      outline: 2px solid #7ffaff;
      outline-offset: 4px;
    }
    .tutorial-notice {
      width: 280px;
      padding: 16px;
      border: 1px solid #7ffaff80;
      border-radius: 4px 14px 4px 4px;
      background: #121620f5;
      color: #e3f4f6;
      font-size: 14px;
      box-shadow: 0 8px 24px #0004;
    }
    .tutorial-notice p {
      margin: 8px 0 0;
      color: #b9cbd2;
      line-height: 1.5;
      font-size: 13px;
    }
    .tutorial-notice button {
      margin-top: 12px;
      color: #7ffaff;
      border: 0;
      background: transparent;
      cursor: pointer;
      padding: 6px;
    }
    .confetti-layer {
      position: absolute;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
    }
    .icon-btn {
      padding: 0.125rem 0.5rem;
      border: 1px solid rgb(255 255 255 / 0.2);
      border-radius: 0.25rem;
      background: rgb(255 255 255 / 0.1);
      color: #fff;
      cursor: pointer;
    }
  `,
})
export class World3dPageComponent implements OnInit, OnDestroy {
  /** Line under the title of the activity modal. */
  protected kicker(c: VerticalChallenge): string {
    const label =
      c.type === 'theory'
        ? 'CONTENIDO TEÓRICO'
        : this.isCompleted(c)
          ? 'MODO REPASO'
          : c.recovery
            ? 'RECUPERACIÓN DE VIDA'
            : 'DESAFÍO ' + c.id;
    return label + ' · ACTIVIDAD';
  }

  protected readonly savingProgress = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly rewardNotice = signal<{
    xp: number;
    unitCompleted: boolean;
    unitName: string;
  } | null>(null);
  private rewardTimer?: ReturnType<typeof setTimeout>;
  private rewardFallback?: ReturnType<typeof setTimeout>;
  private pendingReward: {
    type: 'celebrateProgress';
    id: string;
    unitId: string;
    activityId: string;
    xp: number;
    unitCompleted: boolean;
    unitName: string;
  } | null = null;
  private destroyed = false;
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly roles = inject(RoadmapRoleService);
  private readonly store = inject(RoadmapStore);
  private readonly challengesService = inject(ChallengesService);
  private readonly auth = inject(AuthService);
  private readonly inventoryPort = inject(InventoryDataPort);
  protected readonly openingAttempt = signal(false);
  protected readonly attemptError = signal<string | null>(null);
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');

  /**
   * T-40.3: the student's lives and items inside the 3D city, read once when the page knows
   * its course and re-read only when the student asks for it.
   *
   * `auth.roles()` is the role of the session itself, not `this.roles.role()`, which follows
   * the teacher preview: a teacher previewing the student view still must not call an
   * endpoint that answers 403 for them.
   */
  protected readonly isStudentSession = computed(() => this.auth.roles() === 'student');

  protected readonly inventory = rxResource({
    params: () => {
      const courseId = this.store.courseCohortId();
      return this.isStudentSession() && courseId ? { courseId } : undefined;
    },
    stream: ({ params }) => this.inventoryPort.getInventory(params.courseId),
  });

  /** Copy for the failure the HUD shows; the world keeps running either way. */
  protected readonly inventoryError = computed(() => {
    const error: unknown = this.inventory.error();
    return error === undefined ? undefined : inventoryErrorCopyOf(error);
  });

  /**
   * Reading of the resource, or `undefined` while it failed. `value()` throws when the
   * resource is in error state, so every template read goes through here instead.
   */
  protected readonly inventoryView = computed(() =>
    this.inventory.error() ? undefined : this.inventory.value(),
  );

  /** The panel is closed on entry so the world is not covered. */
  protected readonly inventoryOpen = signal(false);

  /** Refs used to move the focus back to the toggle without ever pulling it into the world. */
  protected readonly inventoryPanel = viewChild<ElementRef<HTMLElement>>('inventoryPanel');
  // `read` is required: a template ref on a component host resolves to the instance, not the node.
  protected readonly inventoryToggle = viewChild('inventoryToggle', { read: ElementRef });
  protected readonly tutorial = new TutorialState(
    ((): Storage | undefined => {
      try {
        return window.localStorage;
      } catch {
        return undefined;
      }
    })(),
  );
  protected readonly tutorialAvailable = computed(
    () =>
      this.roles.role() === 'STUDENT' &&
      !!this.tutorial.scene()?.ready &&
      !this.tutorial.scene()?.busy &&
      !this.activeChallenge() &&
      !this.rankingOpen() &&
      !this.rewardNotice(),
  );
  protected readonly tutorialVisible = computed(
    () =>
      this.tutorialAvailable() &&
      this.tutorial.status() === 'active' &&
      !!this.tutorial.destination(),
  );

  private readonly synchronizeTutorial = effect(() => {
    const destination = this.tutorial.destination();
    this.sendTutorial({
      type: 'tutorialControl',
      visible: this.tutorialVisible(),
      step: this.tutorial.step(),
      attempt: this.tutorial.attempt(),
      unitId: destination?.unitId ?? null,
      activityId: destination?.activityId ?? null,
      paused: !!this.activeChallenge() || this.rankingOpen(),
    });
  });

  private sendTutorial(message: object): void {
    this.frame()?.nativeElement.contentWindow?.postMessage(message, window.location.origin);
  }
  protected focusWorld(): void {
    this.frame()?.nativeElement.contentWindow?.focus();
  }

  /**
   * Escape closes the inventory panel. The key only reaches this listener while the focus is
   * in the page itself, never while it is inside the iframe, so it takes nothing away from
   * the 3D world.
   */
  @HostListener('document:keydown', ['$event'])
  protected onKeyDown(e: KeyboardEvent): void {
    if (e.key !== 'Escape' || !this.inventoryOpen()) return;
    this.closeInventory();
    e.preventDefault();
  }

  /** Closes the inventory panel, returning the focus to its button only if the panel had it. */
  protected closeInventory(): void {
    const hadFocus = this.inventoryPanel()?.nativeElement.contains(document.activeElement) ?? false;
    this.inventoryOpen.set(false);
    if (hadFocus) this.focusInventoryToggle();
  }

  /**
   * The toggle is a `generic-button`, so the element that can actually take the focus is the
   * native button it wraps. The world keeps the focus in every other case.
   */
  private focusInventoryToggle(): void {
    const host = this.inventoryToggle()?.nativeElement as HTMLElement | undefined;
    if (!host) return;
    if (host.tagName === 'BUTTON') host.focus();
    else host.querySelector('button')?.focus();
  }
  protected skipTutorial(): void {
    this.tutorial.skip();
    this.focusWorld();
  }
  protected restartTutorial(): void {
    this.tutorial.restart();
    this.focusWorld();
  }

  // 3D exploration tool (Three.js) brought by the 3D team — see 3D/city_generator.html.
  // Served as a static asset in src/assets/roadmap/world-3d/ (manual copy for now).
  protected readonly world3dUrl: SafeResourceUrl = this.sanitizer.bypassSecurityTrustResourceUrl(
    '/assets/roadmap/world-3d/index.html',
  );

  private readonly onMessage = (event: MessageEvent): void => {
    // The embedded world is the only authorized sender, also for its earlier actions.
    const frameWin = this.frame()?.nativeElement?.contentWindow;
    if (frameWin && event.source !== frameWin) return;
    if (event.origin !== window.location.origin && event.origin !== 'null' && event.origin !== '') {
      if (
        !event.origin.startsWith('http://localhost') &&
        !event.origin.startsWith('http://127.0.0.1')
      )
        return;
    }
    const data: unknown = event.data;
    const head = data as { type?: unknown; id?: unknown; attempt?: unknown } | null;
    if (head?.type === 'celebrationStarted' && head.id === this.pendingReward?.id) {
      this.showReward();
      return;
    }
    if (isTutorialScene(data)) {
      if (this.roles.role() === 'STUDENT') this.tutorial.receiveScene(data);
      return;
    }
    if (
      head?.type === 'tutorialMoved' &&
      typeof head.attempt === 'number' &&
      Number.isInteger(head.attempt)
    ) {
      if (this.tutorialVisible()) this.tutorial.moved(head.attempt);
      return;
    }
    if (isMessageEnterActivity(data)) {
      this.openChallenge(data.unitId, data.activityId);
    } else if (isMessageOpenRanking(data)) {
      this.rankingOpen.set(true);
    } else if (isMessageOpenMaterials(data)) {
      void this.router.navigate(['/roadmap/student/materials']);
    } else if (isMessageOpenUnitPlay(data)) {
      const courseId = this.store.courseCohortId();
      const unitId = data.unitId;
      void this.router
        .navigate(['/roadmap/play', courseId, unitId])
        .catch(() => false)
        .then(success => {
          if (!success) {
            void this.router.navigate(['/roadmap/student/play', unitId]).catch(() => false);
          }
        });
    }
  };

  protected readonly rankingOpen = signal(false);

  ngOnInit(): void {
    // The route carries the course id (/roadmap/student/course/:id = courseCohortId): this world
    // shows that course's roadmap (phase 4b of the move to nodes).
    const id = this.route.snapshot.paramMap.get('id');
    if (id) this.store.open(id);
    window.addEventListener('message', this.onMessage);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    clearTimeout(this.rewardTimer);
    clearTimeout(this.rewardFallback);
    window.removeEventListener('message', this.onMessage);
    this.tutorial.dispose();
  }

  // Counter, not a boolean: an iframe without a `src` yet fires a "phantom" `load`
  // on `about:blank` BEFORE Angular finishes applying the `[src]` binding
  // (which only navigates on the next change detection cycle). With a boolean,
  // that first load set `loaded=true` and the `effect` sent the message to that phantom
  // window that was about to be discarded; when the real iframe finished
  // loading and fired ITS own `load`, `loaded` was already `true` → the signal did not
  // change value → the `effect` never ran again → the real 3D world
  // never received the sections/XP/lives (it kept the default values).
  private readonly loads = signal(0);

  protected onFrameLoad(): void {
    this.tutorial.scene.set(null);
    this.loads.update(n => n + 1);
  }

  /**
   * Sends the viewer the course's real sections (id, name, order, biome, whether it is already
   * solved, and its activities with completion status) plus the student's current
   * xp/lives — it feeds both the explorer's card and the 3D challenge
   * islands (one per section, see `buildChallengeIsland` in index.html). An
   * `effect` instead of a single send on the iframe's `load`: this way the city/islands
   * update by themselves as soon as the student completes a challenge (see `onCompleteActivity`
   * below, which calls `store.addProgress` and triggers this same effect again).
   */
  private readonly syncStatus = effect(() => {
    if (this.loads() === 0) return;
    const contentWindow = this.frame()?.nativeElement.contentWindow;
    if (!contentWindow) return;

    const progress = this.store.progress();
    const completed = new Set(
      (progress?.nodes ?? []).filter(n => n.status === 'completed').map(n => n.nodeId),
    );
    // Same definition of "solved section" as the 2D map (map.ts `islands`): it only looks at
    // the mandatory activities, so an optional "Free practice" left undone does not block it.
    const sections = [...this.store.sections()]
      .sort((a, b) => a.order - b.order)
      .map(u => {
        const mandatory = u.activities.filter(a => a.isMandatory);
        const solved = mandatory.length > 0 && mandatory.every(a => completed.has(a.id));
        // Old activities (from before the editor asked for difficulty when creating them)
        // may not have it saved — treat them as BASICO instead of 0 XP, so they do not
        // become invisible to the section's progress calculation.
        const xpFor = (a: (typeof u.activities)[number]): number =>
          a.type === 'theory' ? 0 : XP_BY_DIFFICULTY[a.difficulty ?? 'BASIC'];
        // XP of THIS section (not the student's total): how much they earned from its challenges vs. how much
        // they would earn by completing all of them — it is what the card shows for the section in progress.
        const xpSection = u.activities
          .filter(a => completed.has(a.id))
          .reduce((sum, a) => sum + xpFor(a), 0);
        const xpSectionMax = u.activities.reduce((sum, a) => sum + xpFor(a), 0);
        return {
          id: u.id,
          name: u.name,
          order: u.order,
          biome: u.biome,
          solved,
          xpThreshold: u.xpThreshold,
          xpSection,
          xpSectionMax,
          activities: u.activities.map(a => ({
            id: a.id,
            name: a.name,
            type: a.type,
            difficulty: a.difficulty,
            description: a.description,
            completed: completed.has(a.id),
            // Chosen icon, or the type's default (HU-43, T-43.4, CA4) — resolved here so the
            // static 3D world (index.html) only needs to map iconKey -> shape, not duplicate
            // the type -> default-icon rule.
            iconKey: a.iconKey ?? defaultIconKeyOf(a.type),
          })),
        };
      });

    contentWindow.postMessage(
      {
        type: 'setSections',
        sections,
        xpTotal: progress?.xpTotal ?? 0,
        currentLives: progress?.currentLives ?? 3,
        // Mocked streak same as in map.ts (`streakDays = signal(10)`, no mechanics
        // yet) — it feeds the dynamic billboard of the 3D hub until there is a real calculation.
        streakDays: 10,
      },
      window.location.origin,
    );
  });

  // Challenges and Interactive Activity (3D island) — same data model and interaction
  // as section-map.ts (2D map), ported as an overlay over the persistent iframe instead
  // of a separate route.
  protected readonly activeUnitId = signal<string | null>(null);
  protected readonly activeWorld = signal<GeneratedWorld | null>(null);
  protected readonly activeChallenge = signal<VerticalChallenge | null>(null);
  protected readonly selectedAnswer = signal<number | null>(null);
  protected readonly isQuizResolved = signal<boolean>(false);
  protected readonly quizFeedback = signal<string | null>(null);
  protected readonly soundEnabled = signal<boolean>(true);
  private readonly localLives = signal<number>(3);

  protected readonly lives = computed(
    () => this.store.progress()?.currentLives ?? this.localLives(),
  );

  // Same theme heuristic as section-map.ts: prioritizes the biome chosen by the
  // teacher and falls back to name/order for old sections with no biome or with one with no 2D theme.
  private resolveTheme(u: Section): WorldTheme {
    if (u.biome) {
      const themeOfBiome = BIOME_TO_WORLD_THEME[u.biome];
      if (themeOfBiome) return themeOfBiome;
    }
    const name = u.name.toLowerCase();
    if (name.includes('desierto') || name.includes('fundamento') || u.order === 1) return 'desert';
    if (name.includes('selva') || name.includes('control') || u.order === 2) return 'jungle';
    if (
      name.includes('castillo') ||
      (name.includes('funcion') && !name.includes('concurrencia')) ||
      u.order === 3
    )
      return 'castle';
    if (
      name.includes('nieve') ||
      name.includes('montaña') ||
      name.includes('taiga') ||
      name.includes('estructura de datos') ||
      u.order === 4
    )
      return 'snow';
    if (
      name.includes('nether') ||
      name.includes('lava') ||
      name.includes('concurrencia') ||
      name.includes('redes') ||
      u.order === 5
    )
      return 'nether';
    if (name.includes('espacio') || name.includes('orbital') || name.includes('planeta'))
      return 'space';
    return (['desert', 'jungle', 'castle', 'snow', 'nether', 'space'] as const)[(u.order - 1) % 6];
  }

  private openChallenge(unitId: string, activityId: string): void {
    const u = this.store.sectionById(unitId);
    if (!u) return;

    const theme = this.resolveTheme(u);
    const baseChallenges: VerticalChallenge[] = u.activities.map((act, i) => ({
      id: i + 1,
      activityId: act.id,
      challengeId: act.challengeId,
      title: act.name,
      type: act.type,
      difficulty: act.difficulty ?? 'BASIC',
      minutes: 8,
      // 'theory' is not evaluated: it grants no XP (see the same criterion in section-map.ts).
      xp: act.type === 'theory' ? 0 : XP_BY_DIFFICULTY[act.difficulty ?? 'BASIC'],
      description: act.description?.trim() ? act.description : defaultDescription(act.type),
      resourceUrl: act.resourceUrl,
      resourceType: act.resourceType,
      x: 50,
      y: 50,
    }));
    const world = generateVerticalWorld(theme, baseChallenges);
    const challenge = world.challenges.find(c => c.activityId === activityId);
    if (!challenge) return;

    this.activeUnitId.set(unitId);
    this.activeWorld.set(world);
    this.openActivity(challenge);
    this.tutorial.opened(unitId, activityId);
  }

  protected openActivity(c: VerticalChallenge): void {
    this.saveError.set(null);
    if ((c.type === 'practical-challenge' || c.type === 'theoretical-challenge') && c.challengeId) {
      this.startChallengeAttempt(c);
      return;
    }
    this.selectedAnswer.set(null);
    this.isQuizResolved.set(false);
    this.quizFeedback.set(null);
    this.activeChallenge.set(c);
  }

  /**
   * Real challenges (practical/theoretical) open the Motor de Desafíos attempt in a new
   * route instead of the local quiz — same integration as section-map.ts (2D map).
   */
  private startChallengeAttempt(challenge: VerticalChallenge): void {
    if (this.openingAttempt()) return;
    const studentId = this.auth.currentUser()?.id;
    const nodeId = challenge.activityId;
    const challengeId = challenge.challengeId;
    if (!studentId || !nodeId || !challengeId) {
      this.attemptError.set('No se pudo identificar el desafío o la sesión del alumno.');
      return;
    }

    this.openingAttempt.set(true);
    this.attemptError.set(null);
    this.challengesService
      .startAttempt(challengeId, {
        courseId: this.store.courseCohortId(),
        nodeId,
        attemptType: 'NORMAL',
      })
      .subscribe({
        next: attempt => {
          this.openingAttempt.set(false);
          if (challenge.type === 'theoretical-challenge') {
            void this.router.navigate(['/challenges/theoretical/attempts', attempt.attemptId]);
          } else {
            void this.router.navigate(['/challenges/practical/attempts', attempt.attemptId], {
              queryParams: { desafioId: attempt.challengeId, alumnoId: studentId },
            });
          }
        },
        error: () => {
          this.openingAttempt.set(false);
          this.attemptError.set('No se pudo abrir el intento. Intentá nuevamente.');
        },
      });
  }

  protected closeActivity(): void {
    if (this.savingProgress()) return;
    this.activeChallenge.set(null);
    this.activeWorld.set(null);
    this.activeUnitId.set(null);
    if (!this.pendingReward && !this.rewardNotice()) this.tutorial.closedChallenge();
    this.focusWorld();
  }

  protected isCompleted(c: VerticalChallenge): boolean {
    if (!c.activityId) return false;
    return (this.store.progress()?.nodes ?? []).some(
      n => n.nodeId === c.activityId && n.status === 'completed',
    );
  }

  protected currentQuestion(c: VerticalChallenge): QuestionData {
    return (
      this.activeWorld()?.questions[c.id] ?? {
        question: '¿Cuál es el propósito principal de esta actividad?',
        options: [
          'Aprender y validar los conceptos',
          'Saltar al final sin responder',
          'Ninguna de las anteriores',
        ],
        correct: 0,
        explanation: '¡Excelente! Resolver las actividades te permite progresar y subir de nivel.',
      }
    );
  }

  /** Embeddable URL of the material of a 'theory' node (see resource-embed.util.ts). */
  protected embedUrl(c: VerticalChallenge): SafeResourceUrl {
    const url = toEmbedUrl(c.resourceType ?? 'pdf', c.resourceUrl ?? '');
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  }

  protected checkAnswer(c: VerticalChallenge): void {
    const ans = this.selectedAnswer();
    if (ans === null) return;
    const q = this.currentQuestion(c);

    if (ans === q.correct) {
      this.isQuizResolved.set(true);
      this.quizFeedback.set(null);
      this.playAudioTone(true);
    } else {
      this.playAudioTone(false);
      if (!this.isCompleted(c) && !c.recovery) {
        this.localLives.update(v => Math.max(0, v - 1));
        this.store.addProgress(0, undefined, this.localLives());
      }
      this.quizFeedback.set(
        this.lives() === 0 && !c.recovery
          ? '¡Te has quedado sin vidas! Ve al nodo de recuperación para recargar tus corazones.'
          : 'Respuesta incorrecta. Revisa la consigna y vuelve a intentarlo.',
      );
    }
  }

  protected onCompleteActivity(c: VerticalChallenge): void {
    if (
      this.savingProgress() ||
      this.activeChallenge() !== c ||
      (c.type !== 'theory' && !this.isQuizResolved())
    )
      return;
    const wasAlreadyCompleted = this.isCompleted(c);
    if (wasAlreadyCompleted && !c.recovery) {
      this.closeActivity();
      return;
    }
    const unitId = this.activeUnitId();
    const unit = unitId ? this.store.sectionById(unitId) : undefined;
    const previous = this.store.progress();
    const previousXp = previous?.xpTotal ?? 0;
    const required = unit?.activities.filter(a => a.isMandatory) ?? [];
    const wasResolved =
      required.length > 0 &&
      required.every(a => previous?.nodes.some(n => n.nodeId === a.id && n.status === 'completed'));
    this.savingProgress.set(true);
    this.saveError.set(null);
    this.store.addProgress(
      wasAlreadyCompleted ? 0 : c.xp,
      c.activityId,
      c.recovery ? 3 : this.localLives(),
      confirmed => {
        if (this.destroyed) return;
        this.savingProgress.set(false);
        if (c.recovery) this.localLives.set(3);
        if (
          !c.recovery &&
          c.type !== 'theory' &&
          unitId &&
          c.activityId &&
          confirmed.nodes.some(n => n.nodeId === c.activityId && n.status === 'completed')
        ) {
          this.pendingReward = {
            type: 'celebrateProgress',
            id: crypto.randomUUID(),
            unitId,
            activityId: c.activityId,
            xp: Math.max(0, confirmed.xpTotal - previousXp),
            unitName: unit?.name ?? '',
            unitCompleted:
              !wasResolved &&
              required.length > 0 &&
              required.every(a =>
                confirmed.nodes.some(n => n.nodeId === a.id && n.status === 'completed'),
              ),
          };
          this.sendTutorial(this.pendingReward);
          // A missing scene must never hide a successfully saved reward.
          clearTimeout(this.rewardFallback);
          this.rewardFallback = setTimeout(() => this.showReward(), 3000);
        }
        this.closeActivity();
      },
      () => {
        if (this.destroyed) return;
        this.savingProgress.set(false);
        this.saveError.set('No se pudo guardar. Intentá continuar nuevamente.');
      },
    );
    // The `syncStatus` `effect` already fires by itself (store.progress() changed with
    // addProgress) and sends the 3D island the updated activity state —
    // no separate message is needed to refresh the node just completed.
  }

  private showReward(): void {
    if (!this.pendingReward || this.destroyed) return;
    clearTimeout(this.rewardFallback);
    clearTimeout(this.rewardTimer);
    this.rewardNotice.set(this.pendingReward);
    this.pendingReward = null;
    this.rewardTimer = setTimeout(() => {
      this.rewardNotice.set(null);
      this.tutorial.closedChallenge();
    }, 2500);
  }

  // Web Audio Sound Effects — same as section-map.ts.
  private playAudioTone(success: boolean): void {
    if (!this.soundEnabled()) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      const now = ctx.currentTime;

      if (success) {
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.08);
        osc.frequency.setValueAtTime(783.99, now + 0.16);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.start(now);
        osc.stop(now + 0.35);
      } else {
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.setValueAtTime(146.83, now + 0.1);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.start(now);
        osc.stop(now + 0.28);
      }
    } catch {
      /* Audio is optional: ignore playback errors. */
    }
  }
}
