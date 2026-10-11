import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  inject,
  OnDestroy,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { A11yModule } from '@angular/cdk/a11y';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';
import { I18nPort, TPipe } from '../../../../core/i18n';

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
  imports: [GenericBadge, GenericButton, MarketAccessComponent, A11yModule, TPipe],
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
          <generic-button
            variant="secondary"
            size="sm"
            (click)="startExit()"
            [attr.title]="'shop.closeTitle' | t"
          >
            ✕ {{ 'shop.exit' | t }}
            <kbd class="shop-kbd">ESC</kbd>
          </generic-button>
        </div>
      </header>

      <app-market-access mode="open-market" class="shop-access" (openMarket)="openMarket.emit()" />

      @if (transitioning()) {
        <div class="veil" [class.veil-on]="transitionOpaque()">
          <div class="veil-body">
            <span class="veil-icon" aria-hidden="true">🗝️</span>
            <h2 class="veil-title title-font">{{ transitionText() }}</h2>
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
      background: var(--tpi-bg, #130a21);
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
      background: radial-gradient(transparent, transparent, rgb(0 0 0 / 60%));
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
      padding: 1rem;
      pointer-events: auto;
    }

    .shop-keys {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.375rem 0.875rem;
      border: 1px solid color-mix(in srgb, var(--tpi-text, #ffffff) 20%, transparent);
      border-radius: 0.75rem;
      background: rgb(0 0 0 / 75%);
      backdrop-filter: blur(12px);
      box-shadow: 0 20px 25px -5px rgb(0 0 0 / 30%);
      color: var(--tpi-text, #ffffff);
    }

    .shop-keys-icon {
      font-size: 0.875rem;
    }

    .shop-keys-text {
      font:
        500 10px ui-monospace,
        monospace;
      color: var(--tpi-text-secondary, #e5e7eb);
    }

    .shop-sign {
      position: relative;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.5rem 1.5rem;
      border: 2px solid color-mix(in srgb, var(--tpi-warning, #caa462) 90%, transparent);
      border-radius: 1rem;
      background: linear-gradient(
        90deg,
        rgb(33 21 56 / 95%),
        rgb(43 27 70 / 95%),
        rgb(33 21 56 / 95%)
      );
      backdrop-filter: blur(12px);
      box-shadow: 0 25px 50px -12px rgb(0 0 0 / 50%);
      color: var(--tpi-warning, #f5e6c8);
    }

    .shop-sign-icon {
      font-size: 1rem;
    }

    .shop-sign-title {
      font: 800 0.875rem serif;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--tpi-text, #fdf6e2);
      text-shadow: 0 4px 3px rgb(0 0 0 / 30%);
    }

    .shop-side {
      display: flex;
      align-items: center;
      gap: 0.625rem;
    }

    .shop-kbd {
      display: none;
      padding: 0 0.25rem;
      border: 1px solid color-mix(in srgb, var(--tpi-text, #ffffff) 20%, transparent);
      border-radius: 0.25rem;
      background: rgb(0 0 0 / 40%);
      font-size: 8px;
    }

    .veil {
      position: absolute;
      inset: 0;
      z-index: 40;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background: var(--tpi-bg, #130a21);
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
      gap: 0.75rem;
      padding-inline: 1rem;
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
      color: var(--tpi-warning, #fcd34d);
    }

    .veil-note {
      font:
        0.75rem ui-monospace,
        monospace;
      color: var(--tpi-text-secondary, #9ca3af);
    }

    @media (min-width: 640px) {
      .shop-top {
        padding: 1.5rem;
      }
      .shop-keys-text {
        font-size: 0.75rem;
      }
      .shop-sign {
        padding: 0.625rem 2rem;
      }
      .shop-sign-icon {
        font-size: 1.25rem;
      }
      .shop-sign-title {
        font-size: 1.125rem;
      }
      .shop-side {
        gap: 0.75rem;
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
  private readonly i18n = inject(I18nPort);

  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('shopCanvas');
  private readonly shopBoxRef = viewChild.required<ElementRef<HTMLElement>>('shopBox');

  protected readonly reducedMotion = prefersReducedMotion();

  readonly closed = output<void>();
  readonly openMarket = output<void>();

  readonly nearCounter = signal(false);

  readonly transitioning = signal(true);
  readonly transitionOpaque = signal(true);
  readonly transitionText = signal(this.i18n.t('shop.entering'));

  ngAfterViewInit(): void {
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
    this.transitionText.set(this.i18n.t('shop.leaving'));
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
