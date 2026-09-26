import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  inject,
  model,
  OnDestroy,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { DungeonShop3dService } from '../../engine/dungeon-shop-3d.service';
import { AudioService } from '../../engine/audio.service';
import { AvatarModularService, type AvatarBuild } from '../../engine/avatar-modular.service';
import type { Avatar } from '../../domain/world-gen/world-gen';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import { ShopCatalogComponent } from './shop-catalog.component';
import { ShopVendorComponent } from './shop-vendor.component';

export interface ShopPropItem {
  id: string;
  emoji: string;
  name: string;
  type: 'Arma' | 'Defensa' | 'Consumible' | 'Reliquia' | 'Cosmético';
  price: number;
  desc: string;
  dialog: string;
}

export const SHOP_ITEMS: ShopPropItem[] = [
  {
    id: 'pocion',
    emoji: '🧪',
    name: 'Elixir de Sabiduría',
    type: 'Consumible',
    price: 15,
    desc: 'Brebaje destilado de hierbas silvestres que expande tu agilidad mental.',
    dialog: 'Destilada con bayas de la montaña... sabe a fresa y agudiza tus reflejos.',
  },
  {
    id: 'espada',
    emoji: '🗡️',
    name: 'Espada de Acero',
    type: 'Arma',
    price: 30,
    desc: 'Hoja forjada a mano para encarar desafíos en las torres con determinación.',
    dialog: 'Una espada confiable y equilibrada. Nunca salgas a explorar sin una.',
  },
  {
    id: 'escudo',
    emoji: '🛡️',
    name: 'Escudo Heráldico',
    type: 'Defensa',
    price: 25,
    desc: 'Reforzado con borde de hierro y heráldica de la orden de exploradores.',
    dialog: 'Un buen escudo te salvará más de una vez en terreno hostil.',
  },
  {
    id: 'llave',
    emoji: '🗝️',
    name: 'Llave de Cerrajería',
    type: 'Reliquia',
    price: 40,
    desc: 'Forjada en latón antiguo para abrir cofres sellados en los anexos.',
    dialog: 'Ningún cerrojo se resiste a una llave templada en fuego de forja.',
  },
  {
    id: 'map',
    emoji: '📜',
    name: 'Mapa Náutico Antiguo',
    type: 'Reliquia',
    price: 50,
    desc: 'Pergamino con corrientes marítimas y rutas secretas de las islas.',
    dialog: 'Ah, el mapa secreto de los navegantes... te mostrará corrientes ocultas.',
  },
  {
    id: 'brujula',
    emoji: '🧭',
    name: 'Brújula de Cristal',
    type: 'Reliquia',
    price: 35,
    desc: 'Su aguja imantada siempre apunta hacia el conocimiento inexplorado.',
    dialog: 'No apunta al norte magnético, sino a lo que más deseas aprender.',
  },
  {
    id: 'capa',
    emoji: '👑',
    name: 'Capa de Erudito',
    type: 'Cosmético',
    price: 80,
    desc: 'Tejido dorado de la corte que distingue a los estudiantes más dedicados.',
    dialog: '¡Una prenda digna de la realeza académica! Te verás imponente.',
  },
];

@Component({
  selector: 'app-dungeon-shop-modal',
  standalone: true,
  imports: [CommonModule, GenericBadge, GenericButton, ShopCatalogComponent, ShopVendorComponent],
  template: `
    <div class="shop rm-dark" role="dialog" aria-modal="true" aria-label="Bazar del Calabozo">
      <!-- Three.js 3D canvas of the diorama room -->
      <canvas #shopCanvas class="shop-canvas"></canvas>

      <!-- Subtle vignette on the edges for aesthetic depth -->
      <div class="shop-vignette"></div>

      <!-- Top header: Fantasy cartouche + Coins + Exit -->
      <header class="shop-top">
        <!-- WASD control indicator / Movement help -->
        <div class="shop-keys">
          <span class="shop-keys-icon">🎮</span>
          <span class="shop-keys-text">WASD / Flechas: Moverte</span>
          @if (nearCounter()) {
            <generic-badge class="pulse" tone="gold" size="sm">JUNTO AL MOSTRADOR</generic-badge>
          }
        </div>

        <!-- Central cartouche, Medieval Fantasy style -->
        <div class="shop-sign">
          <span class="shop-sign-icon">⚔️</span>
          <h1 class="shop-sign-title">Bazar del Calabozo</h1>
          <span class="shop-sign-icon">⚔️</span>
        </div>

        <!-- Coins and Exit button -->
        <div class="shop-side">
          <div class="shop-coins">
            <span class="shop-coins-icon">🪙</span>
            <span class="shop-coins-text">G: {{ coins() }}</span>
          </div>

          <generic-button
            variant="magenta"
            size="sm"
            (click)="startExit()"
            title="Salir al exterior [Esc]"
          >
            ✕ SALIR
            <kbd class="shop-kbd">ESC</kbd>
          </generic-button>
        </div>
      </header>

      <app-shop-vendor
        [message]="vendorMessage()"
        [prompt]="nearCounter() && !shopOpen()"
        (talk)="talkWithMerchant()"
      />

      <app-shop-catalog
        [items]="items"
        [selected]="selectedItem()"
        [owned]="owned()"
        [coins]="coins()"
        [open]="shopOpen()"
        (pick)="selectItem($event)"
        (hover)="onItemHover($event)"
        (leave)="onItemLeave()"
        (hide)="closeCatalog()"
        (buy)="buyItem($event)"
        (clear)="selectedItem.set(null)"
      />

      <!-- Cinematic Transition Screen (Entry and Exit) -->
      @if (transitioning()) {
        <div class="veil" [class.veil-on]="transitionOpaque()">
          <div class="veil-body">
            <span class="veil-icon">🗝️</span>
            <h2 class="veil-title title-font">
              {{ transitionText() }}
            </h2>
            <p class="veil-note">El bazar del mercader medieval te aguarda</p>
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

    .shop {
      position: fixed;
      inset: 0;
      z-index: 50;
      overflow: hidden;
      background: #130a21;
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
      border: 1px solid rgb(255 255 255 / 20%);
      border-radius: 0.75rem;
      background: rgb(0 0 0 / 75%);
      backdrop-filter: blur(12px);
      box-shadow: 0 20px 25px -5px rgb(0 0 0 / 30%);
      color: #fff;
    }

    .shop-keys-icon {
      font-size: 0.875rem;
    }

    .shop-keys-text {
      font:
        500 10px ui-monospace,
        monospace;
      color: #e5e7eb;
    }

    .shop-sign {
      position: relative;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.5rem 1.5rem;
      border: 2px solid rgb(202 164 98 / 90%);
      border-radius: 1rem;
      background: linear-gradient(
        90deg,
        rgb(33 21 56 / 95%),
        rgb(43 27 70 / 95%),
        rgb(33 21 56 / 95%)
      );
      backdrop-filter: blur(12px);
      box-shadow: 0 25px 50px -12px rgb(0 0 0 / 50%);
      color: #f5e6c8;
    }

    .shop-sign-icon {
      font-size: 1rem;
    }

    .shop-sign-title {
      font: 800 0.875rem serif;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: #fdf6e2;
      text-shadow: 0 4px 3px rgb(0 0 0 / 30%);
    }

    .shop-side {
      display: flex;
      align-items: center;
      gap: 0.625rem;
    }

    .shop-coins {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.375rem 0.875rem;
      border: 2px solid rgb(251 191 36 / 80%);
      border-radius: 1rem;
      background: linear-gradient(90deg, rgb(69 26 3 / 80%), rgb(0 0 0 / 80%));
      backdrop-filter: blur(12px);
      box-shadow: 0 20px 25px -5px rgb(0 0 0 / 30%);
    }

    .shop-coins-icon {
      font-size: 1.125rem;
    }

    .shop-coins-text {
      font:
        700 0.75rem ui-monospace,
        monospace;
      color: #fcd34d;
    }

    .shop-kbd {
      display: none;
      padding: 0 0.25rem;
      border: 1px solid rgb(255 255 255 / 20%);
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
      background: #130a21;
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
      color: #fcd34d;
    }

    .veil-note {
      font:
        0.75rem ui-monospace,
        monospace;
      color: #9ca3af;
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
      .shop-coins-icon {
        font-size: 1.25rem;
      }
      .shop-coins-text {
        font-size: 0.875rem;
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
export class DungeonShopModalComponent implements AfterViewInit, OnDestroy {
  private shop3d = inject(DungeonShop3dService);
  private audio = inject(AudioService);
  private avatarModular = inject(AvatarModularService);

  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('shopCanvas');

  readonly coins = model.required<number>();
  readonly owned = model.required<string[]>();
  closed = output<void>();

  readonly items = SHOP_ITEMS;

  // Catalog state: ONLY visible after talking to the merchant
  readonly shopOpen = signal(false);
  readonly nearCounter = signal(false);
  readonly selectedItem = signal<ShopPropItem | null>(null);

  // Cinematic transition states
  readonly transitioning = signal(true);
  readonly transitionOpaque = signal(true);
  readonly transitionText = signal('Entrando al Bazar del Calabozo...');

  // Dynamic merchant dialog
  readonly vendorMessage = signal(
    '¡Bienvenido a mi bazar, forastero! Camina hacia el mostrador para ver qué reliquias tengo para ti.',
  );

  @HostListener('window:keydown.escape')
  onEscape(): void {
    if (this.selectedItem()) {
      this.selectedItem.set(null);
    } else if (this.shopOpen()) {
      this.shopOpen.set(false);
    } else {
      this.startExit();
    }
  }

  @HostListener('window:resize')
  onResize(): void {
    const canvas = this.canvasRef().nativeElement;
    this.shop3d.resize(canvas.clientWidth, canvas.clientHeight);
  }

  ngAfterViewInit(): void {
    void this.initScene();
  }

  private async initScene(): Promise<void> {
    const canvas = this.canvasRef().nativeElement;

    // Get the user's customized avatar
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
        onVendorClick: () => {
          this.talkWithMerchant();
        },
        onNearCounter: (isNear: boolean) => {
          this.nearCounter.set(isNear);
          if (isNear) {
            this.vendorMessage.set(
              '¡Te escucho, noble viajero! Pulsa [E] o habla conmigo para ver mis mercancías.',
            );
          } else {
            // If the player moves away from the counter, we close the catalog
            this.shopOpen.set(false);
            this.selectedItem.set(null);
            this.vendorMessage.set(
              'Tómate tu tiempo... las mejores reliquias esperan al viajero paciente.',
            );
          }
        },
      },
      avatarSpec,
    );

    // Opening sound
    this.audio.playUnlock();

    // Fade out the transition curtain
    setTimeout(() => {
      this.transitionOpaque.set(false);
      setTimeout(() => {
        this.transitioning.set(false);
      }, 700);
    }, 400);
  }

  talkWithMerchant(): void {
    this.shop3d.triggerVendorReaction();
    this.audio.playClick();
    this.shopOpen.set(true);
    this.vendorMessage.set(
      '¡Aquí tienes lo que tengo disponible hoy! Pociones, armas y reliquias raras traídas del mar.',
    );
  }

  closeCatalog(): void {
    this.shopOpen.set(false);
    this.selectedItem.set(null);
  }

  isBought(id: string): boolean {
    return this.owned().includes(id);
  }

  selectItem(item: ShopPropItem): void {
    this.audio.playClick();
    this.selectedItem.set(item);
    this.vendorMessage.set(item.dialog);
    this.shop3d.triggerVendorReaction();
  }

  onItemHover(item: ShopPropItem): void {
    if (this.selectedItem()?.id === item.id) return;
    if (this.isBought(item.id)) {
      this.vendorMessage.set(`Ese ${item.name} ya es tuyo. Es una pieza magnífica.`);
    } else {
      this.vendorMessage.set(item.dialog);
    }
  }

  onItemLeave(): void {
    if (this.selectedItem()) return;
    if (this.shopOpen()) {
      this.vendorMessage.set(
        'Elige cualquier pieza de la lista. Cada una tiene su propia historia.',
      );
    } else if (this.nearCounter()) {
      this.vendorMessage.set('¿Quieres revisar mis mercancías? Pulsa [E] o habla conmigo.');
    }
  }

  buyItem(item: ShopPropItem): void {
    if (this.coins() < item.price || this.isBought(item.id)) {
      this.vendorMessage.set('No tienes suficientes monedas para esa pieza, aventurero.');
      return;
    }

    const newCoins = this.coins() - item.price;
    this.coins.set(newCoins);
    this.owned.update(arr => [...arr, item.id]);

    this.audio.playCoin();
    this.shop3d.triggerVendorReaction();
    this.vendorMessage.set(
      `¡Trato hecho! El ${item.name} ahora es tuyo. ¡Que te sea de gran valor!`,
    );
  }

  startExit(): void {
    this.transitionText.set('Saliendo al exterior...');
    this.transitioning.set(true);
    setTimeout(() => {
      this.transitionOpaque.set(true);
      setTimeout(() => {
        this.shop3d.destroy();
        this.closed.emit();
      }, 650);
    }, 20);
  }

  ngOnDestroy(): void {
    this.shop3d.destroy();
  }
}
