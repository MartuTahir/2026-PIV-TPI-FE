import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  booleanAttribute,
  inject,
  input,
  signal,
} from '@angular/core';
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

/**
 * Publishes a material: in a section when the URL names one (`?sectionId=`, the «Añadir contenido →
 * Actividad o recurso» of a section), otherwise at cohort level while a teacher creates a reading in
 * an OWN roadmap.
 */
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
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nPort);

  readonly cohortId = input<string>();
  readonly returnUrl = input<string>();
  /** The Courses section the material is published in; absent for a cohort-level material. */
  readonly sectionId = input<string>();
  /** A roadmap node draft of the section waits for this material (`?nodeDraft=true`). */
  readonly nodeDraft = input(false, { transform: booleanAttribute });
  readonly uploading = signal(false);
  readonly requestError = signal('');
  /** The person left the page; an upload still running finishes without navigating. */
  private left = false;

  constructor() {
    this.destroyRef.onDestroy(() => (this.left = true));
  }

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

  /** «Código HTML» of a section: its own editor writes the page and comes back where it was asked. */
  openHtmlPageEditor(): void {
    const cohortId = this.cohortId();
    const sectionId = this.sectionId();
    if (!cohortId || !sectionId) return;
    void this.router.navigate(
      ['/courses', cohortId, 'general', 'sections', sectionId, 'html-page'],
      { queryParams: { returnUrl: safeReturnUrl(this.returnUrl() ?? null) ?? undefined } },
    );
  }

  private publish(draft: CourseContentDraft): void {
    const cohortId = this.cohortId();
    if (!cohortId || this.uploading()) return;
    this.uploading.set(true);
    this.requestError.set('');
    const sectionId = this.sectionId();
    const publication = sectionId
      ? this.contentService.publish(cohortId, draft, sectionId)
      : this.contentService.publish(cohortId, draft);
    // The upload is a chain (create, send the bytes, confirm). It is not tied to the page: cutting
    // it off when the person leaves would leave the material created and never confirmed.
    publication.subscribe({
      next: () => {
        if (!this.left) this.goBack();
      },
      error: (error: unknown) => {
        if (this.left) return;
        this.uploading.set(false);
        this.requestError.set(contentErrorMessage(error, this.i18n));
      },
    });
  }
}
