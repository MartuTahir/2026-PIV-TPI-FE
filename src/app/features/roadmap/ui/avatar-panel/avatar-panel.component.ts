import {
  Component,
  computed,
  HostListener,
  inject,
  OnDestroy,
  output,
  signal,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

import { GenericButton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { AvatarModularConfig, sanitizeConfigModular } from '../../engine/avatar-config';
import { AvatarModularService } from '../../engine/avatar-modular.service';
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
  colors.map(c => ({ value: c.hex, label: c.name }));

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
        ],
      },
    ],
  },
];

/**
 * My character panel: modifies the 3D character with the same groups and values as
 * the city editor. Instant save (same `modular_character_config` key
 * that the city writes) and live 3D preview (iframe of `avatar-preview.html` that
 * reloads with debounce — that preview reads the config only on load).
 *
 * Layout: the 3D stage stays fixed on one side and the controls are grouped by body zone in
 * tabs (head, body, gear); each piece has the colour it paints on its own row. Every panel
 * stays in the DOM (hidden when inactive), so each control keeps its state.
 */
@Component({
  selector: 'app-avatar-panel',
  standalone: true,
  imports: [GenericButton, TPipe],
  template: `
    <div class="panel-grid">
      <aside class="stage" [attr.aria-label]="'avatarPanel.previewAria' | t">
        <iframe
          [title]="'avatarPanel.previewTitle' | t"
          [src]="previewUrl()"
          class="stage-frame"
        ></iframe>
        <p class="stage-note">
          {{ 'avatarPanel.saveNote' | t }}
        </p>
      </aside>

      <section class="controls" [attr.aria-label]="'avatarPanel.controls' | t">
        <div class="tabs" role="tablist" [attr.aria-label]="'avatarPanel.zone' | t">
          @for (group of groups; track group.id) {
            <button
              type="button"
              role="tab"
              class="tab"
              [id]="'avatar-tab-' + group.id"
              [attr.aria-selected]="tab() === group.id"
              [attr.aria-controls]="'avatar-panel-' + group.id"
              [tabindex]="tab() === group.id ? 0 : -1"
              (click)="tab.set(group.id)"
            >
              {{ group.label | t }}
            </button>
          }
        </div>

        @for (group of groups; track group.id) {
          <div
            role="tabpanel"
            class="group"
            [id]="'avatar-panel-' + group.id"
            [attr.aria-labelledby]="'avatar-tab-' + group.id"
            [hidden]="tab() !== group.id"
          >
            <div class="group-rows">
              @for (row of group.rows; track row.field) {
                <div class="row field">
                  <span class="row-label" [id]="'avatar-' + row.field">{{ row.label | t }}</span>
                  <div class="stepper">
                    <button
                      type="button"
                      class="step"
                      [attr.aria-label]="'avatarPanel.previous' | t: { label: row.label | t }"
                      (click)="step(row, -1)"
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
                    </button>
                    <select
                      class="field-input"
                      [attr.aria-labelledby]="'avatar-' + row.field"
                      [value]="current(row.field)"
                      (change)="change(row, val($event))"
                    >
                      @for (o of row.options; track o.value) {
                        <option [value]="o.value" [selected]="o.value === current(row.field)">
                          {{ optionLabel(o) }}
                        </option>
                      }
                    </select>
                    <button
                      type="button"
                      class="step"
                      [attr.aria-label]="'avatarPanel.next' | t: { label: row.label | t }"
                      (click)="step(row, 1)"
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
                    </button>
                  </div>

                  @for (extra of row.extras ?? []; track extra.field) {
                    @if (!extra.when || extra.when(config())) {
                      <label class="extra">
                        <span class="sr-only">{{ extra.label | t }}</span>
                        @if (isHex(current(extra.field))) {
                          <span class="dot" [style.background]="current(extra.field)"></span>
                        }
                        <select
                          class="field-input"
                          [title]="extra.label | t"
                          [value]="current(extra.field)"
                          (change)="setField(extra.field, val($event))"
                        >
                          @for (o of extraOptions(extra); track o.value) {
                            <option [value]="o.value" [selected]="o.value === current(extra.field)">
                              {{ optionLabel(o) }}
                            </option>
                          }
                        </select>
                      </label>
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
      gap: 1.5rem;
      align-items: stretch;
      max-width: 64rem;
      margin: 3rem auto 0;
    }

    .stage {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding: 0.75rem;
      border-radius: var(--radius-card, 12px);
      background: var(--bg-surface-alt);
    }

    .stage-frame {
      flex: 1;
      width: 100%;
      min-height: 24rem;
      border: 0;
      border-radius: var(--radius-control, 8px);
      background: var(--tpi-surface);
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
      gap: 0.75rem;
    }

    .group[hidden] {
      display: none;
    }

    .tabs {
      display: flex;
      justify-content: center;
      gap: 0.25rem;
      border-bottom: 1px solid var(--border-subtle);
    }

    .tab {
      padding: 0.625rem 1rem;
      border: 0;
      border-bottom: 2px solid transparent;
      background: none;
      font: inherit;
      color: var(--text-muted);
      cursor: pointer;
    }

    .tab:hover {
      color: var(--text-primary);
    }

    .tab[aria-selected='true'] {
      color: var(--text-primary);
      font-weight: 700;
      border-bottom-color: var(--accent-primary);
    }

    .group-rows {
      display: grid;
    }

    .row {
      display: grid;
      grid-template-columns: 8rem minmax(0, 1fr) 11rem;
      gap: 0.5rem 1rem;
      align-items: center;
      padding: 0.875rem 0;
      border-bottom: 1px solid var(--border-subtle);
    }

    .row-label {
      font-size: var(--fs-small);
      color: var(--text-secondary);
    }

    .stepper {
      display: flex;
      align-items: center;
      gap: 0.375rem;
    }

    .step {
      display: grid;
      flex: none;
      place-items: center;
      width: 2.5rem;
      height: 2.5rem;
      padding: 0;
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-control, 6px);
      background: transparent;
      color: var(--text-primary);
      cursor: pointer;
    }

    .step:hover {
      border-color: var(--accent-primary);
    }

    .step svg {
      width: 1rem;
      height: 1rem;
      fill: none;
      stroke: currentcolor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    .field-input {
      flex: 1;
      width: 100%;
      min-width: 0;
      height: 2.5rem;
      padding: 0 0.625rem;
      border-radius: var(--radius-control, 6px);
      font-size: 0.875rem;
    }

    .extra {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 0.75rem;
      margin-top: 0.5rem;
    }

    .dot {
      flex: none;
      width: 1.25rem;
      height: 1.25rem;
      border: 1px solid var(--border-subtle);
      border-radius: 50%;
    }

    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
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
export class AvatarPanelComponent implements OnDestroy {
  readonly closed = output<void>();

  private readonly i18n = inject(I18nPort);
  private readonly avatarModular = inject(AvatarModularService);
  private readonly sanitizer = inject(DomSanitizer);
  private timer = 0;

  protected readonly groups = GROUPS;
  protected readonly tab = signal(GROUPS[0].id);

  protected readonly config = signal<AvatarModularConfig>(
    this.avatarModular.read() ?? sanitizeConfigModular({}),
  );
  private readonly previewKey = signal(0);
  protected readonly previewUrl = computed(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(
      `/assets/roadmap/world-3d/avatar-preview.html?v=${this.previewKey()}`,
    ),
  );

  /** Label of an option, read in the active language. */
  protected optionLabel(option: AvatarOption): string {
    this.i18n.lang();
    return avatarOptionLabel(this.i18n, option);
  }

  protected val(e: Event): string {
    return (e.target as HTMLSelectElement | HTMLInputElement | null)?.value ?? '';
  }

  protected current(field: ConfigField): string {
    return String(this.config()[field]);
  }

  /** Options of an extra select, plus the current value when it is not in the palette. */
  protected isHex(value: string): boolean {
    return value.startsWith('#');
  }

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
    this.config.set(this.avatarModular.save(next));
    // The preview reads the config only on load: reload with debounce.
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.previewKey.update(n => n + 1), 500);
  }

  ngOnDestroy(): void {
    window.clearTimeout(this.timer);
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.closed.emit();
  }
}
