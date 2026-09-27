import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { EditorComponent, TINYMCE_SCRIPT_SRC } from '@tinymce/tinymce-angular';

import {
  GenericButton,
  GenericCallout,
  GenericDropdown,
  GenericEmptyState,
  GenericImportButton,
  GenericInput,
  GenericMenuItem,
  GenericModal,
  GenericSelect,
  GenericSelectOption,
  GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { MockEditableSection, MockSectionSettings } from '../../data-access/course-section.models';

/** Local-only editor that prototypes the future section settings JSON. */
@Component({
  selector: 'app-section-settings-editor',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericDropdown,
    GenericEmptyState,
    GenericImportButton,
    GenericInput,
    GenericModal,
    GenericSelect,
    GenericTabs,
    FormsModule,
    EditorComponent,
  ],
  providers: [{ provide: TINYMCE_SCRIPT_SRC, useValue: '/tinymce/tinymce.min.js' }],
  template: `
    <generic-modal
      [open]="true"
      title="Editar sección"
      subtitle="Vista temporal: estos cambios no se envían al backend"
      tone="magenta"
      size="lg"
      (closed)="cancelled.emit()"
    >
      <nav class="editor-navigation" aria-label="Configuración de la sección">
        <generic-tabs
          [tabs]="editorTabs"
          [activeId]="activeTab()"
          (activeIdChange)="setActiveTab($event)"
        />
        <generic-dropdown label="Más" [items]="moreItems" align="right" />
      </nav>

      <div class="tab-content">
        @if (activeTab() === 'settings') {
          <div class="editor-form" role="tabpanel" aria-label="Configuración">
            <generic-input label="Título" [value]="title()" (valueChange)="title.set($event)" />
            <section class="rich-description" aria-labelledby="description-label">
              <div class="field-heading">
                <label id="description-label" for="section-description-editor">Descripción</label>
                <span>Texto enriquecido</span>
              </div>
              <editor
                id="section-description-editor"
                licenseKey="gpl"
                [init]="editorConfig"
                [ngModel]="description()"
                (ngModelChange)="description.set($event)"
              />
              <p class="field-help">
                Podés aplicar formato, crear listas y tablas, insertar enlaces, imágenes por URL,
                multimedia y bloques de código.
              </p>
            </section>
            <div class="presentation-grid">
              <generic-input
                label="Color de la sección"
                type="color"
                [value]="accentColor()"
                (valueChange)="accentColor.set($event)"
              />
              <generic-select
                label="Presentación"
                [options]="displayOptions"
                [value]="displayStyle()"
                (valueChange)="setDisplayStyle($event)"
              />
            </div>
            <section class="json-preview" aria-labelledby="json-title">
              <h3 id="json-title">Vista previa de settings JSON</h3>
              <pre>{{ settingsPreview() }}</pre>
            </section>
          </div>
        } @else {
          <section class="resources-panel" role="tabpanel" aria-labelledby="resources-title">
            <header class="resources-header">
              <div>
                <h3 id="resources-title">Subir recursos</h3>
                <p>Prepará imágenes, documentos, audio o video para asociarlos a esta sección.</p>
              </div>
              <generic-import-button
                label="Seleccionar recursos"
                variant="cyan"
                [multiple]="true"
                accept="image/*,audio/*,video/*,.pdf,.doc,.docx,.ppt,.pptx,.zip,.txt"
                (filesSelected)="addResourceFiles($event)"
              />
            </header>

            <generic-callout tone="gold" title="Carga temporal">
              <p>
                Los archivos se mantienen sólo mientras este editor está abierto. La subida real se
                habilitará cuando exista el endpoint de recursos en el backend.
              </p>
            </generic-callout>

            @if (resourceFiles().length === 0) {
              <generic-empty-state
                title="Todavía no seleccionaste recursos"
                description="Usá “Seleccionar recursos” para preparar los archivos de esta sección."
              />
            } @else {
              <ul class="resource-list" aria-label="Recursos seleccionados">
                @for (file of resourceFiles(); track resourceFileKey(file)) {
                  <li>
                    <div>
                      <strong>{{ file.name }}</strong>
                      <span>{{ file.type || 'Archivo' }} · {{ formatFileSize(file.size) }}</span>
                    </div>
                    <generic-button variant="ghost" size="sm" (click)="removeResourceFile(file)">
                      Quitar
                    </generic-button>
                  </li>
                }
              </ul>
            }
          </section>
        }
      </div>

      <div footer class="actions">
        <generic-button variant="ghost" (click)="cancelled.emit()">Cancelar</generic-button>
        @if (activeTab() === 'settings') {
          <generic-button variant="magenta" (click)="submit()">
            Aplicar en la vista mock
          </generic-button>
        } @else {
          <generic-button variant="cyan" (click)="activeTab.set('settings')">
            Volver a configuración
          </generic-button>
        }
      </div>
    </generic-modal>
  `,
  styles: `
    .editor-navigation {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: end;
      gap: 0.5rem;
      margin: -0.35rem 0 1.25rem;
      border-bottom: 2px solid var(--border-subtle);
    }
    .tab-content,
    .editor-form,
    .resources-panel {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .presentation-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
    }
    .rich-description {
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
    }
    .field-heading {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 1rem;
    }
    .field-heading label {
      color: var(--text-primary);
      font-size: 0.9rem;
      font-weight: 700;
    }
    .field-heading span,
    .field-help {
      color: var(--text-muted);
      font-size: 0.75rem;
    }
    .field-help {
      margin: 0;
      line-height: 1.45;
    }
    .resources-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
    }
    .resources-header h3 {
      margin: 0;
      color: var(--text-primary);
      font-size: 1rem;
    }
    .resources-header p {
      margin: 0.35rem 0 0;
      color: var(--text-muted);
      font-size: 0.82rem;
      line-height: 1.45;
    }
    .resource-list {
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .resource-list li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.85rem 1rem;
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
      background: var(--bg-surface-alt);
    }
    .resource-list li div {
      display: flex;
      min-width: 0;
      flex-direction: column;
      gap: 0.2rem;
    }
    .resource-list strong {
      overflow: hidden;
      color: var(--text-primary);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .resource-list span {
      color: var(--text-muted);
      font-size: 0.75rem;
    }
    .json-preview {
      border: 1px solid var(--border-subtle);
      border-radius: 8px;
      background: var(--bg-app);
      padding: 0.9rem;
    }
    .json-preview h3 {
      margin: 0 0 0.5rem;
      color: var(--text-primary);
      font-size: 0.9rem;
    }
    .json-preview pre {
      margin: 0;
      white-space: pre-wrap;
      color: var(--text-muted);
      font-size: 0.78rem;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
    }
    @media (max-width: 620px) {
      .editor-navigation,
      .presentation-grid {
        grid-template-columns: 1fr;
      }
      .resources-header {
        align-items: flex-start;
        flex-direction: column;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionSettingsEditorComponent {
  readonly section = input.required<MockEditableSection>();
  readonly saved = output<MockEditableSection>();
  readonly cancelled = output<void>();

  readonly title = signal('');
  readonly description = signal('');
  readonly accentColor = signal('#00e5ff');
  readonly displayStyle = signal<MockSectionSettings['displayStyle']>('CARD');
  readonly content = signal('');
  readonly activeTab = signal<'settings' | 'resources'>('settings');
  readonly resourceFiles = signal<File[]>([]);
  readonly editorTabs: GenericTabItem[] = [
    { id: 'settings', label: 'Configuración' },
    { id: 'resources', label: 'Subir recursos', icon: 'upload' },
  ];
  readonly moreItems: GenericMenuItem[] = [
    { id: 'permissions', label: 'Permisos', disabled: true },
    { id: 'cohorts', label: 'Cohortes', disabled: true },
    { id: 'filters', label: 'Filtros', disabled: true },
    { id: 'restore', label: 'Restaurar sección', disabled: true },
    { id: 'learning-plans', label: 'Plantillas de plan de aprendizaje', disabled: true },
    { id: 'competencies', label: 'Marcos de competencias', disabled: true },
    { id: 'content-bank', label: 'Banco de contenidos', disabled: true },
  ];
  readonly displayOptions: GenericSelectOption[] = [
    { value: 'CARD', label: 'Tarjeta' },
    { value: 'BANNER', label: 'Banner destacado' },
    { value: 'COMPACT', label: 'Compacta' },
  ];
  readonly editorConfig: NonNullable<EditorComponent['init']> = {
    base_url: '/tinymce',
    suffix: '.min',
    height: 420,
    min_height: 320,
    menubar: 'edit view insert format tools table help',
    plugins: [
      'advlist',
      'anchor',
      'autolink',
      'charmap',
      'code',
      'codesample',
      'directionality',
      'emoticons',
      'fullscreen',
      'help',
      'image',
      'insertdatetime',
      'link',
      'lists',
      'media',
      'nonbreaking',
      'pagebreak',
      'preview',
      'searchreplace',
      'table',
      'visualblocks',
      'visualchars',
      'wordcount',
    ],
    toolbar:
      'undo redo | blocks | bold italic underline strikethrough | forecolor backcolor | ' +
      'alignleft aligncenter alignright alignjustify | bullist numlist outdent indent | ' +
      'link image media table codesample charmap emoticons | removeformat preview code fullscreen help',
    toolbar_mode: 'sliding',
    browser_spellcheck: true,
    contextmenu: 'link image table',
    image_advtab: true,
    link_default_target: '_blank',
    media_live_embeds: true,
    paste_data_images: false,
    promotion: false,
    branding: false,
    content_style:
      'body { font-family: Inter, system-ui, sans-serif; font-size: 16px; line-height: 1.6; padding: 12px; } ' +
      'pre { background: #f4f4f5; border-radius: 4px; padding: 12px; }',
  };

  constructor() {
    effect(() => {
      const section = this.section();
      this.title.set(section.title);
      this.description.set(section.description ?? '');
      this.accentColor.set(section.settings.accentColor);
      this.displayStyle.set(section.settings.displayStyle);
      this.content.set(section.settings.content);
    });
  }

  settingsPreview(): string {
    return JSON.stringify(this.currentSettings(), null, 2);
  }

  setDisplayStyle(value: string): void {
    if (value === 'CARD' || value === 'BANNER' || value === 'COMPACT') this.displayStyle.set(value);
  }

  setActiveTab(value: string): void {
    if (value === 'settings' || value === 'resources') this.activeTab.set(value);
  }

  addResourceFiles(files: File[]): void {
    this.resourceFiles.update(current => {
      const uniqueFiles = new Map(current.map(file => [this.resourceFileKey(file), file]));
      for (const file of files) uniqueFiles.set(this.resourceFileKey(file), file);
      return [...uniqueFiles.values()];
    });
  }

  removeResourceFile(fileToRemove: File): void {
    const key = this.resourceFileKey(fileToRemove);
    this.resourceFiles.update(files => files.filter(file => this.resourceFileKey(file) !== key));
  }

  resourceFileKey(file: File): string {
    return `${file.name}-${file.size}-${file.lastModified}`;
  }

  formatFileSize(size: number): string {
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }

  submit(): void {
    if (!this.title().trim()) return;
    this.saved.emit({
      ...this.section(),
      title: this.title().trim(),
      description: this.description().trim(),
      settings: this.currentSettings(),
    });
  }

  private currentSettings(): MockSectionSettings {
    return {
      accentColor: this.accentColor(),
      displayStyle: this.displayStyle(),
      content: this.content(),
    };
  }
}
