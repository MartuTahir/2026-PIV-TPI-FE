import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericImportButton,
  GenericInput,
  GenericSegmented,
  type GenericSegmentedOption,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { finalize } from 'rxjs';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  CONTENT_URL_MAX_LENGTH,
  CourseContent,
  CourseContentDraft,
  MAX_CONTENT_FILE_BYTES,
  contentTypeLabel,
  validateContentFile,
  validateExternalUrl,
} from '../../data-access/course-content.models';
import { CourseContentService } from '../../data-access/course-content.service';
import {
  courseCodeMessage,
  errorStatus,
  userErrorMessage,
} from '../../data-access/http-error.utils';

export type AllowedContentType = 'FILE' | 'LINK' | 'VIDEO_EXTERNAL';

export function contentErrorMessage(error: unknown, i18n: I18nPort): string {
  const specific = courseCodeMessage(error, i18n);
  if (specific) return specific;
  const status = errorStatus(error);
  if (status === 403) return i18n.t('courses.sectionSettings.errors.contentForbidden');
  if (status === 400) return i18n.t('courses.sectionSettings.errors.contentInvalid');
  return userErrorMessage(error, i18n, i18n.t('courses.sectionSettings.errors.contentGeneric'));
}

/**
 * Public component to upload a file, link or external video directly into a section,
 * returning the confirmed CourseContent without opening any modal dialog (HU-69, #582).
 */
@Component({
  selector: 'app-section-content-uploader',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericImportButton,
    GenericInput,
    GenericSegmented,
    GenericSpinner,
    TPipe,
  ],
  template: `
    <section class="content-uploader" [attr.aria-busy]="uploading()">
      @if (requestError()) {
        <generic-callout tone="danger" [title]="'courses.resourcesEditor.errorTitle' | t">
          <p>{{ requestError() }}</p>
          @if (lastDraft()) {
            <generic-button action variant="ghost" size="sm" (click)="retry()">
              {{ 'entityEditor.retry' | t }}
            </generic-button>
          }
        </generic-callout>
      }

      @if (uploading()) {
        <section class="upload-state" aria-live="polite" aria-busy="true">
          <generic-spinner size="sm" [label]="'courses.resourcesEditor.publishing' | t" />
          <p class="upload-hint">{{ 'courses.resourcesEditor.uploadingHint' | t }}</p>
        </section>
      } @else {
        @if (allowedTypes().length > 1) {
          <div class="type-selector">
            <generic-segmented
              size="sm"
              [label]="'courses.resourcesEditor.type' | t"
              [options]="typeOptions()"
              [value]="selectedType()"
              (valueChange)="onTypeChange($event)"
            />
          </div>
        }

        @if (selectedType() === 'FILE') {
          <div class="file-panel">
            <generic-import-button
              [label]="'courses.resourcesEditor.selectFile' | t"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.png,.jpg,.jpeg,.webp"
              [multiple]="false"
              (filesSelected)="selectFiles($event)"
            />
            <p class="hint">{{ 'courses.resourcesEditor.fileHint' | t }}</p>
            @if (selectedFiles()[0]; as file) {
              <p class="selected-file" role="status">
                {{ 'courses.resourcesEditor.selectedFile' | t }}
                <strong>{{ file.name }}</strong>
              </p>
              <generic-button
                variant="primary"
                size="sm"
                [disabled]="uploading()"
                (click)="submitFile()"
              >
                {{ 'courses.resourcesEditor.publishFile' | t }}
              </generic-button>
            }
          </div>
        } @else {
          <div class="external-panel">
            <generic-input
              [label]="'courses.sectionForm.title' | t"
              [value]="title()"
              (valueChange)="title.set($event)"
            />
            <generic-input
              label="URL"
              type="url"
              placeholder="https://..."
              [value]="externalUrl()"
              (valueChange)="externalUrl.set($event)"
            />
            <generic-button
              variant="primary"
              size="sm"
              [disabled]="uploading()"
              (click)="submitExternal()"
            >
              {{ 'courses.resourcesEditor.publishResource' | t }}
            </generic-button>
          </div>
        }
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .content-uploader {
      display: flex;
      flex-direction: column;
      gap: var(--tpi-spacing-3, 0.75rem);
    }
    .type-selector {
      margin-bottom: var(--tpi-spacing-1, 0.25rem);
    }
    .upload-state {
      display: flex;
      align-items: center;
      gap: var(--tpi-spacing-2, 0.5rem);
      padding: var(--tpi-spacing-3, 0.75rem);
      background: var(--tpi-surface-subtle, var(--tpi-surface));
      border-radius: var(--tpi-border-radius-md, 0.375rem);
    }
    .upload-hint {
      margin: 0;
      font-size: var(--tpi-font-size-sm, 0.875rem);
      color: var(--tpi-text-secondary);
    }
    .file-panel,
    .external-panel {
      display: flex;
      flex-direction: column;
      gap: var(--tpi-spacing-2, 0.5rem);
    }
    .hint {
      margin: 0;
      font-size: var(--tpi-font-size-xs, 0.75rem);
      color: var(--tpi-text-secondary);
    }
    .selected-file {
      margin: 0;
      font-size: var(--tpi-font-size-sm, 0.875rem);
      color: var(--tpi-text-primary);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionContentUploaderComponent {
  readonly courseCohortId = input.required<string>();
  readonly courseSectionId = input.required<string>();
  readonly allowedTypes = input<readonly AllowedContentType[]>(['FILE', 'LINK', 'VIDEO_EXTERNAL']);

  readonly contentCreated = output<CourseContent>();
  readonly uploadError = output<string>();

  private readonly contentService = inject(CourseContentService);
  private readonly i18n = inject(I18nPort);

  readonly selectedType = signal<AllowedContentType>('FILE');
  readonly selectedFiles = signal<File[]>([]);
  readonly title = signal('');
  readonly externalUrl = signal('');
  readonly uploading = signal(false);
  readonly requestError = signal('');
  readonly lastDraft = signal<CourseContentDraft | null>(null);

  readonly typeOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return this.allowedTypes().map(type => ({
      value: type,
      label: this.i18n.t(contentTypeLabel(type)),
    }));
  });

  onTypeChange(value: string): void {
    this.selectedType.set(value as AllowedContentType);
    this.requestError.set('');
  }

  selectFiles(files: File[]): void {
    this.selectedFiles.set(files.slice(0, 1));
    this.requestError.set('');
  }

  submitFile(): void {
    const file = this.selectedFiles()[0];
    if (!file) return;

    const fileErrorKey = validateContentFile(file);
    if (fileErrorKey) {
      const errorMsg = this.i18n.t(fileErrorKey, {
        maxMb: MAX_CONTENT_FILE_BYTES / (1024 * 1024),
      });
      this.requestError.set(errorMsg);
      this.uploadError.emit(errorMsg);
      return;
    }

    const draft: CourseContentDraft = {
      type: 'FILE',
      title: file.name,
      file,
    };
    this.publish(draft);
  }

  submitExternal(): void {
    const type = this.selectedType();
    if (type !== 'LINK' && type !== 'VIDEO_EXTERNAL') return;

    const title = this.title().trim();
    if (!title) {
      const errorMsg = this.i18n.t('courses.sectionSettings.titleRequired');
      this.requestError.set(errorMsg);
      this.uploadError.emit(errorMsg);
      return;
    }

    const urlErrorKey = validateExternalUrl(this.externalUrl());
    if (urlErrorKey) {
      const errorMsg = this.i18n.t(urlErrorKey, { maxLength: CONTENT_URL_MAX_LENGTH });
      this.requestError.set(errorMsg);
      this.uploadError.emit(errorMsg);
      return;
    }

    const draft: CourseContentDraft = {
      type: type,
      title,
      url: this.externalUrl().trim(),
    };
    this.publish(draft);
  }

  retry(): void {
    const draft = this.lastDraft();
    if (draft) {
      this.publish(draft);
    }
  }

  private publish(draft: CourseContentDraft): void {
    this.uploading.set(true);
    this.requestError.set('');
    this.lastDraft.set(draft);

    this.contentService
      .publish(this.courseCohortId(), draft, this.courseSectionId())
      .pipe(finalize(() => this.uploading.set(false)))
      .subscribe({
        next: (content: CourseContent) => {
          this.lastDraft.set(null);
          this.selectedFiles.set([]);
          this.title.set('');
          this.externalUrl.set('');
          this.contentCreated.emit(content);
        },
        error: (error: unknown) => {
          const message = contentErrorMessage(error, this.i18n);
          this.requestError.set(message);
          this.uploadError.emit(message);
        },
      });
  }
}
