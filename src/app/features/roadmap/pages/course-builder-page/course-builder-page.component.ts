import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { StoreService } from '../../data-access/educa/store.service';
import {
  EntityEditorDialogComponent,
  type EditorKind,
  type EditorResult,
} from '../../ui/entity-editor-dialog/entity-editor-dialog.component';
import type { Biome, AttachmentType } from '../../data-access/educa/models';
import { ATTACHMENT_TYPE_LABEL } from '../../ui/labels';
import { RoleSwitchComponent } from '../../ui/role-switch/role-switch.component';

import { GenericBadge, GenericButton, GenericCard, GenericEmptyState } from '@2026-p4-fe/ui';

interface Editing {
  kind: EditorKind;
  sectionId?: string;
  moduleId?: string;
  attachmentId?: string;
  heading: string;
  title: string;
  description: string;
  color: string;
  biome: Biome;
  type: AttachmentType;
  url: string;
}

const ICON: Record<string, string> = {
  document: '📄',
  video: '🎬',
  link: '🔗',
  image: '🖼️',
  exercise: '✏️',
};

const BIOME_LABEL: Record<Biome, { icon: string; label: string }> = {
  meadow: { icon: '🌿', label: 'Pradera' },
  desert: { icon: '🏜️', label: 'Desierto' },
  snow: { icon: '❄️', label: 'Nieve' },
  lava: { icon: '🌋', label: 'Lava' },
};

@Component({
  selector: 'app-course-builder-page',
  standalone: true,
  imports: [
    RouterLink,
    EntityEditorDialogComponent,
    RoleSwitchComponent,
    GenericBadge,
    GenericCard,
    GenericButton,
    GenericEmptyState,
  ],
  template: `
    @if (store.current(); as a) {
      <div class="rm-page">
        <!-- Top navigation bar -->
        <div class="rm-bar">
          <generic-button variant="ghost" size="sm" routerLink="/roadmap/teacher">
            ← Asignaturas
          </generic-button>
          <div class="rm-bar-actions">
            <generic-button variant="green" size="sm" [routerLink]="['/roadmap/teacher/map', a.id]">
              🗺️ Generar Mapa
            </generic-button>
            <app-role-switch />
          </div>
        </div>

        <!-- Subject header -->
        <div class="builder-head">
          <h1 class="builder-title title-font">🧩 {{ a.name }}</h1>
          <generic-badge tone="cyan">🌍 {{ counts().sections }} unidades</generic-badge>
          <generic-badge tone="cyan">🎯 {{ counts().modules }} módulos</generic-badge>
          <generic-badge tone="cyan">📦 {{ counts().attachments }} anexos</generic-badge>
        </div>
        <p class="rm-lead">{{ a.description }}</p>

        <!-- Quick section creation -->
        <div class="quick-add quick-add-top">
          <input
            #u
            placeholder="Nueva unidad (mundo/nivel)…"
            class="quick-input"
            (keydown.enter)="addSection(u.value); u.value = ''"
          />
          <generic-button variant="cyan" size="sm" (click)="addSection(u.value); u.value = ''">
            + Unidad
          </generic-button>
        </div>

        <!-- Section list -->
        <div class="rm-list">
          @for (un of a.sections; track un.id) {
            <generic-card>
              <div class="section-row">
                <span class="section-dot" [style.background]="un.color || '#6366f1'"></span>
                <strong class="section-name">{{ $index + 1 }}. {{ un.title }}</strong>

                <!-- 3D Biome badge -->
                <generic-badge tone="gold" appearance="outline" size="sm">
                  {{ biomeInfo(un.biome).icon }} {{ biomeInfo(un.biome).label }}
                </generic-badge>

                <span class="spacer"></span>

                <div class="row-actions">
                  <button
                    (click)="store.moveSection(un.id, -1)"
                    aria-label="Subir unidad"
                    class="icon-btn"
                    [disabled]="$index === 0"
                  >
                    ↑
                  </button>
                  <button
                    (click)="store.moveSection(un.id, 1)"
                    aria-label="Bajar unidad"
                    class="icon-btn"
                    [disabled]="$last"
                  >
                    ↓
                  </button>
                  <generic-button
                    variant="cyan"
                    size="sm"
                    (click)="
                      editSection(
                        un.id,
                        un.title,
                        un.description,
                        un.color || '#6366f1',
                        un.biome || 'meadow'
                      )
                    "
                  >
                    Editar
                  </generic-button>
                  <generic-button variant="magenta" size="sm" (click)="store.removeSection(un.id)">
                    ✕
                  </generic-button>
                </div>
              </div>

              @if (un.description) {
                <p class="item-desc">{{ un.description }}</p>
              }

              <!-- Quick module creation -->
              <div class="quick-add quick-add-sm">
                <input
                  #m
                  placeholder="Nuevo módulo (etapa)…"
                  class="quick-input quick-input-sm"
                  (keydown.enter)="store.addModule(un.id, m.value); m.value = ''"
                />
                <generic-button
                  variant="ghost"
                  size="sm"
                  (click)="store.addModule(un.id, m.value); m.value = ''"
                >
                  + Módulo
                </generic-button>
              </div>

              <!-- Section modules -->
              <div class="module-list">
                @for (mo of un.modules; track mo.id) {
                  <div class="module-card">
                    <div class="module-row">
                      <strong class="module-name">🎯 {{ mo.title }}</strong>
                      <span class="spacer"></span>
                      <button
                        (click)="store.moveModule(un.id, mo.id, -1)"
                        aria-label="Subir módulo"
                        class="icon-btn"
                        [disabled]="$index === 0"
                      >
                        ↑
                      </button>
                      <button
                        (click)="store.moveModule(un.id, mo.id, 1)"
                        aria-label="Bajar módulo"
                        class="icon-btn"
                        [disabled]="$last"
                      >
                        ↓
                      </button>
                      <generic-button
                        variant="ghost"
                        size="sm"
                        (click)="editModule(un.id, mo.id, mo.title, mo.description)"
                      >
                        Editar
                      </generic-button>
                      <generic-button
                        variant="magenta"
                        size="sm"
                        (click)="store.removeModule(un.id, mo.id)"
                      >
                        ✕
                      </generic-button>
                    </div>

                    @if (mo.description) {
                      <p class="item-desc item-desc-soft">{{ mo.description }}</p>
                    }

                    <!-- Quick appendix creation -->
                    <div class="quick-add quick-add-sm">
                      <input
                        #x
                        placeholder="Nuevo anexo / actividad…"
                        class="quick-input quick-input-sm"
                        (keydown.enter)="store.addAttachment(un.id, mo.id, x.value); x.value = ''"
                      />
                      <generic-button
                        variant="ghost"
                        size="sm"
                        (click)="store.addAttachment(un.id, mo.id, x.value); x.value = ''"
                      >
                        + Anexo
                      </generic-button>
                    </div>

                    <!-- Module appendices -->
                    @for (an of mo.attachments; track an.id) {
                      <div class="attachment-row">
                        <span class="attachment-icon">{{ icon(an.type) }}</span>
                        <span class="attachment-title">{{ an.title }}</span>
                        <generic-badge tone="neutral" size="sm">
                          {{ attachmentTypeLabel[an.type] }}
                        </generic-badge>
                        @if (an.url) {
                          <a [href]="an.url" target="_blank" rel="noopener" class="attachment-link">
                            ↗ enlace
                          </a>
                        }
                        <span class="spacer"></span>
                        <generic-button
                          variant="ghost"
                          size="sm"
                          (click)="
                            editAttachment(
                              un.id,
                              mo.id,
                              an.id,
                              an.title,
                              an.description || '',
                              an.type,
                              an.url || ''
                            )
                          "
                        >
                          Editar
                        </generic-button>
                        <generic-button
                          variant="magenta"
                          size="sm"
                          (click)="store.removeAttachment(un.id, mo.id, an.id)"
                        >
                          ✕
                        </generic-button>
                      </div>
                    }
                  </div>
                }
              </div>
            </generic-card>
          } @empty {
            <generic-empty-state
              title="Vacío"
              description="Añade tu primera unidad para empezar a construir el curso 👾"
            />
          }
        </div>

        @if (editing(); as e) {
          <app-entity-editor-dialog
            [kind]="e.kind"
            [heading]="e.heading"
            [initialTitle]="e.title"
            [initialDescription]="e.description"
            [initialColor]="e.color"
            [initialBiome]="e.biome"
            [initialType]="e.type"
            [initialUrl]="e.url"
            (cancelled)="editing.set(null)"
            (saveResult)="onSave($event)"
          />
        }
      </div>
    } @else {
      <generic-empty-state title="Asignatura no encontrada">
        <generic-button action variant="cyan" size="sm" routerLink="/roadmap/teacher">
          Volver al listado
        </generic-button>
      </generic-empty-state>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .builder-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
      margin-top: 1rem;
    }
    .builder-title {
      font-size: 1.5rem;
      font-weight: 700;
      color: var(--accent-primary);
    }
    .quick-add {
      display: flex;
      gap: 0.5rem;
    }
    .quick-add-top {
      margin-top: 1.25rem;
    }
    .quick-add-sm {
      margin-top: 0.75rem;
    }
    .quick-input {
      flex: 1;
      padding: 0.375rem 0.625rem;
      border-radius: 0.25rem;
      font-size: 0.875rem;
    }
    .quick-input-sm {
      padding: 0.25rem 0.5rem;
      font-size: 0.75rem;
    }
    .section-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }
    .section-dot {
      flex-shrink: 0;
      width: 1rem;
      height: 1rem;
      border-radius: 50%;
      box-shadow: 0 1px 3px rgb(0 0 0 / 0.3);
    }
    .section-name {
      font-size: 1rem;
    }
    .spacer {
      flex: 1;
    }
    .row-actions {
      display: flex;
      align-items: center;
      gap: 0.25rem;
    }
    .icon-btn {
      padding: 0.125rem 0.5rem;
      border: 0;
      border-radius: 0.25rem;
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    .icon-btn:hover:not(:disabled) {
      background: var(--bg-surface-alt);
    }
    .icon-btn:disabled {
      opacity: 0.3;
      cursor: default;
    }
    .item-desc {
      margin-top: 0.25rem;
      font-size: 0.75rem;
      opacity: 0.7;
    }
    .item-desc-soft {
      margin-top: 0.125rem;
      opacity: 0.6;
    }
    .module-list {
      display: grid;
      gap: 0.625rem;
      margin-top: 0.75rem;
      margin-left: 0.5rem;
    }
    .module-card {
      padding: 0.75rem;
      border: 1px solid var(--border-subtle);
      border-radius: 0.5rem;
      background: var(--bg-surface);
    }
    .module-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.875rem;
    }
    .module-name {
      font-size: 0.75rem;
      color: var(--accent-secondary);
    }
    .attachment-row {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-top: 0.375rem;
      padding: 0.375rem;
      border-radius: 0.25rem;
      background: var(--bg-surface-alt);
      font-size: 0.75rem;
    }
    .attachment-icon {
      flex-shrink: 0;
      font-size: 0.875rem;
    }
    .attachment-title {
      overflow: hidden;
      font-weight: 500;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .attachment-link {
      max-width: 10rem;
      overflow: hidden;
      font-size: 10px;
      color: var(--accent-primary);
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    @media (min-width: 640px) {
      .module-list {
        margin-left: 1.25rem;
      }
    }
  `,
})
export class CourseBuilderPageComponent {
  protected readonly attachmentTypeLabel = ATTACHMENT_TYPE_LABEL;
  store = inject(StoreService);
  counts = this.store.counts;
  readonly editing = signal<Editing | null>(null);

  constructor() {
    const route = inject(ActivatedRoute);
    const id = route.snapshot.paramMap.get('id') ?? '';
    this.store.open(id);
  }

  icon(t: string): string {
    return ICON[t] ?? '📦';
  }

  biomeInfo(b?: Biome): { icon: string; label: string } {
    return BIOME_LABEL[b ?? 'meadow'] ?? BIOME_LABEL.meadow;
  }

  addSection(v: string): void {
    if (v.trim()) this.store.addSection(v.trim());
  }

  editSection(
    id: string,
    title: string,
    description: string,
    color: string,
    biome: Biome = 'meadow',
  ): void {
    this.editing.set({
      kind: 'section',
      sectionId: id,
      heading: 'Editar unidad',
      title,
      description,
      color,
      biome,
      type: 'document',
      url: '',
    });
  }

  editModule(sectionId: string, moduleId: string, title: string, description: string): void {
    this.editing.set({
      kind: 'module',
      sectionId,
      moduleId,
      heading: 'Editar módulo',
      title,
      description,
      color: '#6366f1',
      biome: 'meadow',
      type: 'document',
      url: '',
    });
  }

  editAttachment(
    sectionId: string,
    moduleId: string,
    attachmentId: string,
    title: string,
    description: string,
    type: Editing['type'],
    url: string,
  ): void {
    this.editing.set({
      kind: 'attachment',
      sectionId,
      moduleId,
      attachmentId,
      heading: 'Editar anexo',
      title,
      description,
      color: '#6366f1',
      biome: 'meadow',
      type,
      url,
    });
  }

  onSave(r: EditorResult): void {
    const e = this.editing();
    if (!e) return;
    if (e.kind === 'section' && e.sectionId)
      this.store.editSection(e.sectionId, {
        title: r.title,
        description: r.description,
        color: r.color,
        biome: r.biome,
      });
    if (e.kind === 'module' && e.sectionId && e.moduleId)
      this.store.editModule(e.sectionId, e.moduleId, {
        title: r.title,
        description: r.description,
      });
    if (e.kind === 'attachment' && e.sectionId && e.moduleId && e.attachmentId)
      this.store.editAttachment(e.sectionId, e.moduleId, e.attachmentId, {
        title: r.title,
        description: r.description,
        type: r.type,
        url: r.url,
      });
    this.editing.set(null);
  }
}
