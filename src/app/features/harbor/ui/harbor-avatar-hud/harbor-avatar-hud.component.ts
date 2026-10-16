import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { GenericButton, GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import type { AvatarModularConfig } from '../../data-access/avatar-config';
import {
  ARCHETYPE_OPTIONS,
  BACKPACK_COLORS,
  BACK_OPTIONS,
  BEARD_OPTIONS,
  HAIR_COLORS,
  HAIR_OPTIONS,
  HAND_LEFT_OPTIONS,
  HAND_RIGHT_OPTIONS,
  HEAD_ITEM_OPTIONS,
  HEAD_OPTIONS,
  PANTS_OPTIONS,
  PET_OPTIONS,
  SHOES_COLORS,
  SHOES_OPTIONS,
  TORSO_OPTIONS,
  type AvatarOption,
  type ColorSwatch,
} from '../../data-access/avatar-options';
import type { HudCategory } from '../../data-access/harbor-3d.service';

/** Editor section; the service-wide `HudCategory` also admits `general` (full view). */
type EditorCategory = Exclude<HudCategory, 'general'>;

interface CategoryDef {
  id: EditorCategory;
  icon: string;
  labelKey: string;
  hintKey: string;
}

const CATEGORIES: CategoryDef[] = [
  {
    id: 'head',
    icon: '👤',
    labelKey: 'courses.harbor.hud.category.head',
    hintKey: 'courses.harbor.hud.categoryHint.head',
  },
  {
    id: 'body',
    icon: '🛡️',
    labelKey: 'courses.harbor.hud.category.body',
    hintKey: 'courses.harbor.hud.categoryHint.body',
  },
  {
    id: 'back',
    icon: '🎒',
    labelKey: 'courses.harbor.hud.category.back',
    hintKey: 'courses.harbor.hud.categoryHint.back',
  },
  {
    id: 'hands',
    icon: '⚔️',
    labelKey: 'courses.harbor.hud.category.hands',
    hintKey: 'courses.harbor.hud.categoryHint.hands',
  },
  {
    id: 'pet',
    icon: '🐾',
    labelKey: 'courses.harbor.hud.category.pet',
    hintKey: 'courses.harbor.hud.categoryHint.pet',
  },
];

interface SubtabDef {
  key: keyof AvatarModularConfig;
  labelKey: string;
}

const HUD_SUBTABS: Record<EditorCategory, SubtabDef[]> = {
  head: [
    { key: 'headStyle', labelKey: 'courses.harbor.hud.subtab.headStyle' },
    { key: 'hairStyle', labelKey: 'courses.harbor.hud.subtab.hairStyle' },
    { key: 'beardStyle', labelKey: 'courses.harbor.hud.subtab.beardStyle' },
    { key: 'headItem', labelKey: 'courses.harbor.hud.subtab.headItem' },
  ],
  body: [
    { key: 'characterClass', labelKey: 'courses.harbor.hud.subtab.characterClass' },
    { key: 'topStyle', labelKey: 'courses.harbor.hud.subtab.topStyle' },
    { key: 'pantsStyle', labelKey: 'courses.harbor.hud.subtab.pantsStyle' },
    { key: 'shoesStyle', labelKey: 'courses.harbor.hud.subtab.shoesStyle' },
  ],
  back: [{ key: 'backItem', labelKey: 'courses.harbor.hud.subtab.backItem' }],
  hands: [
    { key: 'rightHandItem', labelKey: 'courses.harbor.hud.subtab.rightHandItem' },
    { key: 'leftHandItem', labelKey: 'courses.harbor.hud.subtab.leftHandItem' },
  ],
  pet: [{ key: 'pet', labelKey: 'courses.harbor.hud.subtab.pet' }],
};

const HUD_ICONS: Record<string, string> = {
  Knight: '🛡️',
  Barbarian: '🪓',
  Mage: '🔮',
  Ranger: '🏹',
  Rogue: '🗡️',
  Skeleton_Warrior: '💀',
  Skeleton_Mage: '🧙‍♂️',
  Skeleton_Rogue: '👤',
  Skeleton_Minion: '🦴',
  Mannequin: '🧍',
  Rogue_Hooded: '🥷',
  default: '✂️',
  mage: '🧙',
  ranger: '🏹',
  knight: '🛡️',
  rogue: '🗡️',
  none: '❌',
  long: '🧔',
  short: '🧔',
  mask: '🥷',
  sneakers: '👟',
  headphones: '🎧',
  helmet: '🪖',
  bear_hat: '🐻',
  propeller_hat: '🚁',
  saiyan_scouter: '👁️',
  gamer_glasses: '👓',
  skel_helmet: '🪖',
  skel_mage_hat: '🧙',
  skel_hood: '🥷',
  star_orbit: '⭐',
  flower_antennae: '🌸',
  backpack: '🎒',
  cape: '🧣',
  keyboard_back: '⌨️',
  giant_usb: '💾',
  guitar: '🎸',
  'shield_badge.gltf': '🛡️',
  'shield_badge_color.gltf': '🛡️',
  'shield_round.gltf': '🛡️',
  'shield_round_barbarian.gltf': '🛡️',
  'shield_round_color.gltf': '🛡️',
  'shield_spikes.gltf': '🛡️',
  'shield_spikes_color.gltf': '🛡️',
  'shield_square.gltf': '🛡️',
  'shield_square_color.gltf': '🛡️',
  'Skeleton_Shield_Large_A.gltf': '🛡️',
  'Skeleton_Shield_Large_B.gltf': '🛡️',
  'Skeleton_Shield_Small_A.gltf': '🛡️',
  'Skeleton_Shield_Small_B.gltf': '🛡️',
  mouse_gamer: '🖱️',
  rubber_duck: '🦆',
  mate_argentino: '🧉',
  energy_can: '⚡',
  pokeball: '🔴',
  keyboard_gamer: '⌨️',
  'sword_1handed.gltf': '🗡️',
  'sword_2handed.gltf': '⚔️',
  'axe_1handed.gltf': '🪓',
  'axe_2handed.gltf': '🪓',
  'dagger.gltf': '🗡️',
  'staff.gltf': '🪄',
  'wand.gltf': '✨',
  'bow_withString.gltf': '🏹',
  'crossbow_1handed.gltf': '🎯',
  'Skeleton_Blade.gltf': '🗡️',
  'Skeleton_Axe.gltf': '🪓',
  'Skeleton_Staff.gltf': '🪄',
  'Skeleton_Crossbow.gltf': '🎯',
  'mug_full.gltf': '🍺',
  'mug_empty.gltf': '🍺',
  'smokebomb.gltf': '💨',
  'puzzlecube_complete.gltf': '🧩',
  ovni: '🛸',
  drone: '🚁',
  ghost: '👻',
  demon: '😈',
  fox: '🦊',
  robot: '🤖',
  robot_v2: '🦾',
  chicken: '🐔',
  owl: '🦉',
  bat: '🦇',
  alpaking: '👽',
  alien: '👽',
  dragon: '🐉',
  cactoro: '🌵',
  demon_walk: '👹',
  ninja: '🥷',
  penguin: '🐧',
  snowman: '☃️',
  yeti: '❄️',
  zombie: '🧟',
};

/**
 * Applies an archetype by propagating the class to head, torso, pants, shoes,
 * default hair and beard per class — but keeps accessories, pet, hands and
 * colors (including the face mask).
 */
export function applyArchetype(config: AvatarModularConfig, klass: string): AvatarModularConfig {
  const next: AvatarModularConfig = {
    ...config,
    characterClass: klass,
    headStyle: klass,
    hairStyle: 'default',
    topStyle: klass,
    pantsStyle: klass,
    shoesStyle: klass,
  };
  if (next.beardStyle !== 'mask') {
    next.beardStyle = klass === 'Barbarian' ? 'long' : klass === 'Ranger' ? 'short' : 'none';
  }
  return next;
}

/** Applies a head swap: hair back to default + beard per head. */
export function applyHead(config: AvatarModularConfig, head: string): AvatarModularConfig {
  const next: AvatarModularConfig = { ...config, headStyle: head, hairStyle: 'default' };
  if (head === 'Barbarian') next.beardStyle = 'long';
  else if (head === 'Ranger') next.beardStyle = 'short';
  return next;
}

interface SwatchDef {
  hex: string;
  key: string;
  val: string;
}

interface PaletteDef {
  prop: keyof AvatarModularConfig;
  current: string;
  swatches: SwatchDef[];
}

const toSwatches = (colors: ColorSwatch[]): SwatchDef[] =>
  colors.map(color => ({ hex: color.hex, key: color.key, val: color.hex }));

/**
 * Avatar editor HUD over the harbor dock: category rail, subtab chips, color
 * swatches and an option carousel. Presentational: every change is emitted
 * through `configChange`; the page persists it and previews it in 3D.
 */
@Component({
  selector: 'app-harbor-avatar-hud',
  standalone: true,
  imports: [GenericButton, GenericButtonStyle, TPipe],
  template: `
    <header class="hud-top-bar">
      <div class="hud-title">
        <span class="hud-title-icon" aria-hidden="true">✨</span>
        <div class="hud-title-text">
          <span class="hud-title-category">
            {{ 'courses.harbor.hud.title' | t }} · {{ categoryKey(currentCat()) | t }}
          </span>
          <span class="hud-subtitle">{{ 'courses.harbor.hud.liveView' | t }}</span>
        </div>
      </div>
      <div class="hud-top-actions">
        <generic-button
          class="hud-ready"
          variant="gold"
          size="sm"
          [ariaLabel]="'courses.harbor.hud.readyAria' | t"
          [attr.title]="'courses.harbor.hud.readyAria' | t"
          (click)="closed.emit()"
        >
          <span aria-hidden="true">✓</span>
          <span>{{ 'courses.harbor.hud.ready' | t }}</span>
        </generic-button>
        <generic-button
          variant="ghost"
          size="sm"
          [iconOnly]="true"
          [ariaLabel]="'courses.harbor.hud.closeAria' | t"
          [attr.title]="'courses.harbor.hud.closeAria' | t"
          (click)="closed.emit()"
        >
          <span aria-hidden="true">✕</span>
        </generic-button>
      </div>
    </header>

    <nav class="hud-rail" [attr.aria-label]="'courses.harbor.hud.sectionsAria' | t">
      @for (cat of categories; track cat.id) {
        <button
          genericButton
          variant="quiet"
          type="button"
          class="hud-rail-tab"
          [class.is-active]="currentCat() === cat.id"
          [attr.aria-pressed]="currentCat() === cat.id"
          [title]="cat.hintKey | t"
          (click)="selectCategory(cat.id)"
        >
          <span class="hud-tab-icon" aria-hidden="true">{{ cat.icon }}</span>
          <span class="hud-tab-label">{{ cat.labelKey | t }}</span>
        </button>
      }
    </nav>

    <section class="hud-tray">
      <div class="hud-tray-head">
        <div class="hud-subtabs" role="group" [attr.aria-label]="categoryKey(currentCat()) | t">
          @for (sub of currentSubtabs(); track sub.key) {
            <button
              genericButton
              variant="quiet"
              type="button"
              class="hud-chip"
              [class.is-active]="currentSubtab() === sub.key"
              [attr.aria-pressed]="currentSubtab() === sub.key"
              (click)="selectSubtab(sub.key)"
            >
              {{ sub.labelKey | t }}
            </button>
          }
        </div>

        @if (activeColorPalette(); as palette) {
          <div class="hud-swatches">
            @for (swatch of palette.swatches; track swatch.val) {
              <button
                genericButton
                variant="quiet"
                type="button"
                class="hud-swatch"
                [class.is-active]="palette.current.toLowerCase() === swatch.val.toLowerCase()"
                [attr.aria-pressed]="palette.current.toLowerCase() === swatch.val.toLowerCase()"
                [style.background]="swatch.hex"
                [title]="swatch.key | t"
                [attr.aria-label]="swatch.key | t"
                (click)="setColor(palette.prop, swatch.val)"
              ></button>
            }
          </div>
        }
      </div>

      <div class="hud-carousel">
        <button
          genericButton
          variant="quiet"
          type="button"
          class="hud-carousel-arrow"
          [title]="'courses.harbor.hud.prevOptions' | t"
          [attr.aria-label]="'courses.harbor.hud.prevOptions' | t"
          (click)="scrollCarousel(-220)"
        >
          <span aria-hidden="true">‹</span>
        </button>

        <div #cardsScroller class="hud-scroller">
          <div class="hud-cards">
            @for (opt of currentOptions(); track opt.value) {
              <button
                genericButton
                variant="quiet"
                type="button"
                class="hud-item-card"
                [class.is-selected]="isOptionSelected(opt.value)"
                [attr.aria-pressed]="isOptionSelected(opt.value)"
                (click)="selectOption(opt.value)"
              >
                <span class="hud-item-icon" aria-hidden="true">{{ getIcon(opt.value) }}</span>
                <span class="hud-item-label">{{ opt.key | t }}</span>
              </button>
            }
          </div>
        </div>

        <button
          genericButton
          variant="quiet"
          type="button"
          class="hud-carousel-arrow"
          [title]="'courses.harbor.hud.nextOptions' | t"
          [attr.aria-label]="'courses.harbor.hud.nextOptions' | t"
          (click)="scrollCarousel(220)"
        >
          <span aria-hidden="true">›</span>
        </button>
      </div>

      @if (announcementKey(); as announced) {
        <p class="hud-live" aria-live="polite">{{ announced | t }}</p>
      }
    </section>
  `,
  styles: `
    :host {
      /* ui-kit#11 / ui-review: specialized in-game HUD palette floating above the 3D WebGL scene */
      --hud-glass: rgba(10, 15, 29, 0.65);
      --hud-glass-alt: rgba(15, 23, 42, 0.55);
      --hud-glass-card: rgba(15, 23, 42, 0.5);
      --hud-glass-hover: rgba(30, 41, 59, 0.75);
      --hud-glass-hover-alt: rgba(51, 65, 85, 0.7);
      --hud-chip-bg: rgba(30, 41, 59, 0.5);
      --hud-border: rgba(255, 255, 255, 0.12);
      --hud-border-subtle: rgba(255, 255, 255, 0.08);
      --hud-border-swatch: rgba(255, 255, 255, 0.35);
      --hud-border-hover: rgba(56, 189, 248, 0.45);
      --hud-accent: #fbbf24;
      --hud-accent-light: #fde68a;
      --hud-accent-glow: rgba(251, 191, 36, 0.35);
      --hud-accent-bg: rgba(245, 158, 11, 0.22);
      --hud-accent-icon-bg: rgba(251, 191, 36, 0.25);
      --hud-accent-border: rgba(251, 191, 36, 0.4);
      --hud-text-secondary: #cbd5e1;
      --hud-text-muted: #94a3b8;
      --hud-text-bright: #f8fafc;
      --hud-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
      --hud-shadow-sm: 0 6px 18px rgba(0, 0, 0, 0.25);
      --hud-shadow-lg: 0 16px 40px rgba(0, 0, 0, 0.45);
      --hud-shadow-swatch: 0 2px 6px rgba(0, 0, 0, 0.3);
      --hud-shadow-card-hover: 0 6px 14px rgba(0, 0, 0, 0.3);
      --hud-drop-shadow: rgba(0, 0, 0, 0.5);
      --hud-active-tab-gradient: linear-gradient(
        135deg,
        rgba(30, 41, 59, 0.85) 0%,
        rgba(15, 23, 42, 0.85) 100%
      );
      --hud-selected-card-gradient: linear-gradient(
        180deg,
        rgba(245, 158, 11, 0.22) 0%,
        rgba(15, 23, 42, 0.7) 100%
      );
      --hud-scrollbar-track: rgba(255, 255, 255, 0.04);
      --hud-scrollbar-thumb: rgba(251, 191, 36, 0.3);

      position: absolute;
      inset: 0;
      z-index: 30;
      pointer-events: none;
      font-family: var(--font-body, var(--tpi-font-family));
      color: var(--tpi-text);
    }
    .hud-top-bar,
    .hud-rail,
    .hud-tray {
      pointer-events: auto;
    }
    .hud-top-bar {
      position: absolute;
      top: 1rem;
      left: 1.25rem;
      right: 1.25rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      z-index: 10;
    }
    .hud-title {
      display: inline-flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.5rem 1rem;
      background: var(--hud-glass-alt);
      border: 1px solid var(--hud-accent-glow);
      border-radius: 14px;
      backdrop-filter: blur(14px);
      box-shadow: var(--hud-shadow);
    }
    .hud-title-icon {
      font-size: var(--fs-h3);
      line-height: 1;
      filter: drop-shadow(0 0 6px var(--hud-accent));
    }
    .hud-title-text {
      display: flex;
      flex-direction: column;
    }
    .hud-title-category {
      font-family: var(--font-arcade, var(--tpi-font-family));
      font-size: var(--fs-small);
      font-weight: 800;
      letter-spacing: 0.08em;
      color: var(--hud-accent-light);
      text-transform: uppercase;
    }
    .hud-subtitle {
      font-size: var(--fs-micro);
      color: var(--hud-text-muted);
    }
    .hud-top-actions {
      display: flex;
      align-items: center;
      gap: 0.65rem;
    }
    .hud-rail {
      position: absolute;
      top: 5.5rem;
      left: 1.25rem;
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
      background: transparent;
      border: none;
      padding: 0;
      z-index: 10;
    }
    button.hud-rail-tab {
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: flex-start;
      height: auto;
      min-height: 2.85rem;
      gap: 0.75rem;
      padding: 0.45rem 1.1rem 0.45rem 0.65rem;
      background: var(--hud-glass-alt);
      border: 1px solid var(--hud-border);
      border-radius: 999px;
      color: var(--hud-text-secondary);
      font-family: var(--font-arcade, var(--tpi-font-family));
      font-size: var(--fs-small);
      font-weight: 700;
      letter-spacing: 0.02em;
      backdrop-filter: blur(14px);
      box-shadow: var(--hud-shadow-sm);
      cursor: pointer;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }
    button.hud-rail-tab .hud-tab-icon {
      width: 2rem;
      height: 2rem;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      background: var(--hud-border-subtle);
      font-size: var(--fs-body);
      line-height: 1;
      transition: transform 0.2s;
    }
    button.hud-rail-tab:hover {
      background: var(--hud-glass-hover);
      color: var(--hud-accent-light);
      border-color: var(--hud-accent-border);
      transform: translateX(4px);
    }
    button.hud-rail-tab:hover .hud-tab-icon {
      transform: scale(1.15);
    }
    button.hud-rail-tab.is-active {
      background: var(--hud-active-tab-gradient);
      color: var(--hud-accent);
      border: 2px solid var(--hud-accent);
      box-shadow: 0 0 16px var(--hud-accent-glow);
      transform: translateX(8px);
    }
    button.hud-rail-tab.is-active .hud-tab-icon {
      background: var(--hud-accent-icon-bg);
      box-shadow: 0 0 10px var(--hud-accent-glow);
    }
    .hud-tray {
      position: absolute;
      bottom: 1rem;
      left: 50%;
      transform: translateX(-50%);
      width: calc(100% - 3rem);
      max-width: 840px;
      margin: 0;
      box-sizing: border-box;
      background: var(--hud-glass);
      border: 1px solid var(--hud-border);
      border-radius: 18px;
      padding: 0.75rem 1rem 0.85rem;
      backdrop-filter: blur(18px);
      box-shadow: var(--hud-shadow-lg);
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
      z-index: 10;
    }
    .hud-tray-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      flex-wrap: wrap;
      border-bottom: 1px solid var(--hud-border-subtle);
      padding-bottom: 0.5rem;
    }
    .hud-subtabs {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
    button.hud-chip {
      height: auto;
      min-height: 2rem;
      padding: 0.35rem 0.85rem;
      border-radius: 999px;
      border: 1px solid var(--hud-border-subtle);
      background: var(--hud-chip-bg);
      color: var(--hud-text-muted);
      font-size: var(--fs-micro);
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s;
    }
    button.hud-chip:hover {
      background: var(--hud-glass-hover-alt);
      color: var(--hud-text-bright);
    }
    button.hud-chip.is-active {
      background: var(--hud-accent-bg);
      border-color: var(--hud-accent);
      color: var(--hud-accent-light);
      box-shadow: 0 0 10px var(--hud-accent-icon-bg);
    }
    .hud-swatches {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }
    button.hud-swatch {
      width: 1.5rem;
      height: 1.5rem;
      min-width: 1.5rem;
      border-radius: 50%;
      border: 2px solid var(--hud-border-swatch);
      box-shadow: var(--hud-shadow-swatch);
      cursor: pointer;
      transition: all 0.15s;
      padding: 0;
    }
    button.hud-swatch:hover {
      transform: scale(1.18);
      border-color: var(--hud-text-bright);
    }
    button.hud-swatch.is-active {
      transform: scale(1.22);
      border-color: var(--hud-accent);
      box-shadow: 0 0 10px var(--hud-accent);
    }
    .hud-carousel {
      display: flex;
      align-items: stretch;
      gap: 0.5rem;
      position: relative;
      width: 100%;
    }
    button.hud-carousel-arrow {
      flex: 0 0 2.25rem;
      height: auto;
      min-height: 4.85rem;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--hud-glass-alt);
      border: 1px solid var(--hud-border);
      border-radius: 12px;
      color: var(--hud-accent-light);
      font-size: var(--fs-h2);
      font-weight: 300;
      line-height: 1;
      cursor: pointer;
      transition: all 0.15s ease;
      backdrop-filter: blur(8px);
      user-select: none;
      z-index: 2;
    }
    button.hud-carousel-arrow:hover {
      background: var(--hud-accent-bg);
      border-color: var(--hud-accent);
      color: var(--hud-text-bright);
      transform: scale(1.05);
    }
    button.hud-carousel-arrow:active {
      transform: scale(0.95);
    }
    .hud-scroller {
      flex: 1;
      min-width: 0;
      overflow-x: auto;
      overflow-y: hidden;
      padding: 0.25rem 0.35rem 0.5rem;
      scroll-snap-type: x mandatory;
      scroll-behavior: smooth;
      overscroll-behavior-x: contain;
    }
    .hud-scroller::-webkit-scrollbar {
      height: 4px;
    }
    .hud-scroller::-webkit-scrollbar-track {
      background: var(--hud-scrollbar-track);
      border-radius: 999px;
    }
    .hud-scroller::-webkit-scrollbar-thumb {
      background: var(--hud-scrollbar-thumb);
      border-radius: 999px;
    }
    .hud-cards {
      display: flex;
      align-items: stretch;
      gap: 0.65rem;
      width: max-content;
      padding: 0 0.25rem;
    }
    button.hud-item-card {
      flex: 0 0 7.5rem;
      height: auto;
      min-height: 4.85rem;
      white-space: normal;
      scroll-snap-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      gap: 0.35rem;
      padding: 0.55rem 0.5rem;
      box-sizing: border-box;
      overflow: hidden;
      background: var(--hud-glass-card);
      border: 1px solid var(--hud-border-subtle);
      border-radius: 12px;
      color: var(--hud-text-secondary);
      cursor: pointer;
      transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
    }
    button.hud-item-card:hover {
      background: var(--hud-glass-hover);
      border-color: var(--hud-border-hover);
      transform: translateY(-2px);
      box-shadow: var(--hud-shadow-card-hover);
    }
    button.hud-item-card.is-selected {
      background: var(--hud-selected-card-gradient);
      border: 2px solid var(--hud-accent);
      box-shadow: 0 0 14px var(--hud-accent-glow);
      color: var(--hud-accent-light);
      transform: translateY(-2px);
    }
    .hud-item-icon {
      font-size: var(--fs-h2);
      line-height: 1.1;
      flex-shrink: 0;
      filter: drop-shadow(0 2px 4px var(--hud-drop-shadow));
    }
    .hud-item-label {
      font-size: var(--fs-micro);
      font-weight: 700;
      line-height: 1.2;
      word-break: break-word;
      overflow-wrap: anywhere;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .hud-live {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    button.hud-rail-tab:focus-visible,
    button.hud-chip:focus-visible,
    button.hud-swatch:focus-visible,
    button.hud-carousel-arrow:focus-visible,
    button.hud-item-card:focus-visible {
      outline: 2px solid var(--tpi-warning);
      outline-offset: 2px;
    }
    @media (max-width: 768px) {
      .hud-rail {
        top: 4.5rem;
        left: 0.5rem;
        gap: 0.4rem;
      }
      button.hud-rail-tab {
        padding: 0.45rem 0.7rem;
      }
      button.hud-rail-tab .hud-tab-label {
        display: none;
      }
      .hud-tray {
        width: calc(100% - 1rem);
        bottom: 0.5rem;
        padding: 0.5rem;
      }
      button.hud-item-card {
        flex: 0 0 6.25rem;
        padding: 0.5rem 0.35rem;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .hud-scroller {
        scroll-behavior: auto;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HarborAvatarHudComponent {
  readonly config = input.required<AvatarModularConfig>();

  readonly configChange = output<AvatarModularConfig>();
  readonly closed = output<void>();
  readonly categoryFocus = output<HudCategory>();

  private readonly scroller = viewChild<ElementRef<HTMLDivElement>>('cardsScroller');

  protected readonly categories = CATEGORIES;
  protected readonly currentCat = signal<EditorCategory>('head');
  protected readonly currentSubtab = signal<keyof AvatarModularConfig>('headStyle');
  protected readonly announcementKey = signal<string | null>(null);

  protected readonly currentSubtabs = computed(() => HUD_SUBTABS[this.currentCat()] ?? []);

  protected readonly currentOptions = computed<AvatarOption[]>(() => {
    switch (this.currentSubtab()) {
      case 'headStyle':
        return HEAD_OPTIONS;
      case 'hairStyle':
        return HAIR_OPTIONS;
      case 'beardStyle':
        return BEARD_OPTIONS;
      case 'headItem':
        return HEAD_ITEM_OPTIONS;
      case 'characterClass':
        return ARCHETYPE_OPTIONS;
      case 'topStyle':
        return TORSO_OPTIONS;
      case 'pantsStyle':
        return PANTS_OPTIONS;
      case 'shoesStyle':
        return SHOES_OPTIONS;
      case 'backItem':
        return BACK_OPTIONS;
      case 'rightHandItem':
        return HAND_RIGHT_OPTIONS;
      case 'leftHandItem':
        return HAND_LEFT_OPTIONS;
      case 'pet':
        return PET_OPTIONS;
      default:
        return [];
    }
  });

  /* ui-review: domain 3D avatar customization color swatches (in-game character data, not UI theme tokens) */
  protected readonly activeColorPalette = computed<PaletteDef | null>(() => {
    const sub = this.currentSubtab();
    const cfg = this.config();

    if (sub === 'hairStyle') {
      return {
        prop: 'hairColor',
        current: cfg.hairColor || '#ffffff',
        swatches: toSwatches(HAIR_COLORS),
      };
    }
    if (sub === 'beardStyle') {
      return {
        prop: 'beardColor',
        current: cfg.beardColor || '#ffffff',
        swatches: toSwatches(HAIR_COLORS),
      };
    }
    if (sub === 'shoesStyle') {
      return {
        prop: 'shoesColor',
        current: cfg.shoesColor || '#ffffff',
        swatches: toSwatches(SHOES_COLORS),
      };
    }
    if (sub === 'backItem' && cfg.backItem === 'backpack') {
      return {
        prop: 'backpackColor',
        current: cfg.backpackColor || '#2563eb',
        swatches: toSwatches(BACKPACK_COLORS),
      };
    }
    if (sub === 'backItem' && cfg.backItem === 'guitar') {
      return {
        prop: 'guitarColor',
        current: cfg.guitarColor || 'A',
        swatches: [
          { hex: '#ec4899', key: 'courses.harbor.hud.guitar.variantA', val: 'A' },
          { hex: '#2563eb', key: 'courses.harbor.hud.guitar.variantB', val: 'B' },
        ],
      };
    }
    return null;
  });

  protected categoryKey(cat: EditorCategory): string {
    return CATEGORIES.find(entry => entry.id === cat)?.labelKey ?? CATEGORIES[0].labelKey;
  }

  protected selectCategory(cat: EditorCategory): void {
    this.currentCat.set(cat);
    const firstSub = HUD_SUBTABS[cat][0]?.key ?? 'headStyle';
    this.currentSubtab.set(firstSub);
    this.categoryFocus.emit(cat);
  }

  protected selectSubtab(sub: keyof AvatarModularConfig): void {
    this.currentSubtab.set(sub);
  }

  protected isOptionSelected(val: string): boolean {
    return (this.config()[this.currentSubtab()] as unknown) === val;
  }

  protected selectOption(val: string): void {
    const sub = this.currentSubtab();
    let next: AvatarModularConfig;

    if (sub === 'characterClass') {
      next = applyArchetype(this.config(), val);
    } else if (sub === 'headStyle') {
      next = applyHead(this.config(), val);
    } else {
      next = { ...this.config(), [sub]: val };
    }

    const announced = this.currentOptions().find(opt => opt.value === val)?.key ?? null;
    this.announcementKey.set(announced);
    this.configChange.emit(next);
  }

  protected setColor(prop: keyof AvatarModularConfig, val: string): void {
    const next: AvatarModularConfig = { ...this.config(), [prop]: val };
    const announced =
      this.activeColorPalette()?.swatches.find(swatch => swatch.val === val)?.key ?? null;
    this.announcementKey.set(announced);
    this.configChange.emit(next);
  }

  protected getIcon(val: string): string {
    return HUD_ICONS[val] ?? '✨';
  }

  protected scrollCarousel(dx: number): void {
    const el = this.scroller()?.nativeElement;
    if (!el) return;
    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: dx, behavior: reduceMotion ? 'auto' : 'smooth' });
  }
}
