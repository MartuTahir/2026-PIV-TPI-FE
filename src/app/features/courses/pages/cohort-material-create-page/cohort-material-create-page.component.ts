import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton, GenericCallout, GenericConfirmModal } from '@2026-p4-fe/ui';

import { LeaveConfirmable } from '../../../../core/guards/unsaved-changes.guard';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { safeReturnUrl } from '../../../../core/utils/safe-return-url';
import { CourseContentService } from '../../data-access/course-content.service';
import { userErrorMessage } from '../../data-access/http-error.utils';
import {
  CONTENT_URL_MAX_LENGTH,
  type CourseContentDraft,
  validateExternalUrl,
} from '../../data-access/course-content.models';
import {
  type ExternalContentFormValue,
  SectionResourcesEditorComponent,
} from '../../ui/section-resources-editor/section-resources-editor.component';

/** Publishes a cohort-level material while a teacher creates a reading in an OWN roadmap. */
@Component({
  selector: 'app-cohort-material-create-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    SectionResourcesEditorComponent,
    TPipe,
  ],
  // A typed or picked value counts as work to confirm before leaving.
  host: {
    '(input)': 'edited.set(true)',
    '(change)': 'edited.set(true)',
    '(window:beforeunload)': 'onBeforeUnload($event)',
  },
  template: `
    <main class="material-page">
      <header>
        <h1>{{ 'courses.resourcesEditor.addTitle' | t }}</h1>
        <p>{{ 'courses.resourcesEditor.subtitle' | t }}</p>
      </header>
      @if (returnUrl()) {
        <generic-callout tone="info" [title]="'courses.sectionSettings.nodeDraftTitle' | t">
          <p>{{ 'courses.sectionSettings.nodeDraftBody' | t }}</p>
        </generic-callout>
      }
      @if (requestError()) {
        <generic-callout tone="danger" [title]="'courses.resourcesEditor.errorTitle' | t">
          <p>{{ requestError() }}</p>
        </generic-callout>
      }
      <app-section-resources-editor
        [creationOnly]="true"
        [allowHtmlPage]="false"
        [uploading]="uploading()"
        [requestError]="''"
        (fileSelected)="publishFile($event)"
        (externalSubmitted)="publishExternal($event)"
      />
      <footer>
        <generic-button variant="secondary" (click)="goBack()">
          {{ 'courses.sectionSettings.backShort' | t }}
        </generic-button>
      </footer>
    </main>

    <generic-confirm-modal
      [open]="leaveConfirmOpen()"
      [title]="'courses.common.leaveTitle' | t"
      [message]="'courses.common.leaveBody' | t"
      [confirmLabel]="'courses.common.leaveConfirm' | t"
      [cancelLabel]="'courses.common.keepEditing' | t"
      [destructive]="true"
      (confirmed)="decideLeave(true)"
      (cancelled)="decideLeave(false)"
    />
  `,
  styles: `
    .material-page {
      display: grid;
      gap: 1rem;
      max-width: 56rem;
      margin: 0 auto;
    }
    header h1,
    header p {
      margin: 0;
    }
    header {
      display: grid;
      gap: 0.5rem;
    }
    header p {
      color: var(--tpi-text-secondary);
    }
    footer {
      display: flex;
      justify-content: flex-end;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortMaterialCreatePageComponent implements LeaveConfirmable {
  private readonly contentService = inject(CourseContentService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);

  readonly cohortId = input<string>();
  readonly returnUrl = input<string>();
  readonly uploading = signal(false);
  readonly requestError = signal('');

  /** Set once the person types or picks something; nothing to lose before that. */
  readonly edited = signal(false);
  readonly leaveConfirmOpen = signal(false);
  private leaveDecision: ((leave: boolean) => void) | null = null;
  private published = false;

  publishFile(file: File): void {
    this.publish({ type: 'FILE', title: file.name, file });
  }

  publishExternal(value: ExternalContentFormValue): void {
    const title = value.title.trim();
    if (!title) {
      this.requestError.set(this.i18n.t('courses.sectionSettings.titleRequired'));
      return;
    }
    const urlError = validateExternalUrl(value.externalUrl);
    if (urlError) {
      this.requestError.set(this.i18n.t(urlError, { maxLength: CONTENT_URL_MAX_LENGTH }));
      return;
    }
    this.publish({ type: value.type, title, url: value.externalUrl });
  }

  goBack(): void {
    const returnUrl = safeReturnUrl(this.returnUrl() ?? null);
    const cohortId = this.cohortId();
    void this.router.navigateByUrl(
      returnUrl ?? (cohortId ? `/courses/${cohortId}/general` : '/courses'),
    );
  }

  /** Holds "Volver", the sidebar or Back while something typed was not published yet. */
  canLeave(): boolean | Promise<boolean> {
    if (this.published || !this.edited()) return true;
    this.leaveDecision?.(false);
    this.leaveConfirmOpen.set(true);
    return new Promise(resolve => (this.leaveDecision = resolve));
  }

  decideLeave(leave: boolean): void {
    this.leaveConfirmOpen.set(false);
    this.leaveDecision?.(leave);
    this.leaveDecision = null;
  }

  /** Asks the browser to confirm closing or reloading the tab with unpublished work. */
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.published && this.edited()) event.preventDefault();
  }

  private publish(draft: CourseContentDraft): void {
    const cohortId = this.cohortId();
    if (!cohortId || this.uploading()) return;
    this.uploading.set(true);
    this.requestError.set('');
    this.contentService.publish(cohortId, draft).subscribe({
      next: () => {
        this.published = true;
        this.goBack();
      },
      // The page is the only place that shows the failure (the requests skip the global toast):
      // the translated reason when there is one, the generic text otherwise.
      error: (error: unknown) => {
        this.uploading.set(false);
        this.requestError.set(
          userErrorMessage(
            error,
            this.i18n,
            this.i18n.t('courses.sectionSettings.errors.contentGeneric'),
          ),
        );
      },
    });
  }
}
