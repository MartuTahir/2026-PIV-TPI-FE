import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { EditorComponent, TINYMCE_SCRIPT_SRC } from '@tinymce/tinymce-angular';

import {
  GenericButton,
  GenericCallout,
  GenericDropdown,
  GenericInput,
  GenericMenuItem,
  GenericSelect,
  GenericSelectOption,
  GenericSwitch,
  GenericTabItem,
  GenericTabs,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import {
  SectionContentFormat,
  SectionDisplayStyle,
  SectionOpenMode,
  SectionResponse,
  SectionSettingsRequest,
} from '../../data-access/section.models';

/** Complete editable value coordinated and persisted by the container page. */
export interface SectionEditorValue {
  title: string;
  description: string;
  isVisible: boolean;
  settings: SectionSettingsRequest;
}

/** Presentational Moodle-inspired editor for core data and versioned section settings. */
@Component({
  selector: 'app-section-settings-editor',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericDropdown,
    GenericInput,
    GenericSelect,
    GenericSwitch,
    GenericTabs,
    GenericTextarea,
    FormsModule,
    EditorComponent,
  ],
  providers: [{ provide: TINYMCE_SCRIPT_SRC, useValue: '/tinymce/tinymce.min.js' }],
  template: `
    <section class="settings-editor" aria-label="Configuración de la sección">
      <nav class="editor-navigation" aria-label="Configuración de la sección">
        <generic-tabs [tabs]="editorTabs" activeId="settings" />
        <generic-dropdown label="Más" [items]="moreItems" align="right" />
      </nav>

      <form class="editor-form" (submit)="submit($event)" novalidate>
        @if (requestError()) {
          <generic-callout tone="red" title="No se pudo guardar la sección">
            <p>{{ requestError() }}</p>
          </generic-callout>
        }

        <details class="settings-group" open>
          <summary class="group-heading">
            <div>
              <h3 id="identity-title">Identificación</h3>
              <p>Información principal que se muestra en el contenido del curso.</p>
            </div>
            <span class="group-chevron" aria-hidden="true">⌄</span>
          </summary>
          <div class="group-content">
            <generic-input
              label="Título"
              [value]="title()"
              [error]="titleError()"
              [disabled]="saving()"
              (valueChange)="title.set($event)"
            />
            <generic-textarea
              label="Resumen corto"
              placeholder="Una breve introducción a la sección"
              [rows]="3"
              [showCount]="true"
              [maxLength]="1000"
              [disabled]="saving()"
              [value]="description()"
              (valueChange)="description.set($event)"
            />
            <generic-switch
              label="Visible para estudiantes"
              [disabled]="saving()"
              [checked]="isVisible()"
              (checkedChange)="isVisible.set($event)"
            />
          </div>
        </details>

        <details class="settings-group">
          <summary class="group-heading">
            <div>
              <h3 id="content-title">Contenido</h3>
              <p>Texto principal enriquecido de la sección.</p>
            </div>
            <span class="group-chevron" aria-hidden="true">⌄</span>
          </summary>
          <div class="group-content">
            <generic-select
              label="Formato"
              [options]="contentFormatOptions"
              [value]="contentFormat()"
              [disabled]="saving()"
              (valueChange)="setContentFormat($event)"
            />
            @if (contentFormat() === 'HTML') {
              <editor
                id="section-content-editor"
                licenseKey="gpl"
                [disabled]="saving()"
                [init]="editorConfig"
                [ngModel]="contentHtml()"
                [ngModelOptions]="{ standalone: true }"
                (ngModelChange)="contentHtml.set($event)"
              />
              <p class="field-help">
                Podés aplicar formato, crear listas y tablas, e insertar enlaces y bloques de
                código. Los archivos y las imágenes se habilitarán cuando exista el servicio de
                recursos.
              </p>
            } @else {
              <generic-textarea
                label="Texto de la sección"
                [rows]="10"
                [maxLength]="100000"
                [disabled]="saving()"
                [value]="contentHtml()"
                (valueChange)="contentHtml.set($event)"
              />
            }
          </div>
        </details>

        <details class="settings-group">
          <summary class="group-heading">
            <div>
              <h3 id="presentation-title">Presentación</h3>
              <p>Aspecto y comportamiento del bloque dentro del curso.</p>
            </div>
            <span class="group-chevron" aria-hidden="true">⌄</span>
          </summary>
          <div class="group-content">
            <div class="settings-grid">
              <generic-select
                label="Diseño"
                [options]="displayOptions"
                [value]="displayStyle()"
                [disabled]="saving()"
                (valueChange)="setDisplayStyle($event)"
              />
              <generic-input
                label="Color de la sección"
                type="color"
                [value]="accentColor()"
                [disabled]="saving()"
                (valueChange)="accentColor.set($event)"
              />
              <generic-input
                label="Ícono"
                placeholder="book"
                [value]="icon()"
                [disabled]="saving()"
                (valueChange)="icon.set($event)"
              />
            </div>
            <div class="switch-grid">
              <generic-switch
                label="Permitir plegar la sección"
                [disabled]="saving()"
                [checked]="collapsible()"
                (checkedChange)="setCollapsible($event)"
              />
              <generic-switch
                label="Iniciar plegada"
                [disabled]="saving() || !collapsible()"
                [checked]="collapsedByDefault()"
                (checkedChange)="collapsedByDefault.set($event)"
              />
              <generic-switch
                label="Mostrar resumen"
                [disabled]="saving()"
                [checked]="showDescription()"
                (checkedChange)="showDescription.set($event)"
              />
              <generic-switch
                label="Mostrar cantidad de actividades"
                [disabled]="saving()"
                [checked]="showActivityCount()"
                (checkedChange)="showActivityCount.set($event)"
              />
            </div>
          </div>
        </details>

        <details class="settings-group">
          <summary class="group-heading">
            <div>
              <h3 id="navigation-title">Navegación</h3>
              <p>Cómo aparece y se abre la sección para el estudiante.</p>
            </div>
            <span class="group-chevron" aria-hidden="true">⌄</span>
          </summary>
          <div class="group-content">
            <div class="settings-grid one-column">
              <generic-select
                label="Modo de apertura"
                [options]="openModeOptions"
                [value]="openMode()"
                [disabled]="saving()"
                (valueChange)="setOpenMode($event)"
              />
            </div>
            <div class="switch-grid">
              <generic-switch
                label="Mostrar en el índice del curso"
                [disabled]="saving()"
                [checked]="displayInCourseIndex()"
                (checkedChange)="displayInCourseIndex.set($event)"
              />
              <generic-switch
                label="Habilitar enlace permanente"
                [disabled]="saving()"
                [checked]="permalinkEnabled()"
                (checkedChange)="permalinkEnabled.set($event)"
              />
            </div>
          </div>
        </details>

        <details class="settings-group">
          <summary class="group-heading">
            <div>
              <h3 id="experience-title">Experiencia del estudiante</h3>
              <p>Indicadores informativos visibles dentro de la sección.</p>
            </div>
            <span class="group-chevron" aria-hidden="true">⌄</span>
          </summary>
          <div class="group-content">
            <div class="switch-grid">
              <generic-switch
                label="Mostrar progreso"
                [disabled]="saving()"
                [checked]="showProgress()"
                (checkedChange)="showProgress.set($event)"
              />
              <generic-switch
                label="Mostrar finalización"
                [disabled]="saving()"
                [checked]="showCompletion()"
                (checkedChange)="showCompletion.set($event)"
              />
            </div>
          </div>
        </details>

        <div class="actions">
          <generic-button
            type="button"
            variant="ghost"
            [disabled]="saving()"
            (click)="cancelled.emit()"
          >
            Cancelar
          </generic-button>
          <generic-button type="submit" variant="magenta" [disabled]="saving()">
            {{ saving() ? 'Guardando...' : 'Guardar cambios' }}
          </generic-button>
        </div>
      </form>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .settings-editor {
      padding: 1.25rem;
      border: 1px solid var(--tpi-border);
      border-radius: 12px;
      background: var(--tpi-surface);
    }
    .editor-navigation {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: end;
      gap: 0.5rem;
      margin: -0.35rem 0 1.25rem;
      border-bottom: 2px solid var(--tpi-border);
    }
    .editor-form {
      display: grid;
      gap: 1rem;
    }
    .editor-form > generic-callout p,
    .group-heading p,
    .field-help {
      margin: 0;
    }
    .settings-group {
      border: 1px solid var(--tpi-border);
      border-radius: 8px;
      background: var(--tpi-surface);
    }
    .group-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 1rem;
      cursor: pointer;
      list-style: none;
    }
    .group-heading::-webkit-details-marker {
      display: none;
    }
    .group-heading h3 {
      margin: 0;
      color: var(--tpi-text);
      font-size: 0.95rem;
    }
    .group-heading p,
    .field-help {
      margin-top: 0.25rem;
      color: var(--tpi-text-secondary);
      font-size: 0.78rem;
      line-height: 1.45;
    }
    .group-chevron {
      color: var(--tpi-text-secondary);
      font-size: 1.25rem;
      transition: transform 150ms ease;
    }
    .settings-group[open] .group-chevron {
      transform: rotate(180deg);
    }
    .group-content {
      display: grid;
      gap: 1rem;
      padding: 0 1rem 1rem;
      border-top: 1px solid var(--tpi-border);
    }
    .group-content > :first-child {
      margin-top: 1rem;
    }
    .settings-grid,
    .switch-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
    }
    .settings-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .settings-grid.one-column {
      grid-template-columns: minmax(0, 24rem);
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
    }
    @media (max-width: 720px) {
      .editor-navigation,
      .settings-grid,
      .settings-grid.one-column,
      .switch-grid {
        grid-template-columns: 1fr;
      }
      .group-heading {
        align-items: stretch;
        flex-direction: column;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionSettingsEditorComponent {
  readonly section = input.required<SectionResponse>();
  readonly saving = input(false);
  readonly requestError = input('');
  readonly saved = output<SectionEditorValue>();
  readonly cancelled = output<void>();

  readonly title = signal('');
  readonly description = signal('');
  readonly isVisible = signal(false);
  readonly titleError = signal('');
  readonly contentFormat = signal<SectionContentFormat>('HTML');
  readonly contentHtml = signal('');
  readonly displayStyle = signal<SectionDisplayStyle>('CARD');
  readonly accentColor = signal('#00E5FF');
  readonly icon = signal('book');
  readonly collapsedByDefault = signal(false);
  readonly collapsible = signal(true);
  readonly showDescription = signal(true);
  readonly showActivityCount = signal(true);
  readonly displayInCourseIndex = signal(true);
  readonly openMode = signal<SectionOpenMode>('INLINE');
  readonly permalinkEnabled = signal(true);
  readonly showProgress = signal(true);
  readonly showCompletion = signal(true);

  readonly editorTabs: GenericTabItem[] = [
    { id: 'settings', label: 'Configuración' },
    { id: 'resources', label: 'Subir recursos', icon: 'upload', disabled: true },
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
  readonly contentFormatOptions: GenericSelectOption[] = [
    { value: 'HTML', label: 'HTML enriquecido' },
    { value: 'PLAIN_TEXT', label: 'Texto plano' },
  ];
  readonly displayOptions: GenericSelectOption[] = [
    { value: 'CARD', label: 'Tarjeta' },
    { value: 'BANNER', label: 'Banner destacado' },
    { value: 'COMPACT', label: 'Compacta' },
  ];
  readonly openModeOptions: GenericSelectOption[] = [
    { value: 'INLINE', label: 'Dentro del curso' },
    { value: 'SEPARATE_PAGE', label: 'Página separada' },
  ];
  readonly editorConfig: NonNullable<EditorComponent['init']> = {
    base_url: '/tinymce',
    suffix: '.min',
    skin: 'oxide-dark',
    content_css: 'dark',
    height: 380,
    min_height: 300,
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
      'insertdatetime',
      'link',
      'lists',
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
      'link table codesample charmap emoticons | removeformat preview code fullscreen help',
    toolbar_mode: 'sliding',
    browser_spellcheck: true,
    contextmenu: 'link table',
    link_default_target: '_blank',
    paste_data_images: false,
    promotion: false,
    branding: false,
    content_style:
      'html { background: #121316; } ' +
      'body { background: #121316; color: #f4f4f5; font-family: Inter, system-ui, sans-serif; ' +
      'font-size: 16px; line-height: 1.6; min-height: 100%; padding: 12px; } ' +
      'a { color: #00e5ff; } ' +
      'blockquote { border-left: 3px solid #00e5ff; color: #c5c7ce; margin-left: 0; padding-left: 16px; } ' +
      'pre { background: #0b0c0e; border: 1px solid #34373d; border-radius: 6px; color: #f4f4f5; padding: 12px; } ' +
      'code { background: #0b0c0e; color: #ffb020; padding: 2px 4px; } ' +
      'table, th, td { border-color: #4a4e57; } th { background: #24262b; } ' +
      'hr { border-color: #34373d; }',
  };

  constructor() {
    effect(() => {
      const section = this.section();
      const settings = section.settings;
      this.title.set(section.title);
      this.description.set(section.description ?? '');
      this.isVisible.set(section.isVisible);
      this.contentFormat.set(settings.content.format);
      this.contentHtml.set(settings.content.html);
      this.displayStyle.set(settings.presentation.displayStyle);
      this.accentColor.set(settings.presentation.accentColor);
      this.icon.set(settings.presentation.icon);
      this.collapsedByDefault.set(settings.presentation.collapsedByDefault);
      this.collapsible.set(settings.presentation.collapsible);
      this.showDescription.set(settings.presentation.showDescription);
      this.showActivityCount.set(settings.presentation.showActivityCount);
      this.displayInCourseIndex.set(settings.navigation.displayInCourseIndex);
      this.openMode.set(settings.navigation.openMode);
      this.permalinkEnabled.set(settings.navigation.permalinkEnabled);
      this.showProgress.set(settings.studentExperience.showProgress);
      this.showCompletion.set(settings.studentExperience.showCompletion);
    });
  }

  setContentFormat(value: string): void {
    if (value === 'HTML' || value === 'PLAIN_TEXT') this.contentFormat.set(value);
  }

  setDisplayStyle(value: string): void {
    if (value === 'CARD' || value === 'BANNER' || value === 'COMPACT') {
      this.displayStyle.set(value);
    }
  }

  setOpenMode(value: string): void {
    if (value === 'INLINE' || value === 'SEPARATE_PAGE') this.openMode.set(value);
  }

  setCollapsible(value: boolean): void {
    this.collapsible.set(value);
    if (!value) this.collapsedByDefault.set(false);
  }

  submit(event: SubmitEvent): void {
    event.preventDefault();
    const title = this.title().trim();
    if (!title) {
      this.titleError.set('El título es obligatorio.');
      return;
    }
    this.titleError.set('');
    this.saved.emit({
      title,
      description: this.description().trim(),
      isVisible: this.isVisible(),
      settings: this.currentSettings(),
    });
  }

  private currentSettings(): SectionSettingsRequest {
    return {
      schemaVersion: 1,
      content: { format: this.contentFormat(), html: this.contentHtml() },
      presentation: {
        displayStyle: this.displayStyle(),
        accentColor: this.accentColor(),
        icon: this.icon().trim() || 'book',
        collapsedByDefault: this.collapsedByDefault(),
        collapsible: this.collapsible(),
        showDescription: this.showDescription(),
        showActivityCount: this.showActivityCount(),
      },
      navigation: {
        displayInCourseIndex: this.displayInCourseIndex(),
        openMode: this.openMode(),
        permalinkEnabled: this.permalinkEnabled(),
      },
      studentExperience: {
        showProgress: this.showProgress(),
        showCompletion: this.showCompletion(),
      },
    };
  }
}
