import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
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
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CourseContent } from '../../data-access/course-content.models';
import {
  SectionDisplayStyle,
  SectionResponse,
  SectionSettingsRequest,
} from '../../data-access/section.models';
import {
  ExternalContentFormValue,
  SectionResourcesEditorComponent,
} from '../section-resources-editor/section-resources-editor.component';

/** Complete editable value coordinated and persisted by the container page. */
export interface SectionEditorValue {
  title: string;
  description: string;
  isVisible: boolean;
  settings: SectionSettingsRequest;
}

/** Configuration options for the embedded TinyMCE rich text editor. */
export interface TinyMceEditorConfig {
  base_url: string;
  suffix: string;
  skin: string;
  content_css: string;
  height: number;
  min_height: number;
  menubar: string;
  plugins: string[];
  toolbar: string;
  toolbar_mode?: 'floating' | 'sliding' | 'scrolling' | 'wrap';
  browser_spellcheck?: boolean;
  contextmenu?: string;
  link_default_target?: string;
  paste_data_images?: boolean;
  promotion: boolean;
  branding: boolean;
  content_style: string;
  [key: string]: unknown;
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
    SectionResourcesEditorComponent,
    FormsModule,
    EditorComponent,
    TPipe,
  ],
  providers: [{ provide: TINYMCE_SCRIPT_SRC, useValue: '/tinymce/tinymce.min.js' }],
  template: `
    <section class="settings-editor" [attr.aria-label]="'courses.sectionEditor.aria' | t">
      <nav class="editor-navigation" [attr.aria-label]="'courses.sectionEditor.aria' | t">
        <generic-tabs
          [tabs]="editorTabs()"
          [activeId]="activeTab()"
          (activeIdChange)="setActiveTab($event)"
        />
        <generic-dropdown
          [label]="'courses.sectionEditor.more' | t"
          [items]="moreItems()"
          align="right"
        />
      </nav>

      @if (activeTab() === 'resources') {
        <app-section-resources-editor
          [contents]="contents()"
          [loading]="contentsLoading()"
          [uploading]="uploadingContent()"
          [requestError]="contentRequestError()"
          (fileSelected)="fileSelected.emit($event)"
          (externalSubmitted)="externalSubmitted.emit($event)"
          (deleteRequested)="contentDeleteRequested.emit($event)"
        />
      } @else {
        <form class="editor-form" (submit)="submit($event)" novalidate>
          @if (requestError()) {
            <generic-callout tone="danger" [title]="'courses.sectionEditor.saveErrorTitle' | t">
              <p>{{ requestError() }}</p>
            </generic-callout>
          }

          <details class="settings-group" open>
            <summary class="group-heading">
              <div>
                <h3 id="identity-title">{{ 'courses.sectionEditor.identification' | t }}</h3>
                <p>{{ 'courses.sectionEditor.identificationHint' | t }}</p>
              </div>
              <svg class="group-chevron" viewBox="0 0 24 24" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <div class="group-content">
              <generic-input
                [label]="'courses.sectionForm.title' | t"
                [value]="title()"
                [error]="titleError()"
                [disabled]="saving()"
                (valueChange)="title.set($event)"
              />
              <label class="rich-text-label" for="section-description-editor">
                {{ 'courses.sectionForm.description' | t }}
              </label>
              <editor
                id="section-description-editor"
                licenseKey="gpl"
                [disabled]="saving()"
                [init]="editorConfig"
                [ngModel]="description()"
                [ngModelOptions]="{ standalone: true }"
                (ngModelChange)="setDescription($event)"
              />
              <p class="field-help">{{ 'courses.sectionEditor.descriptionHelp' | t }}</p>
              <generic-switch
                [label]="'courses.sectionForm.visible' | t"
                [disabled]="saving()"
                [checked]="isVisible()"
                (checkedChange)="isVisible.set($event)"
              />
            </div>
          </details>

          <details class="settings-group">
            <summary class="group-heading">
              <div>
                <h3 id="presentation-title">{{ 'courses.sectionEditor.presentation' | t }}</h3>
                <p>{{ 'courses.sectionEditor.presentationHint' | t }}</p>
              </div>
              <svg class="group-chevron" viewBox="0 0 24 24" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <div class="group-content">
              <div class="settings-grid">
                <generic-select
                  [label]="'courses.sectionEditor.design' | t"
                  [options]="displayOptions()"
                  [value]="displayStyle()"
                  [disabled]="saving()"
                  (valueChange)="setDisplayStyle($event)"
                />
                <generic-input
                  [label]="'courses.sectionEditor.accentColor' | t"
                  type="color"
                  [value]="accentColor()"
                  [disabled]="saving()"
                  (valueChange)="accentColor.set($event)"
                />
                <generic-input
                  [label]="'courses.sectionEditor.icon' | t"
                  placeholder="book"
                  [value]="icon()"
                  [disabled]="saving()"
                  (valueChange)="icon.set($event)"
                />
              </div>
              <div class="switch-grid">
                <generic-switch
                  [label]="'courses.sectionEditor.collapsible' | t"
                  [disabled]="saving()"
                  [checked]="collapsible()"
                  (checkedChange)="setCollapsible($event)"
                />
                <generic-switch
                  [label]="'courses.sectionEditor.collapsedByDefault' | t"
                  [disabled]="saving() || !collapsible()"
                  [checked]="collapsedByDefault()"
                  (checkedChange)="collapsedByDefault.set($event)"
                />
                <generic-switch
                  [label]="'courses.sectionEditor.showDescription' | t"
                  [disabled]="saving()"
                  [checked]="showDescription()"
                  (checkedChange)="showDescription.set($event)"
                />
                <generic-switch
                  [label]="'courses.sectionEditor.showActivityCount' | t"
                  [disabled]="saving()"
                  [checked]="showActivityCount()"
                  (checkedChange)="showActivityCount.set($event)"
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
              {{ 'courses.common.cancel' | t }}
            </generic-button>
            <generic-button type="submit" variant="primary" [disabled]="saving()">
              {{ (saving() ? 'courses.common.saving' : 'courses.sectionForm.saveChanges') | t }}
            </generic-button>
          </div>
        </form>
      }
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
    .rich-text-label {
      display: block;
      margin-bottom: -0.5rem;
      color: var(--tpi-text);
      font-size: 0.85rem;
      font-weight: 600;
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
      width: 16px;
      height: 16px;
      fill: none;
      stroke: var(--tpi-text-secondary);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
      transition: transform 150ms ease;
      flex-shrink: 0;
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
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
    }
    @media (max-width: 720px) {
      .editor-navigation,
      .settings-grid,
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
  readonly contents = input<readonly CourseContent[]>([]);
  readonly contentsLoading = input(false);
  readonly uploadingContent = input(false);
  readonly contentRequestError = input('');
  readonly initialTab = input<'settings' | 'resources'>('settings');
  readonly saved = output<SectionEditorValue>();
  readonly cancelled = output<void>();
  readonly fileSelected = output<File>();
  readonly externalSubmitted = output<ExternalContentFormValue>();
  readonly contentDeleteRequested = output<string>();
  readonly activeTabChanged = output<'settings' | 'resources'>();

  private readonly i18n = inject(I18nPort);

  readonly title = linkedSignal(() => this.section().title);
  readonly description = linkedSignal(() => this.section().description ?? '');
  readonly isVisible = linkedSignal(() => this.section().isVisible);
  readonly titleError = signal('');
  readonly displayStyle = linkedSignal<SectionDisplayStyle>(
    () => this.section().settings.presentation.displayStyle,
  );
  readonly accentColor = linkedSignal(() => this.section().settings.presentation.accentColor);
  readonly icon = linkedSignal(() => this.section().settings.presentation.icon);
  readonly collapsedByDefault = linkedSignal(
    () => this.section().settings.presentation.collapsedByDefault,
  );
  readonly collapsible = linkedSignal(() => this.section().settings.presentation.collapsible);
  readonly showDescription = linkedSignal(
    () => this.section().settings.presentation.showDescription,
  );
  readonly showActivityCount = linkedSignal(
    () => this.section().settings.presentation.showActivityCount,
  );
  readonly activeTab = linkedSignal(() => this.initialTab());

  readonly editorTabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'settings', label: this.i18n.t('courses.sectionEditor.tabs.settings') },
      {
        id: 'resources',
        label: this.i18n.t('courses.sectionEditor.tabs.resources'),
        icon: 'upload',
      },
    ];
  });
  readonly moreItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    const items: [string, string][] = [
      ['permissions', 'permissions'],
      ['cohorts', 'cohorts'],
      ['filters', 'filters'],
      ['restore', 'restore'],
      ['learning-plans', 'learningPlans'],
      ['competencies', 'competencies'],
      ['content-bank', 'contentBank'],
    ];
    return items.map(([id, key]) => ({
      id,
      label: this.i18n.t(`courses.sectionEditor.moreItems.${key}`),
      disabled: true,
    }));
  });
  readonly displayOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (['CARD', 'BANNER', 'COMPACT'] as const).map(value => ({
      value,
      label: this.i18n.t(`courses.sectionEditor.displayOptions.${value}`),
    }));
  });
  readonly editorConfig: TinyMceEditorConfig = {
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
      'body { background: #121316; color: #f4f4f5; font-family: var(--font-body, system-ui, sans-serif); ' +
      'font-size: 16px; line-height: 1.6; min-height: 100%; padding: 12px; } ' +
      'a { color: #00e5ff; } ' +
      'blockquote { border-left: 3px solid #00e5ff; color: #c5c7ce; margin-left: 0; padding-left: 16px; } ' +
      'pre { background: #0b0c0e; border: 1px solid #34373d; border-radius: 6px; color: #f4f4f5; padding: 12px; } ' +
      'code { background: #0b0c0e; color: #ffb020; padding: 2px 4px; } ' +
      'table, th, td { border-color: #4a4e57; } th { background: #24262b; } ' +
      'hr { border-color: #34373d; }',
  };

  setDescription(value: string): void {
    this.description.set(value);
  }

  setActiveTab(value: string): void {
    if (value === 'settings' || value === 'resources') {
      this.activeTab.set(value);
      this.activeTabChanged.emit(value);
    }
  }

  setDisplayStyle(value: string): void {
    if (value === 'CARD' || value === 'BANNER' || value === 'COMPACT') {
      this.displayStyle.set(value);
    }
  }

  setCollapsible(value: boolean): void {
    this.collapsible.set(value);
    if (!value) this.collapsedByDefault.set(false);
  }

  submit(event: SubmitEvent): void {
    event.preventDefault();
    const title = this.title().trim();
    if (!title) {
      this.titleError.set(this.i18n.t('courses.sectionForm.errors.titleRequired'));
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
      content: { format: 'HTML', html: this.description() },
      presentation: {
        displayStyle: this.displayStyle(),
        accentColor: this.accentColor(),
        icon: this.icon().trim() || 'book',
        collapsedByDefault: this.collapsedByDefault(),
        collapsible: this.collapsible(),
        showDescription: this.showDescription(),
        showActivityCount: this.showActivityCount(),
      },
      navigation: this.section().settings.navigation,
      studentExperience: this.section().settings.studentExperience,
    };
  }
}
