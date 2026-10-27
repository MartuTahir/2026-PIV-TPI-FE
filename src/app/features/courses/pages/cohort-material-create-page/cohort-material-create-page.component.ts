import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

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
  imports: [GenericButton, GenericCallout, SectionResourcesEditorComponent, TPipe],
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
export class CohortMaterialCreatePageComponent {
  private readonly contentService = inject(CourseContentService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);

  readonly cohortId = input<string>();
  readonly returnUrl = input<string>();
  readonly uploading = signal(false);
  readonly requestError = signal('');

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

  private publish(draft: CourseContentDraft): void {
    const cohortId = this.cohortId();
    if (!cohortId || this.uploading()) return;
    this.uploading.set(true);
    this.requestError.set('');
    this.contentService.publish(cohortId, draft).subscribe({
      next: () => this.goBack(),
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
