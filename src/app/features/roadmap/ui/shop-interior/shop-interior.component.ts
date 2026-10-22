import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  inject,
  input,
  OnDestroy,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';

import { A11yModule } from '@angular/cdk/a11y';

import { GenericBadge, GenericButton, GenericIcon, GenericTooltip } from '@2026-p4-fe/ui';
import { TPipe } from '../../../../core/i18n';

import { AudioService } from '../../engine/audio.service';
import { AvatarModularService, type AvatarBuild } from '../../engine/avatar-modular.service';
import { DungeonShop3dService } from '../../engine/dungeon-shop-3d.service';
import type { Avatar } from '../../domain/world-gen/world-gen';
import { MarketAccessComponent } from '../market-access/market-access.component';

/**
 * Full-screen 3D interior of the world's bazaar (T-40.7). It only presents the
 * room: the catalog, the balances and the simulated purchase that T-40.4 removed
 * stay out, so the only destinations are the real Market screen (via the banner
 * or the vendor) and the world again (via the exit). Closing with Escape belongs
 * to the page, not to this component.
 */
@Component({
  selector: 'app-shop-interior',
  imports: [
    GenericBadge,
    GenericButton,
    GenericIcon,
    GenericTooltip,
    MarketAccessComponent,
    A11yModule,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      #shopBox
      class="shop rm-dark"
      role="dialog"
      aria-modal="true"
      [attr.aria-label]="'shop.title' | t"
      tabindex="-1"
      cdkTrapFocus
      [class.shop-reduced]="reducedMotion"
    >
      <canvas #shopCanvas class="shop-canvas"></canvas>

      <div class="shop-vignette"></div>

      <header class="shop-top">
        <div class="shop-keys">
          <span class="shop-keys-icon" aria-hidden="true">🎮</span>
          <span class="shop-keys-text">{{ 'shop.moveHint' | t }}</span>
          @if (nearCounter()) {
            <generic-badge class="pulse" tone="gold" size="sm">
              {{ 'shop.nearCounter' | t }}
            </generic-badge>
          }
        </div>

        <div class="shop-sign">
          <span class="shop-sign-icon" aria-hidden="true">⚔️</span>
          <h1 class="shop-sign-title title-font">{{ 'shop.title' | t }}</h1>
          <span class="shop-sign-icon" aria-hidden="true">⚔️</span>
        </div>

        <div class="shop-side">
          <generic-tooltip [text]="'shop.closeTitle' | t">
            <generic-button variant="secondary" size="sm" (click)="startExit()">
              <generic-icon name="close" [size]="16" />
              {{ 'shop.exit' | t }}
              <kbd class="shop-kbd">ESC</kbd>
            </generic-button>
          </generic-tooltip>
        </div>
      </header>

      <app-market-access mode="open-market" class="shop-access" (openMarket)="openMarket.emit()" />

      <div role="status" class="tpi-sr-only" aria-live="polite">
        @if (transitioning()) {
          {{ 'shop.' + transitionPhase() | t }}. {{ 'shop.waitNote' | t }}
        }
      </div>

      @if (transitioning()) {
        <div class="veil" [class.veil-on]="transitionOpaque()" aria-hidden="true">
          <div class="veil-body">
            <span class="veil-icon" aria-hidden="true">🗝️</span>
            <h2 class="veil-title title-font">{{ 'shop.' + transitionPhase() | t }}</h2>
            <p class="veil-note">{{ 'shop.waitNote' | t }}</p>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .pulse {
      animation: generic-pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
    }

    .shop-reduced .pulse,
    .shop-reduced .veil-icon {
      animation: none;
    }

    .shop-reduced .veil {
      transition: none;
    }

    .shop {
      position: fixed;
      inset: 0;
      z-index: 50;
      overflow: hidden;
      background: var(--tpi-bg, var(--color-base-100));
      user-select: none;
    }

    .shop-canvas {
      position: absolute;
      inset: 0;
      display: block;
      width: 100%;
      height: 100%;
      cursor: grab;
    }

    .shop-canvas:active {
      cursor: grabbing;
    }

    .shop-vignette {
      position: absolute;
      inset: 0;
      background: radial-gradient(
        transparent,
        transparent,
        color-mix(in srgb, var(--color-base-100) 6000%, transparent)
      );
      pointer-events: none;
    }

    .shop-top {
      position: absolute;
      top: 0;
      right: 0;
      left: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: var(--space-4);
      pointer-events: auto;
    }

    .shop-keys {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      padding: calc(var(--space-1) * 1.5) calc(var(--space-3) + (var(--space-1) / 2));
      border: 1px solid color-mix(in srgb, var(--tpi-text, var(--text-primary)) 20%, transparent);
      border-radius: var(--radius-card);
      background: color-mix(in srgb, var(--color-base-100) 7500%, transparent);
      backdrop-filter: blur(12px);
      box-shadow: 0 20px 25px -5px color-mix(in srgb, var(--color-base-100) 3000%, transparent);
      color: var(--tpi-text, var(--text-primary));
    }

    .shop-keys-icon {
      font-size: 0.875rem;
    }

    .shop-keys-text {
      font-family: var(--font-ui);
      font-size: 0.75rem;
      font-weight: 500;
      color: var(--tpi-text-secondary, var(--text-primary));
    }

    .shop-sign {
      position: relative;
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-2) var(--space-5);
      border: 1px solid color-mix(in srgb, var(--accent-primary-fill) 40%, transparent);
      border-radius: var(--radius-card);
      background: var(--tpi-surface);
      box-shadow: var(--shadow-card);
      color: var(--tpi-text);
    }

    .shop-sign-icon {
      font-size: 1rem;
    }

    .shop-sign-title {
      font: 800 0.875rem serif;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--tpi-text, var(--text-primary));
      text-shadow: 0 4px 3px color-mix(in srgb, var(--color-base-100) 3000%, transparent);
    }

    .shop-side {
      display: flex;
      align-items: center;
      gap: calc(var(--space-2) + (var(--space-1) / 2));
    }

    .shop-kbd {
      display: none;
      padding: 0 var(--space-1);
      border: 1px solid color-mix(in srgb, var(--tpi-text, var(--text-primary)) 20%, transparent);
      border-radius: var(--radius-control);
      background: color-mix(in srgb, var(--color-base-100) 4000%, transparent);
      font-size: 0.75rem;
    }

    .veil {
      position: absolute;
      inset: 0;
      z-index: 40;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background: var(--tpi-bg, var(--color-base-100));
      opacity: 0;
      transition: opacity 0.7s ease-in-out;
      pointer-events: none;
    }

    .veil-on {
      opacity: 1;
    }

    .veil-body {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-3);
      padding-inline: var(--space-4);
      text-align: center;
    }

    .veil-icon {
      font-size: 2.25rem;
      animation: veil-spin 1s linear infinite;
    }

    @keyframes veil-spin {
      to {
        transform: rotate(360deg);
      }
    }

    .veil-title {
      font-size: 1rem;
      font-weight: 800;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--tpi-warning, var(--color-accent));
    }

    .veil-note {
      font-family: var(--font-ui);
      font-size: 0.75rem;
      color: var(--tpi-text-secondary, var(--text-secondary));
    }

    @media (min-width: 640px) {
      .shop-top {
        padding: var(--space-5);
      }
      .shop-keys-text {
        font-size: 0.75rem;
      }
      .shop-sign {
        padding: calc(var(--space-2) + (var(--space-1) / 2)) var(--space-6);
      }
      .shop-sign-icon {
        font-size: 1.25rem;
      }
      .shop-sign-title {
        font-size: 1.125rem;
      }
      .shop-side {
        gap: var(--space-3);
      }
      .shop-kbd {
        display: inline-block;
      }
      .veil-icon {
        font-size: 3rem;
      }
      .veil-title {
        font-size: 1.25rem;
      }
    }
  `,
})
export class ShopInteriorComponent implements AfterViewInit, OnDestroy {
  private readonly shop3d = inject(DungeonShop3dService);
  private readonly audio = inject(AudioService);
  private readonly avatarModular = inject(AvatarModularService);

  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('shopCanvas');
  private readonly shopBoxRef = viewChild.required<ElementRef<HTMLElement>>('shopBox');

  protected readonly reducedMotion = prefersReducedMotion();

  readonly closed = output<void>();
  readonly openMarket = output<void>();

  /** Biome of the world it was opened from: `japan` swaps the room for its apartment. */
  readonly biome = input<string>();

  readonly nearCounter = signal(false);

  readonly transitioning = signal(true);
  readonly transitionOpaque = signal(true);
  readonly transitionPhase = signal<'entering' | 'leaving'>('entering');

  private readonly document = inject(DOCUMENT);
  /** Element that had the focus before the bazaar opened; it gets it back on close. */
  private returnFocusTo: HTMLElement | null = null;

  ngAfterViewInit(): void {
    const active = this.document.activeElement;
    this.returnFocusTo =
      active instanceof HTMLElement && active !== this.document.body ? active : null;
    this.shopBoxRef().nativeElement.focus();
    void this.initScene();
  }

  private async initScene(): Promise<void> {
    const canvas = this.canvasRef().nativeElement;

    let avatarSpec: Avatar | AvatarBuild = 'Knight';
    const config = this.avatarModular.read();
    if (config) {
      try {
        avatarSpec = await this.avatarModular.buildAvatar(config);
      } catch {
        avatarSpec = 'Knight';
      }
    }

    await this.shop3d.init(
      canvas,
      {
        onVendorClick: () => this.proceedToMarket(),
        onNearCounter: (isNear: boolean) => this.nearCounter.set(isNear),
      },
      avatarSpec,
      this.biome(),
    );

    this.audio.playUnlock();

    setTimeout(() => {
      this.transitionOpaque.set(false);
      setTimeout(() => this.transitioning.set(false), 700);
    }, 400);
  }

  private proceedToMarket(): void {
    this.shop3d.triggerVendorReaction();
    this.audio.playClick();
    this.openMarket.emit();
  }

  startExit(): void {
    this.transitionPhase.set('leaving');
    this.transitioning.set(true);
    setTimeout(() => {
      this.transitionOpaque.set(true);
      setTimeout(() => {
        this.shop3d.destroy();
        this.closed.emit();
      }, 650);
    }, 20);
  }

  @HostListener('window:resize')
  onResize(): void {
    const canvas = this.canvasRef().nativeElement;
    this.shop3d.resize(canvas.clientWidth, canvas.clientHeight);
  }

  ngOnDestroy(): void {
    this.shop3d.destroy();
    // The kit has no full-screen overlay to do it (GenericModal/GenericDrawer stop at xl), so the
    // focus is returned here, as the app's focus directive does for the kit overlays.
    if (this.returnFocusTo?.isConnected) this.returnFocusTo.focus();
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  } catch {
    return false;
  }
}
