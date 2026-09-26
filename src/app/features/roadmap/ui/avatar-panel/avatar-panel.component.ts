import {
  Component,
  computed,
  HostListener,
  inject,
  input,
  OnDestroy,
  output,
  signal,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { NgTemplateOutlet } from '@angular/common';
import { AvatarModularConfig, sanitizeConfigModular } from '../../engine/avatar-config';
import { AvatarModularService } from '../../engine/avatar-modular.service';
import {
  STAR_COLORS,
  BACKPACK_COLORS,
  HAIR_COLORS,
  SHOES_COLORS,
  ARCHETYPE_OPTIONS,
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
} from '../../data-access/avatar/avatar-options';

import { GenericModal } from '@2026-p4-fe/ui';

/**
 * My character panel: modifies the 3D character with the same groups and values as
 * the city editor. Instant save (same `modular_character_config` key
 * that the city writes) and live 3D preview (iframe of `avatar-preview.html` that
 * reloads with debounce — that preview reads the config only on load).
 */
@Component({
  imports: [GenericModal, NgTemplateOutlet],
  selector: 'app-avatar-panel',
  standalone: true,
  template: `
    @if (inline()) {
      <div class="panel-wrap">
        <ng-container *ngTemplateOutlet="grid" />
      </div>
    } @else {
      <generic-modal
        [open]="true"
        size="xl"
        tone="cyan"
        title="🧍 Mi personaje 3D"
        (closed)="closed.emit()"
      >
        <ng-container *ngTemplateOutlet="grid" />
      </generic-modal>
    }

    <ng-template #grid>
      <div class="panel-grid">
        <div class="panel-controls">
          <div class="panel-fields">
            <label class="field">
              <span class="field-label ui-font">⚡ ARQUETIPO</span>
              <select
                class="field-input"
                [value]="config().characterClass"
                (change)="archetype(val($event))"
              >
                @for (o of archetypes; track o.value) {
                  <option [value]="o.value" [selected]="o.value === config().characterClass">
                    {{ o.label }}
                  </option>
                }
              </select>
            </label>
            <label class="field">
              <span class="field-label ui-font">👤 CABEZA</span>
              <select class="field-input" [value]="config().headStyle" (change)="head(val($event))">
                @for (o of heads; track o.value) {
                  <option [value]="o.value" [selected]="o.value === config().headStyle">
                    {{ o.label }}
                  </option>
                }
              </select>
            </label>
            <label class="field">
              <span class="field-label ui-font">💇 CABELLO</span>
              <select
                class="field-input"
                [value]="config().hairStyle"
                (change)="set('hairStyle', val($event))"
              >
                @for (o of hairstyles; track o.value) {
                  <option [value]="o.value" [selected]="o.value === config().hairStyle">
                    {{ o.label }}
                  </option>
                }
              </select>
            </label>
            <div>
              <span class="field-label field-label-block ui-font">COLOR PELO</span>
              <div class="swatch-row">
                @for (c of hairColors; track c.hex) {
                  <button
                    type="button"
                    [title]="c.name"
                    [attr.aria-label]="c.name"
                    (click)="set('hairColor', c.hex)"
                    class="swatch"
                    [style.background]="c.hex"
                    [class.swatch-on]="config().hairColor === c.hex"
                  ></button>
                }
                <input
                  type="color"
                  [value]="config().hairColor"
                  (input)="set('hairColor', val($event))"
                  title="Elegir otro color"
                  class="swatch-picker"
                />
              </div>
            </div>
            <label class="field">
              <span class="field-label ui-font">🎭 COSMÉTICO CARA</span>
              <select
                class="field-input"
                [value]="config().beardStyle"
                (change)="set('beardStyle', val($event))"
              >
                @for (o of beards; track o.value) {
                  <option [value]="o.value" [selected]="o.value === config().beardStyle">
                    {{ o.label }}
                  </option>
                }
              </select>
            </label>
            <div>
              <span class="field-label field-label-block ui-font">COLOR CARA</span>
              <div class="swatch-row">
                @for (c of hairColors; track c.hex) {
                  <button
                    type="button"
                    [title]="c.name"
                    [attr.aria-label]="c.name"
                    (click)="set('beardColor', c.hex)"
                    class="swatch"
                    [style.background]="c.hex"
                    [class.swatch-on]="config().beardColor === c.hex"
                  ></button>
                }
                <input
                  type="color"
                  [value]="config().beardColor"
                  (input)="set('beardColor', val($event))"
                  title="Elegir otro color"
                  class="swatch-picker"
                />
              </div>
            </div>
            <label class="field">
              <span class="field-label ui-font">👕 PARTE SUPERIOR</span>
              <select
                class="field-input"
                [value]="config().topStyle"
                (change)="set('topStyle', val($event))"
              >
                @for (o of torsos; track o.value) {
                  <option [value]="o.value" [selected]="o.value === config().topStyle">
                    {{ o.label }}
                  </option>
                }
              </select>
            </label>
            <label class="field">
              <span class="field-label ui-font">👖 PANTALÓN</span>
              <select
                class="field-input"
                [value]="config().pantsStyle"
                (change)="set('pantsStyle', val($event))"
              >
                @for (o of pants; track o.value) {
                  <option [value]="o.value" [selected]="o.value === config().pantsStyle">
                    {{ o.label }}
                  </option>
                }
              </select>
            </label>
            <label class="field">
              <span class="field-label ui-font">👟 ZAPATOS</span>
              <select
                class="field-input"
                [value]="config().shoesStyle"
                (change)="set('shoesStyle', val($event))"
              >
                @for (o of shoes; track o.value) {
                  <option [value]="o.value" [selected]="o.value === config().shoesStyle">
                    {{ o.label }}
                  </option>
                }
              </select>
            </label>
            <div>
              <span class="field-label field-label-block ui-font">COLOR CALZADO</span>
              <div class="swatch-row">
                @for (c of shoesColors; track c.hex) {
                  <button
                    type="button"
                    [title]="c.name"
                    [attr.aria-label]="c.name"
                    (click)="set('shoesColor', c.hex)"
                    class="swatch"
                    [style.background]="c.hex"
                    [class.swatch-on]="config().shoesColor === c.hex"
                  ></button>
                }
                <input
                  type="color"
                  [value]="config().shoesColor"
                  (input)="set('shoesColor', val($event))"
                  title="Elegir otro color"
                  class="swatch-picker"
                />
              </div>
            </div>
            <label class="field">
              <span class="field-label ui-font">🎒 ESPALDA</span>
              <select
                class="field-input"
                [value]="config().backItem"
                (change)="set('backItem', val($event))"
              >
                @for (o of backs; track o.value) {
                  <option [value]="o.value" [selected]="o.value === config().backItem">
                    {{ o.label }}
                  </option>
                }
              </select>
            </label>
            @if (config().backItem === 'backpack') {
              <div>
                <span class="field-label field-label-block ui-font">COLOR MOCHILA</span>
                <div class="swatch-row">
                  @for (c of backpackColors; track c.hex) {
                    <button
                      type="button"
                      [title]="c.name"
                      [attr.aria-label]="c.name"
                      (click)="set('backpackColor', c.hex)"
                      class="swatch"
                      [style.background]="c.hex"
                      [class.swatch-on]="config().backpackColor === c.hex"
                    ></button>
                  }
                  <input
                    type="color"
                    [value]="config().backpackColor"
                    (input)="set('backpackColor', val($event))"
                    title="Elegir otro color"
                    class="swatch-picker"
                  />
                </div>
              </div>
            }
            @if (config().backItem === 'guitar') {
              <div>
                <span class="field-label field-label-block ui-font">COLOR GUITARRA</span>
                <div class="swatch-row">
                  <button
                    type="button"
                    title="Rosa"
                    aria-label="Guitarra rosa"
                    (click)="set('guitarColor', 'A')"
                    class="swatch"
                    style="background:#ec4899"
                    [class.swatch-on]="config().guitarColor === 'A'"
                  ></button>
                  <button
                    type="button"
                    title="Azul"
                    aria-label="Guitarra azul"
                    (click)="set('guitarColor', 'B')"
                    class="swatch"
                    style="background:#2563eb"
                    [class.swatch-on]="config().guitarColor === 'B'"
                  ></button>
                </div>
              </div>
            }
            <label class="field">
              <span class="field-label ui-font">🧢 CABEZA ITEM</span>
              <select
                class="field-input"
                [value]="config().headItem"
                (change)="set('headItem', val($event))"
              >
                @for (o of headItems; track o.value) {
                  <option [value]="o.value" [selected]="o.value === config().headItem">
                    {{ o.label }}
                  </option>
                }
              </select>
            </label>
            @if (config().headItem === 'star_orbit') {
              <label class="field">
                <span class="field-label ui-font">COLOR ESTRELLAS</span>
                <select
                  class="field-input"
                  [value]="config().starOrbitColor"
                  (change)="set('starOrbitColor', val($event))"
                >
                  @for (o of starColors; track o.value) {
                    <option [value]="o.value" [selected]="o.value === config().starOrbitColor">
                      {{ o.label }}
                    </option>
                  }
                </select>
              </label>
            }
            <label class="field">
              <span class="field-label ui-font">🛸 MASCOTA</span>
              <select class="field-input" [value]="config().pet" (change)="set('pet', val($event))">
                @for (o of pets; track o.value) {
                  <option [value]="o.value" [selected]="o.value === config().pet">
                    {{ o.label }}
                  </option>
                }
              </select>
            </label>
            @if (config().pet === 'chicken') {
              <label class="field">
                <span class="field-label ui-font">COLOR GALLINA</span>
                <select
                  class="field-input"
                  [value]="config().chickenVariant"
                  (change)="set('chickenVariant', val($event))"
                >
                  <option value="A" [selected]="config().chickenVariant === 'A'">Blanca</option>
                  <option value="B" [selected]="config().chickenVariant === 'B'">Marrón</option>
                </select>
              </label>
            }
            <label class="field">
              <span class="field-label ui-font">🗡️ MANO DERECHA</span>
              <select
                class="field-input"
                [value]="config().rightHandItem"
                (change)="set('rightHandItem', val($event))"
              >
                @for (o of handRight; track o.value) {
                  <option [value]="o.value" [selected]="o.value === config().rightHandItem">
                    {{ o.label }}
                  </option>
                }
              </select>
            </label>
            <label class="field">
              <span class="field-label ui-font">🛡️ MANO IZQUIERDA</span>
              <select
                class="field-input"
                [value]="config().leftHandItem"
                (change)="set('leftHandItem', val($event))"
              >
                @for (o of handLeft; track o.value) {
                  <option [value]="o.value" [selected]="o.value === config().leftHandItem">
                    {{ o.label }}
                  </option>
                }
              </select>
            </label>
          </div>
        </div>

        <aside class="preview">
          <span class="preview-label ui-font">VISTA PREVIA 3D</span>
          <iframe
            title="Vista previa de tu personaje"
            [src]="previewUrl()"
            class="preview-frame"
            style="background:#161328"
          ></iframe>
          <p class="preview-note">
            Se guarda solo al cambiar. Tu personaje aparece así en las islas y desafíos.
          </p>
        </aside>
      </div>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
    }
    .panel-wrap {
      display: flex;
      min-height: 74vh;
      max-height: calc(100vh - 10rem);
    }
    .panel-wrap .preview-frame {
      min-height: 0;
    }
    .panel-grid {
      display: grid;
      min-height: 0;
      flex: 1;
    }
    .panel-controls {
      min-height: 0;
      padding: 1.25rem;
      overflow-y: auto;
    }
    .panel-fields {
      display: grid;
      gap: 1rem;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }
    .field-label {
      font-size: 8px;
    }
    .field-label-block {
      display: block;
      margin-bottom: 0.25rem;
    }
    .field-input {
      width: 100%;
      min-width: 0;
      padding: 0.375rem 0.625rem;
      border-radius: 0.25rem;
      font-size: 0.875rem;
    }
    .swatch-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.375rem;
    }
    .swatch {
      width: 1.75rem;
      height: 1.75rem;
      border: 2px solid var(--border-subtle);
      border-radius: 0.25rem;
      cursor: pointer;
    }
    .swatch-on {
      border-color: var(--accent-primary);
    }
    .swatch-picker {
      width: 1.75rem;
      height: 1.75rem;
      cursor: pointer;
    }
    .preview {
      display: flex;
      flex-direction: column;
      min-height: 0;
      padding: 1rem;
      border-top: 2px solid var(--border-subtle);
      background: var(--bg-surface-alt);
    }
    .preview-label {
      margin-bottom: 0.5rem;
      font-size: 8px;
      opacity: 0.7;
    }
    .preview-frame {
      flex: 1;
      width: 100%;
      min-height: 480px;
      border: 1px solid var(--border-subtle);
      border-radius: 0.75rem;
    }
    .preview-note {
      margin-top: 0.5rem;
      font-size: 0.75rem;
      opacity: 0.6;
    }
    @media (min-width: 640px) {
      .panel-fields {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @media (min-width: 768px) {
      .panel-grid {
        grid-template-columns: minmax(0, 1fr) 340px;
      }
      .preview {
        border-top: 0;
        border-left: 2px solid var(--border-subtle);
      }
    }
  `,
})
export class AvatarPanelComponent implements OnDestroy {
  readonly closed = output<void>();
  /** True → renders the editor embedded in the page instead of inside a modal. */
  readonly inline = input(false);

  private readonly avatarModular = inject(AvatarModularService);
  private readonly sanitizer = inject(DomSanitizer);
  private timer = 0;

  protected readonly archetypes = ARCHETYPE_OPTIONS;
  protected readonly heads = HEAD_OPTIONS;
  protected readonly hairstyles = HAIR_OPTIONS;
  protected readonly beards = BEARD_OPTIONS;
  protected readonly torsos = TORSO_OPTIONS;
  protected readonly pants = PANTS_OPTIONS;
  protected readonly shoes = SHOES_OPTIONS;
  protected readonly backs = BACK_OPTIONS;
  protected readonly headItems = HEAD_ITEM_OPTIONS;
  protected readonly pets = PET_OPTIONS;
  protected readonly handRight = HAND_RIGHT_OPTIONS;
  protected readonly handLeft = HAND_LEFT_OPTIONS;
  protected readonly hairColors = HAIR_COLORS;
  protected readonly shoesColors = SHOES_COLORS;
  protected readonly backpackColors = BACKPACK_COLORS;
  protected readonly starColors: AvatarOption[] = STAR_COLORS;

  protected readonly config = signal<AvatarModularConfig>(
    this.avatarModular.read() ?? sanitizeConfigModular({}),
  );
  private readonly previewKey = signal(0);
  protected readonly previewUrl = computed(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(
      `/assets/roadmap/world-3d/avatar-preview.html?v=${this.previewKey()}`,
    ),
  );

  protected val(e: Event): string {
    return (e.target as HTMLSelectElement | HTMLInputElement | null)?.value ?? '';
  }

  protected set<K extends keyof AvatarModularConfig>(
    field: K,
    value: AvatarModularConfig[K],
  ): void {
    this.saveYPreview({ ...this.config(), [field]: value });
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
