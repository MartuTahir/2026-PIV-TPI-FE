import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { safeReturnUrl } from '../../../../core/utils/safe-return-url';
import { contentErrorMessage } from '../../data-access/course-content-error';
import { CourseContentService } from '../../data-access/course-content.service';
import {
  CONTENT_URL_MAX_LENGTH,
  type CourseContentDraft,
  validateExternalUrl,
} from '../../data-access/course-content.models';
import { resolveExternalContent } from '../../data-access/youtube-url';
import {
  type ExternalContentFormValue,
  SectionResourcesEditorComponent,
} from '../../ui/section-resources-editor/section-resources-editor.component';

/** Publishes a cohort-level material while a teacher creates a reading in an OWN roadmap. */
@Component({
  selector: 'app-cohort-material-create-page',
  standalone: true,
  imports: [GenericButton, GenericCallout, SectionResourcesEditorComponent, TPipe],
  templateUrl: './cohort-material-create-page.component.html',
  styleUrl: './cohort-material-create-page.component.css',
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
    const resolution = resolveExternalContent(value.type, value.externalUrl);
    if (resolution.kind === 'blocked') {
      this.requestError.set(this.i18n.t('courses.content.youtube.notAVideoBody'));
      return;
    }
    this.publish({ type: resolution.type, title, url: resolution.url });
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
      error: (error: unknown) => {
        this.uploading.set(false);
        this.requestError.set(contentErrorMessage(error, this.i18n));
      },
    });
  }
}
