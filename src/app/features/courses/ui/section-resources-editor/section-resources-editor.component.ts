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

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericImportButton,
  GenericInput,
  GenericModal,
  GenericProgress,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  CONTENT_FILE_ACCEPT,
  CourseContent,
  contentTypeLabel,
} from '../../data-access/course-content.models';
import { isHtmlPage } from '../../data-access/html-page';

export interface ExternalContentFormValue {
  type: 'LINK' | 'VIDEO_EXTERNAL' | 'GITHUB_REPO';
  title: string;
  externalUrl: string;
  /** Only for a private GitHub repository. */
  repositoryToken?: string;
}

/** Presentational resource manager for a course section. */
/**
 * What the form adds: a file, a link, an external video, a public GitHub repository, or an HTML
 * page written apart.
 */
type ResourceKind = 'FILE' | 'LINK' | 'VIDEO_EXTERNAL' | 'GITHUB_REPO' | 'HTML_PAGE';

const RESOURCE_KINDS: readonly ResourceKind[] = [
  'FILE',
  'LINK',
  'VIDEO_EXTERNAL',
  'GITHUB_REPO',
  'HTML_PAGE',
];

@Component({
  selector: 'app-section-resources-editor',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericImportButton,
    GenericInput,
    GenericModal,
    GenericProgress,
    GenericSelect,
    GenericSpinner,
    TPipe,
  ],
  template: `
    <section class="resources-editor" aria-labelledby="resources-title">
      <header>
        <h2 id="resources-title">{{ 'courses.resourcesEditor.title' | t }}</h2>
        <p>{{ 'courses.resourcesEditor.subtitle' | t }}</p>
      </header>

      @if (requestError()) {
        <generic-callout tone="danger" [title]="'courses.resourcesEditor.errorTitle' | t">
          <p>{{ requestError() }}</p>
        </generic-callout>
      }

      @if (uploading()) {
        <section class="upload-state" aria-live="polite" aria-busy="true">
          <generic-progress
            [value]="1"
            [max]="3"
            [label]="'courses.resourcesEditor.publishing' | t"
            [showValue]="true"
          />
          <p>{{ 'courses.resourcesEditor.uploadingHint' | t }}</p>
        </section>
      } @else {
        <section class="publish-panel" aria-labelledby="publish-title">
          <h3 id="publish-title">{{ 'courses.resourcesEditor.addTitle' | t }}</h3>
          <generic-select
            [label]="'courses.resourcesEditor.type' | t"
            [options]="resourceTypeOptions()"
            [value]="selectedType()"
            (valueChange)="setSelectedType($event)"
          />
          @if (selectedType() === 'FILE') {
            <generic-button variant="primary" (click)="fileModalOpen.set(true)">
              {{ 'courses.resourcesEditor.chooseFile' | t }}
            </generic-button>
            <p class="hint">{{ 'courses.resourcesEditor.fileHint' | t }}</p>
          } @else if (selectedType() === 'HTML_PAGE') {
            <p class="hint">{{ 'courses.resourcesEditor.htmlHint' | t }}</p>
            <generic-button variant="primary" (click)="htmlPageRequested.emit()">
              {{ 'courses.resourcesEditor.writeHtml' | t }}
            </generic-button>
          } @else {
            @if (selectedType() === 'GITHUB_REPO') {
              <p class="hint">{{ 'courses.resourcesEditor.repositoryHint' | t }}</p>
            }
            <generic-input
              [label]="'courses.sectionForm.title' | t"
              [value]="title()"
              (valueChange)="title.set($event)"
            />
            <generic-input
              label="URL"
              type="url"
              [placeholder]="
                selectedType() === 'GITHUB_REPO' ? 'https://github.com/...' : 'https://...'
              "
              [value]="externalUrl()"
              (valueChange)="externalUrl.set($event)"
            />
            @if (selectedType() === 'GITHUB_REPO') {
              <generic-input
                type="password"
                autocomplete="off"
                [label]="'courses.resourcesEditor.repositoryToken' | t"
                [hint]="'courses.resourcesEditor.repositoryTokenHint' | t"
                [value]="repositoryToken()"
                (valueChange)="repositoryToken.set($event)"
              />
              <a
                class="token-link"
                href="https://github.com/settings/personal-access-tokens/new"
                target="_blank"
                rel="noopener noreferrer"
              >
                {{ 'courses.resourcesEditor.repositoryTokenLink' | t }}
                <span class="sr-only">{{ 'courses.resourceList.newTab' | t }}</span>
              </a>
            }
            <generic-button variant="primary" (click)="submitExternal()">
              {{ 'courses.resourcesEditor.publishResource' | t }}
            </generic-button>
          }
        </section>
      }

      <generic-modal
        [open]="fileModalOpen()"
        [title]="'courses.resourcesEditor.uploadTitle' | t"
        [subtitle]="'courses.resourcesEditor.uploadSubtitle' | t"
        [closeLabel]="'courses.resourcesEditor.closeUpload' | t"
        (openChange)="onFileModalOpenChange($event)"
      >
        <div class="file-picker-content">
          <generic-import-button
            [label]="'courses.resourcesEditor.selectFile' | t"
            [accept]="fileAccept"
            [multiple]="false"
            (filesSelected)="selectFiles($event)"
          />
          <p class="hint">{{ 'courses.resourcesEditor.fileHint' | t }}</p>
          @if (selectedFiles()[0]; as selectedFile) {
            <p class="selected-file" role="status">
              {{ 'courses.resourcesEditor.selectedFile' | t }}
              <strong>{{ selectedFile.name }}</strong>
            </p>
          }
        </div>
        <generic-button footer variant="ghost" type="button" (click)="closeFileModal()">
          {{ 'courses.common.cancel' | t }}
        </generic-button>
        <generic-button
          footer
          variant="primary"
          type="button"
          [disabled]="selectedFiles().length !== 1"
          (click)="submitFile()"
        >
          {{ 'courses.resourcesEditor.publishFile' | t }}
        </generic-button>
      </generic-modal>

      <section
        class="list"
        aria-labelledby="published-resources-title"
        [attr.aria-busy]="loading()"
      >
        <h3 id="published-resources-title">{{ 'courses.resourcesEditor.published' | t }}</h3>
        @if (loading()) {
          <div class="loading">
            <generic-spinner [label]="'courses.resourcesEditor.loading' | t" />
          </div>
        } @else if (contents().length === 0) {
          <generic-empty-state
            [title]="'courses.resourcesEditor.emptyTitle' | t"
            [description]="'courses.resourcesEditor.emptyDescription' | t"
          />
        } @else {
          <ul>
            @for (content of contents(); track content.id) {
              <li>
                <div>
                  <strong>{{ content.title }}</strong>
                  <span>{{ contentLabel(content) | t }} · {{ content.status }}</span>
                </div>
                <div class="resource-actions">
                  @if (content.externalUrl; as url) {
                    <a [href]="url" target="_blank" rel="noopener noreferrer">
                      {{ 'courses.resourcesEditor.open' | t }}
                      <span class="sr-only">{{ content.title }}</span>
                    </a>
                  }
                  <generic-button
                    variant="danger"
                    size="sm"
                    (click)="deleteRequested.emit(content.id)"
                  >
                    {{ 'courses.links.delete' | t }}
                  </generic-button>
                </div>
              </li>
            }
          </ul>
        }
      </section>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .resources-editor,
    .publish-panel,
    .list {
      display: grid;
      gap: 1rem;
    }
    .resources-editor {
      padding: 1.25rem;
      border: 1px solid var(--tpi-border);
      border-radius: 0.75rem;
      background: var(--tpi-surface);
    }
    header h2,
    header p,
    h3,
    .hint,
    .upload-state p {
      margin: 0;
    }
    header p,
    .hint,
    .upload-state p,
    li span {
      color: var(--tpi-text-secondary);
    }
    .publish-panel,
    .upload-state {
      padding: 1rem;
      border: 1px solid var(--tpi-border);
      border-radius: 0.5rem;
    }
    .hint {
      font-size: 0.875rem;
    }
    .file-picker-content {
      display: grid;
      gap: 0.75rem;
    }
    .selected-file {
      margin: 0;
      overflow-wrap: anywhere;
      color: var(--tpi-text);
    }
    .selected-file strong {
      color: var(--tpi-primary);
    }
    .loading {
      display: grid;
      min-height: 8rem;
      place-items: center;
    }
    ul {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.875rem;
      border: 1px solid var(--tpi-border);
      border-radius: 0.5rem;
    }
    li div:first-child {
      display: grid;
      gap: 0.25rem;
      min-width: 0;
    }
    .resource-actions {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    a {
      color: var(--tpi-primary);
      text-decoration: underline;
    }
    .token-link {
      justify-self: start;
      font-size: 0.875rem;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
    }
    @media (max-width: 40rem) {
      li {
        align-items: flex-start;
        flex-direction: column;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionResourcesEditorComponent {
  /** Same list the upload is validated against, so the picker never offers a file it will refuse. */
  protected readonly fileAccept = CONTENT_FILE_ACCEPT;

  readonly contents = input<readonly CourseContent[]>([]);
  readonly loading = input(false);
  readonly uploading = input(false);
  readonly requestError = input('');
  /** Type the form opens with, for example from «Repositorio de GitHub» in the section menu. */
  readonly initialType = input<'GITHUB_REPO' | null>(null);
  readonly fileSelected = output<File>();
  readonly externalSubmitted = output<ExternalContentFormValue>();
  readonly deleteRequested = output<string>();
  /** «Código HTML»: the page that writes an HTML page for the section takes over. */
  readonly htmlPageRequested = output<void>();

  private readonly i18n = inject(I18nPort);

  readonly fileModalOpen = signal(false);
  readonly selectedFiles = signal<File[]>([]);
  readonly selectedType = linkedSignal<ResourceKind>(() => this.initialType() ?? 'FILE');
  readonly title = signal('');
  readonly externalUrl = signal('');
  /** Token of a private repository; cleared as soon as it is handed over. */
  readonly repositoryToken = signal('');
  readonly resourceTypeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      ...(['FILE', 'LINK', 'VIDEO_EXTERNAL', 'GITHUB_REPO'] as const).map(value => ({
        value,
        label: this.i18n.t(contentTypeLabel(value)),
      })),
      { value: 'HTML_PAGE', label: this.i18n.t('courses.resourcesEditor.htmlType') },
    ];
  });

  setSelectedType(value: string): void {
    const kind = RESOURCE_KINDS.find(candidate => candidate === value);
    if (kind) this.selectedType.set(kind);
  }

  /** i18n key of what a published content is: an HTML page reads as such, not as a file. */
  contentLabel(content: CourseContent): string {
    return isHtmlPage(content)
      ? 'courses.resourcesEditor.htmlType'
      : contentTypeLabel(content.type);
  }

  closeFileModal(): void {
    this.fileModalOpen.set(false);
    this.selectedFiles.set([]);
  }

  onFileModalOpenChange(open: boolean): void {
    if (open) {
      this.fileModalOpen.set(true);
      return;
    }
    this.closeFileModal();
  }

  selectFiles(files: File[]): void {
    this.selectedFiles.set(files.slice(0, 1));
  }

  submitFile(): void {
    const [file] = this.selectedFiles();
    if (!file) return;
    this.fileSelected.emit(file);
    this.closeFileModal();
  }

  submitExternal(): void {
    const type = this.selectedType();
    if (type === 'FILE' || type === 'HTML_PAGE') return;
    const repositoryToken = type === 'GITHUB_REPO' ? this.repositoryToken().trim() : '';
    this.externalSubmitted.emit({
      type,
      title: this.title().trim(),
      externalUrl: this.externalUrl().trim(),
      ...(repositoryToken ? { repositoryToken } : {}),
    });
    this.repositoryToken.set('');
  }

  /** i18n key of the label of a content type. */
  contentTypeLabel(type: CourseContent['type']): string {
    return contentTypeLabel(type);
  }
}
