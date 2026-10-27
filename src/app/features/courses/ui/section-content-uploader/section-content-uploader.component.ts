import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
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

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  CONTENT_URL_MAX_LENGTH,
  MAX_CONTENT_FILE_BYTES,
  contentTypeLabel,
  validateContentFile,
  validateExternalUrl,
  type CourseContent,
  type CourseContentDraft,
} from '../../data-access/course-content.models';

export type AllowedContentType = 'FILE' | 'LINK' | 'VIDEO_EXTERNAL';

/**
 * Presentation form for a file, link or external video. It emits a draft for the page container
 * to publish, without opening another modal dialog (HU-69, #582).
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
  templateUrl: './section-content-uploader.component.html',
  styleUrl: './section-content-uploader.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionContentUploaderComponent {
  readonly allowedTypes = input<readonly AllowedContentType[]>(['FILE', 'LINK', 'VIDEO_EXTERNAL']);
  readonly publishing = input(false);
  readonly publishError = input<string | null>(null);
  readonly publishedContent = input<CourseContent | null>(null);

  readonly publishRequested = output<CourseContentDraft>();

  private readonly i18n = inject(I18nPort);

  readonly selectedType = signal<AllowedContentType>('FILE');
  readonly selectedFiles = signal<File[]>([]);
  readonly title = signal('');
  readonly externalUrl = signal('');
  readonly validationError = signal('');
  readonly requestError = computed(() => {
    const validationError = this.validationError();
    return validationError !== '' ? validationError : (this.publishError() ?? '');
  });
  readonly lastDraft = signal<CourseContentDraft | null>(null);

  private readonly resetAfterPublish = effect(() => {
    if (!this.publishedContent()) return;
    this.lastDraft.set(null);
    this.selectedFiles.set([]);
    this.title.set('');
    this.externalUrl.set('');
    this.validationError.set('');
  });

  readonly typeOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return this.allowedTypes().map(type => ({
      value: type,
      label: this.i18n.t(contentTypeLabel(type)),
    }));
  });

  onTypeChange(value: string): void {
    this.selectedType.set(value as AllowedContentType);
    this.validationError.set('');
  }

  selectFiles(files: File[]): void {
    this.selectedFiles.set(files.slice(0, 1));
    this.validationError.set('');
  }

  publishSelectedContent(): void {
    if (this.selectedType() === 'FILE') {
      this.submitFile();
      return;
    }
    this.submitExternal();
  }

  submitFile(): void {
    const file = this.selectedFiles()[0];
    if (!file) return;

    const fileErrorKey = validateContentFile(file);
    if (fileErrorKey) {
      const errorMsg = this.i18n.t(fileErrorKey, {
        maxMb: MAX_CONTENT_FILE_BYTES / (1024 * 1024),
      });
      this.validationError.set(errorMsg);
      return;
    }

    const draft: CourseContentDraft = {
      type: 'FILE',
      title: file.name,
      file,
    };
    this.requestPublish(draft);
  }

  submitExternal(): void {
    const type = this.selectedType();
    if (type !== 'LINK' && type !== 'VIDEO_EXTERNAL') return;

    const title = this.title().trim();
    if (!title) {
      const errorMsg = this.i18n.t('courses.sectionSettings.titleRequired');
      this.validationError.set(errorMsg);
      return;
    }

    const urlErrorKey = validateExternalUrl(this.externalUrl());
    if (urlErrorKey) {
      const errorMsg = this.i18n.t(urlErrorKey, { maxLength: CONTENT_URL_MAX_LENGTH });
      this.validationError.set(errorMsg);
      return;
    }

    const draft: CourseContentDraft = {
      type: type,
      title,
      url: this.externalUrl().trim(),
    };
    this.requestPublish(draft);
  }

  /**
   * A retry only resends what the form still shows, after a failure of the publication itself:
   * never a local validation error, never a draft the person has changed since.
   */
  readonly canRetry = computed(() => {
    const draft = this.lastDraft();
    if (!draft || this.validationError() || !this.publishError()) return false;
    if (draft.type !== this.selectedType()) return false;
    return draft.type === 'FILE'
      ? draft.file === this.selectedFiles()[0]
      : draft.title === this.title().trim() && draft.url === this.externalUrl().trim();
  });

  retry(): void {
    const draft = this.lastDraft();
    if (draft && this.canRetry()) {
      this.requestPublish(draft);
    }
  }

  private requestPublish(draft: CourseContentDraft): void {
    this.validationError.set('');
    this.lastDraft.set(draft);
    this.publishRequested.emit(draft);
  }
}
