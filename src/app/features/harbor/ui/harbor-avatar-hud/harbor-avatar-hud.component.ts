import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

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
import { HudCategoryRailComponent } from '../hud-category-rail/hud-category-rail.component';
import { HudOptionCarouselComponent } from '../hud-option-carousel/hud-option-carousel.component';
import { HudTrayHeadComponent } from '../hud-tray-head/hud-tray-head.component';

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
  imports: [
    GenericButton,
    HudCategoryRailComponent,
    HudOptionCarouselComponent,
    HudTrayHeadComponent,
    TPipe,
  ],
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
          (click)="ready.emit()"
        >
          <span aria-hidden="true">✓</span>
          <span>{{ 'courses.harbor.hud.ready' | t }}</span>
        </generic-button>
        <generic-button
          variant="ghost"
          size="sm"
          [ariaLabel]="'courses.harbor.hud.closeAria' | t"
          [attr.title]="'courses.harbor.hud.closeAria' | t"
          (click)="closed.emit()"
        >
          {{ 'common.actions.close' | t }}
        </generic-button>
      </div>
    </header>

    <app-hud-category-rail
      [categories]="categories"
      [current]="currentCat()"
      [ariaLabel]="'courses.harbor.hud.sectionsAria' | t"
      (selected)="selectCategory($event)"
    />

    <section class="hud-tray">
      <app-hud-tray-head
        [subtabs]="currentSubtabs()"
        [current]="currentSubtab()"
        [groupLabel]="categoryKey(currentCat()) | t"
        [palette]="activeColorPalette()"
        (subtabSelected)="selectSubtab($event)"
        (colorPicked)="setColor($event.prop, $event.val)"
      />
      <app-hud-option-carousel
        [options]="currentOptions()"
        [selectedValue]="selectedOption()"
        [iconOf]="iconOfOption"
        [announcement]="announcementKey()"
        (optionSelected)="selectOption($event)"
      />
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
    @media (max-width: 768px) {
      .hud-tray {
        width: calc(100% - 1rem);
        bottom: 0.5rem;
        padding: 0.5rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HarborAvatarHudComponent {
  readonly config = input.required<AvatarModularConfig>();

  readonly configChange = output<AvatarModularConfig>();
  readonly ready = output<void>();
  readonly closed = output<void>();
  readonly categoryFocus = output<HudCategory>();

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

  protected selectCategory(catId: string): void {
    const cat = CATEGORIES.find(entry => entry.id === catId) ?? CATEGORIES[0];
    this.currentCat.set(cat.id);
    const firstSub = HUD_SUBTABS[cat.id][0]?.key ?? 'headStyle';
    this.currentSubtab.set(firstSub);
    this.categoryFocus.emit(cat.id);
  }

  protected selectSubtab(sub: string): void {
    this.currentSubtab.set(sub as keyof AvatarModularConfig);
  }

  protected readonly selectedOption = computed(() =>
    String(this.config()[this.currentSubtab()] ?? ''),
  );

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

  protected setColor(prop: string, val: string): void {
    const next: AvatarModularConfig = {
      ...this.config(),
      [prop as keyof AvatarModularConfig]: val,
    };
    const announced =
      this.activeColorPalette()?.swatches.find(swatch => swatch.val === val)?.key ?? null;
    this.announcementKey.set(announced);
    this.configChange.emit(next);
  }

  protected readonly iconOfOption = (val: string): string => HUD_ICONS[val] ?? '✨';
}
