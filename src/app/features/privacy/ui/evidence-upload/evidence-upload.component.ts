import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericImportButton,
  GenericListItem,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ApiError } from '../../../../core/models/problem-details.model';
import { PrivacyApi } from '../../data-access/privacy.api';

/** The proof the person picked and the back end stored. */
export interface EvidenceValue {
  readonly id: string;
  readonly name: string;
}

/** Types and size the back end accepts; it checks the content, the client only saves a trip. */
export const EVIDENCE_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
export const EVIDENCE_MAX_BYTES = 5 * 1024 * 1024;

/**
 * Uploads the proof of a request right away and shows the file back with the way to remove or
 * replace it. The person uses `/me/data-requests/evidence`; the staff sets `staff` and the person
 * the proof is for. The parent keeps only the id.
 */
@Component({
  selector: 'app-evidence-upload',
  standalone: true,
  imports: [GenericButton, GenericCallout, GenericImportButton, GenericListItem, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="evidence">
      <span class="label">
        {{ label() }}
        @if (required()) {
          <span aria-hidden="true">*</span>
        }
      </span>
      @if (hint()) {
        <p class="hint">{{ hint() }}</p>
      }
      @if (value(); as file) {
        <div role="list" class="files" [attr.aria-label]="'privacy.evidence.chosen' | t">
          <generic-list-item [title]="file.name">
            <generic-button
              trailing
              variant="quiet"
              size="sm"
              [disabled]="uploading()"
              (click)="remove()"
            >
              {{ 'privacy.evidence.remove' | t }}
            </generic-button>
          </generic-list-item>
        </div>
      }
      <generic-import-button
        accept="application/pdf,image/jpeg,image/png"
        variant="secondary"
        size="sm"
        [disabled]="uploading() || disabled()"
        [label]="
          (uploading()
            ? 'privacy.evidence.uploading'
            : value()
              ? 'privacy.evidence.replace'
              : 'privacy.evidence.choose'
          ) | t
        "
        (filesSelected)="onSelected($event)"
      />
      @if (shownError()) {
        <generic-callout tone="danger" [live]="true">{{ shownError() }}</generic-callout>
      }
    </div>
  `,
  styleUrl: './evidence-upload.component.css',
})
export class EvidenceUploadComponent {
  private readonly api = inject(PrivacyApi);
  private readonly i18n = inject(I18nPort);

  readonly label = input.required<string>();
  readonly hint = input('');
  readonly required = input(false);
  /** A problem of the form around it (e.g. the proof is missing). */
  readonly error = input('');
  readonly disabled = input(false);
  /** Teaching staff upload on behalf of `userId`. */
  readonly staff = input(false);
  readonly userId = input('');
  readonly value = model<EvidenceValue | null>(null);

  protected readonly uploading = signal(false);
  private readonly failure = signal('');
  protected readonly shownError = computed(() => this.failure() || this.error());

  protected onSelected(files: File[]): void {
    const file = files[0];
    if (!file || this.uploading()) return;
    if (!EVIDENCE_TYPES.includes(file.type)) {
      this.failure.set(this.i18n.t('privacy.evidence.typeNotAllowed'));
      return;
    }
    if (file.size > EVIDENCE_MAX_BYTES) {
      this.failure.set(this.i18n.t('privacy.evidence.tooLarge'));
      return;
    }
    this.failure.set('');
    this.uploading.set(true);
    const upload = this.staff()
      ? this.api.uploadStaffEvidence(file, this.userId())
      : this.api.uploadEvidence(file);
    upload.subscribe({
      next: uploaded => {
        this.uploading.set(false);
        this.value.set({ id: uploaded.evidenceId, name: file.name });
      },
      error: (error: unknown) => {
        this.uploading.set(false);
        this.failure.set(
          error instanceof ApiError ? error.message : this.i18n.t('privacy.evidence.failed'),
        );
      },
    });
  }

  protected remove(): void {
    this.failure.set('');
    this.value.set(null);
  }
}
