import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  ACCESSORIES,
  GLASSES,
  visibleGlasses,
  AvatarConfig,
  BEARDS,
  MARK_COLORS,
  NATURAL_HAIR_COLORS,
  CLOTHES_COLORS,
  EMBLEMS,
  emblemVisible,
  GENDERS,
  OBJECTS,
  HAIRSTYLES,
  SKINS,
  GARMENTS,
} from '../../data-access/avatar/avatar.models';
import { AvatarService } from '../../data-access/avatar/avatar.service';
import { AvatarSpriteComponent } from '../../ui/avatar-sprite/avatar-sprite.component';

import { GenericButton } from '@2026-p4-fe/ui';

type Tab = 'body' | 'clothes' | 'accessories' | 'gear';

/**
 * Avatar customization. Every change is applied live on the preview and saved
 * automatically (`AvatarService` persists on every `set`): there is no "save" button because there is nothing
 * that can be lost — it is the same decision as the theme toggle.
 *
 * The parts are split into four tabs so the showcase always stays in view
 * while choosing. The active tab is not persisted: when coming back it starts at CUERPO.
 */
@Component({
  selector: 'app-avatar-editor-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarSpriteComponent, RouterLink, NgTemplateOutlet, GenericButton],
  styles: `
    /* The chosen swatch is marked with a double ring, not just with the border color:
       over dark swatches a 2 px border is indistinguishable from the unselected one. */
    .swatch {
      width: 2.25rem;
      height: 2.25rem;
      border: 2px solid var(--border-subtle);
      border-radius: 0.25rem;
      cursor: pointer;
      transition:
        transform 0.12s,
        box-shadow 0.12s;
    }
    .swatch:hover {
      transform: scale(1.12);
    }
    .swatch.sel {
      border-color: var(--text-primary);
      box-shadow:
        0 0 0 2px var(--bg-surface),
        0 0 0 4px var(--accent-primary);
      transform: scale(1.12);
    }
    .swatch:focus-visible {
      outline: 2px solid var(--text-primary);
      outline-offset: 3px;
    }
    /* Emblems are chosen by their glyph: in the UI pixel font "</>" and "{}" are not legible. */
    .glifo {
      font-family: var(--font-console);
      font-size: 18px;
      line-height: 1;
    }
    :host {
      display: block;
      padding: 1.5rem;
    }
    .avatar-bar {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 1rem;
    }
    .avatar-title {
      font-size: 1.5rem;
      color: var(--accent-primary);
    }
    .avatar-layout {
      display: grid;
      gap: 1.5rem;
    }
    .showcase {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1rem;
      padding: 1.5rem;
      border: 2px solid var(--accent-primary-fill);
      border-radius: 0.5rem;
      background: var(--bg-surface-alt);
    }
    .showcase-stage {
      display: grid;
      place-items: center;
      width: 100%;
      height: 24rem;
    }
    .showcase-caption {
      font-size: 8px;
      line-height: 1.6;
      text-align: center;
      color: var(--accent-gold);
    }
    .showcase-actions {
      display: flex;
      gap: 0.5rem;
      width: 100%;
    }
    .grow {
      flex: 1;
    }
    .parts {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }
    .tabs {
      display: flex;
      flex-wrap: wrap;
      border-bottom: 1px solid var(--border-subtle);
    }
    .tab {
      padding: 0.5rem 1rem;
      border: 0;
      border-bottom: 2px solid transparent;
      background: transparent;
      font-size: 8px;
      color: inherit;
      cursor: pointer;
      opacity: 0.7;
    }
    .tab:hover {
      opacity: 1;
    }
    .tab-on {
      border-bottom-color: var(--accent-primary);
      opacity: 1;
    }
    .part-title {
      margin-bottom: 0.5rem;
      font-size: 9px;
      color: var(--accent-secondary);
    }
    .part-group {
      margin-bottom: 0.5rem;
    }
    .swatch-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }
    .swatch-sep {
      width: 1px;
      height: 2rem;
      background: var(--border-subtle);
    }
    .chip-row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .chip {
      padding: 0.25rem 0.625rem;
      border: 1px solid var(--border-subtle);
      border-radius: 0.25rem;
      background: var(--bg-surface);
      font-size: 8px;
      color: inherit;
      cursor: pointer;
    }
    .chip:hover {
      border-color: var(--accent-primary);
    }
    .chip-on {
      border-color: var(--accent-primary);
      background: var(--accent-primary-fill);
    }
    .chip.glifo {
      min-width: 3rem;
      min-height: 2rem;
    }
    .notice {
      margin-top: 0.5rem;
      font-size: 7px;
      line-height: 1.6;
      color: var(--accent-gold);
    }
    .notice-soft {
      opacity: 0.6;
    }
    .note {
      font-size: 8px;
      line-height: 1.6;
      opacity: 0.5;
    }
    @media (min-width: 1024px) {
      .avatar-layout {
        grid-template-columns: 440px 1fr;
      }
      .showcase {
        position: sticky;
        top: 1rem;
        align-self: start;
      }
    }
  `,
  template: `
    <div class="avatar-bar">
      <generic-button variant="gold" size="sm" routerLink="/roadmap/student">
        ◀ AL MAPA
      </generic-button>
      <h2 class="avatar-title title-font">Tu personaje</h2>
    </div>

    <div class="avatar-layout">
      <!-- avatar showcase: stays fixed while browsing the tabs -->
      <div class="showcase">
        <div class="showcase-stage">
          <app-avatar-sprite
            [config]="srv.avatar()"
            [height]="340"
            [shadow]="true"
            etiqueta="Vista previa de tu avatar"
          />
        </div>
        <p class="showcase-caption ui-font">
          ASÍ TE VAS A VER
          <br />
          RECORRIENDO EL MAPA
        </p>
        <div class="showcase-actions">
          <generic-button
            variant="cyan"
            size="sm"
            class="grow"
            type="button"
            (click)="srv.random()"
          >
            ⟳ AL AZAR
          </generic-button>
          <generic-button variant="cyan" size="sm" class="grow" type="button" (click)="srv.reset()">
            RESET
          </generic-button>
        </div>
      </div>

      <div class="parts">
        <div role="tablist" aria-label="Partes del personaje" class="tabs">
          @for (p of tabs; track p.id) {
            <button
              type="button"
              role="tab"
              class="tab ui-font"
              [id]="'tab-' + p.id"
              [class.tab-on]="tab() === p.id"
              [attr.aria-selected]="tab() === p.id"
              [attr.aria-controls]="tab() === p.id ? 'panel-' + p.id : null"
              (click)="tab.set(p.id)"
            >
              {{ p.name }}
            </button>
          }
        </div>

        <div
          role="tabpanel"
          class="parts"
          [id]="'panel-' + tab()"
          [attr.aria-labelledby]="'tab-' + tab()"
        >
          @switch (tab()) {
            @case ('body') {
              <section>
                <h3 class="part-title ui-font">TONO DE PIEL</h3>
                <ng-container
                  *ngTemplateOutlet="
                    muestras;
                    context: { $implicit: skins, field: 'skin', label: 'Piel' }
                  "
                />
              </section>

              <section>
                <h3 class="part-title ui-font">PELO</h3>
                <div class="part-group">
                  <ng-container
                    *ngTemplateOutlet="chips; context: { $implicit: hairstyles, field: 'hair' }"
                  />
                </div>
                <div class="swatch-row">
                  <ng-container
                    *ngTemplateOutlet="
                      muestras;
                      context: { $implicit: naturalHairColors, field: 'hairColor', label: 'Pelo' }
                    "
                  />
                  <span class="swatch-sep" aria-hidden="true"></span>
                  <ng-container
                    *ngTemplateOutlet="
                      muestras;
                      context: { $implicit: markColors, field: 'hairColor', label: 'Pelo' }
                    "
                  />
                </div>
              </section>

              <section>
                <h3 class="part-title ui-font">BARBA</h3>
                <ng-container
                  *ngTemplateOutlet="chips; context: { $implicit: beards, field: 'beard' }"
                />
              </section>
            }

            @case ('clothes') {
              <section>
                <h3 class="part-title ui-font">PRENDA</h3>
                <ng-container
                  *ngTemplateOutlet="chips; context: { $implicit: garments, field: 'garment' }"
                />
              </section>

              <section>
                <h3 class="part-title ui-font">COLOR</h3>
                <ng-container
                  *ngTemplateOutlet="
                    muestras;
                    context: { $implicit: clothesColors, field: 'clothesColor', label: 'Ropa' }
                  "
                />
              </section>

              <section>
                <h3 class="part-title ui-font">EMBLEMA</h3>
                <div class="chip-row">
                  @for (e of emblems; track e.id) {
                    <button
                      type="button"
                      class="chip glifo"
                      [class.chip-on]="chosen('emblem', e.id)"
                      [attr.aria-pressed]="chosen('emblem', e.id)"
                      [attr.aria-label]="'Emblema ' + e.name"
                      [title]="e.name"
                      (click)="choose('emblem', e.id)"
                    >
                      {{ e.glyph }}
                    </button>
                  }
                </div>
                @if (noticeEmblem(); as notice) {
                  <p aria-live="polite" class="notice ui-font">
                    {{ notice }}
                  </p>
                }
              </section>
            }

            @case ('accessories') {
              <section>
                <h3 class="part-title ui-font">CABEZA</h3>
                <div class="part-group">
                  <ng-container
                    *ngTemplateOutlet="
                      chips;
                      context: { $implicit: accessories, field: 'accessory' }
                    "
                  />
                </div>
                @if (srv.avatar().accessory !== 'none') {
                  <ng-container
                    *ngTemplateOutlet="
                      muestras;
                      context: {
                        $implicit: clothesColors,
                        field: 'accessoryColor',
                        label: 'Accesorio',
                      }
                    "
                  />
                }
              </section>

              <section>
                <h3 class="part-title ui-font">ANTEOJOS</h3>
                <ng-container
                  *ngTemplateOutlet="chips; context: { $implicit: glasses, field: 'glasses' }"
                />
                @if (noticeGlasses()) {
                  <p aria-live="polite" class="notice ui-font">EL VISOR TAPA LOS ANTEOJOS</p>
                }
              </section>
            }

            @case ('gear') {
              <section>
                <h3 class="part-title ui-font">OBJETO EN MANO</h3>
                <ng-container
                  *ngTemplateOutlet="chips; context: { $implicit: objects, field: 'object' }"
                />
                <p class="notice notice-soft ui-font">
                  LO LLEVÁS TAMBIÉN MIENTRAS CAMINÁS POR EL MAPA
                </p>
                @if (noticeEmblem(); as notice) {
                  <p aria-live="polite" class="notice ui-font">
                    {{ notice }}
                  </p>
                }
              </section>
            }
          }
        </div>

        <p class="note ui-font">SE GUARDA SOLO</p>
      </div>
    </div>

    <!-- row of text options; the ids come from the field's catalog -->
    <ng-template #chips let-options let-field="field">
      <div class="chip-row">
        @for (o of options; track o.id) {
          <button
            type="button"
            class="chip ui-font"
            [class.chip-on]="chosen(field, o.id)"
            [attr.aria-pressed]="chosen(field, o.id)"
            (click)="choose(field, o.id)"
          >
            {{ o.name }}
          </button>
        }
      </div>
    </ng-template>

    <!-- row of color swatches -->
    <ng-template #muestras let-options let-field="field" let-label="label">
      <div class="chip-row">
        @for (c of options; track c.id) {
          <button
            type="button"
            class="swatch"
            [style.background]="c.base"
            [class.sel]="chosen(field, c.id)"
            [attr.aria-pressed]="chosen(field, c.id)"
            [attr.aria-label]="label + ' ' + c.name"
            [title]="c.name"
            (click)="choose(field, c.id)"
          ></button>
        }
      </div>
    </ng-template>
  `,
})
export class AvatarEditorPageComponent {
  protected readonly srv = inject(AvatarService);

  protected readonly tabs: readonly { id: Tab; name: string }[] = [
    { id: 'body', name: 'CUERPO' },
    { id: 'clothes', name: 'ROPA' },
    { id: 'accessories', name: 'ACCESORIOS' },
    { id: 'gear', name: 'EQUIPO' },
  ];
  protected readonly tab = signal<Tab>('body');

  protected readonly genders = GENDERS;
  protected readonly skins = SKINS;
  protected readonly hairstyles = HAIRSTYLES;
  protected readonly beards = BEARDS;
  protected readonly garments = GARMENTS;
  protected readonly emblems = EMBLEMS;
  protected readonly accessories = ACCESSORIES;
  protected readonly glasses = GLASSES;
  protected readonly objects = OBJECTS;
  protected readonly naturalHairColors = NATURAL_HAIR_COLORS;
  protected readonly markColors = MARK_COLORS;
  protected readonly clothesColors = CLOTHES_COLORS;

  /** The sprite hides the emblem in these cases; without the warning, it would seem broken. */
  protected readonly noticeEmblem = computed(() => {
    const a = this.srv.avatar();
    if (a.emblem === 'none' || emblemVisible(a)) return null;
    return a.garment === 'shirt'
      ? 'LA CORBATA DE LA CAMISA TAPA EL EMBLEMA'
      : 'LA LAPTOP TAPA EL EMBLEMA';
  });

  protected readonly noticeGlasses = computed(() => {
    const a = this.srv.avatar();
    return a.glasses !== 'none' && !visibleGlasses(a);
  });

  protected chosen(field: keyof AvatarConfig, id: string): boolean {
    return this.srv.avatar()[field] === id;
  }

  /** The ids come from the catalogs that the template itself iterates for that field. */
  protected choose<K extends keyof AvatarConfig>(field: K, id: AvatarConfig[K]): void {
    this.srv.set(field, id);
  }
}
