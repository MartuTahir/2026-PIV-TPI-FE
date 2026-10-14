import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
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

import { finalize } from 'rxjs';

import { GenericCallout } from '@2026-p4-fe/ui';

import { CourseContent } from '../../data-access/course-content.models';
import { CourseContentService } from '../../data-access/course-content.service';
import { SectionsService } from '../../data-access/sections.service';
import { SectionResourceListComponent } from '../../ui/section-resource-list/section-resource-list.component';

/** Smart section-level resource loader used by the cohort overview. */
@Component({
  selector: 'app-section-resources-container',
  standalone: true,
  imports: [GenericCallout, SectionResourceListComponent],
  template: `
    @if (fileOpenError()) {
      <div class="resource-error">
        <generic-callout tone="danger" title="No se pudo abrir el archivo">
          <p>{{ fileOpenError() }}</p>
        </generic-callout>
      </div>
    }
    <app-section-resource-list
      [contents]="contents()"
      [isLoading]="contentsResource.isLoading()"
      [openingContentId]="openingContentId()"
      [showCompletion]="showCompletion()"
      [completionLabel]="completionLabel()"
      [completionDescription]="completionDescription()"
      [completionChecked]="completionChecked()"
      [completionDisabled]="completionDisabled()"
      (openFileRequested)="openFile($event)"
      (completionRequested)="completionRequested.emit()"
    />
  `,
  styles: `
    .resource-error {
      margin-top: 1rem;
    }
    .resource-error p {
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionResourcesContainerComponent {
  private readonly document = inject(DOCUMENT);
  private readonly contentService = inject(CourseContentService);
  private readonly sectionsService = inject(SectionsService, { optional: true });

  readonly courseCohortId = input.required<string>();
  readonly courseSectionId = input.required<string>();
  readonly showCompletion = input(false);
  readonly completionLabel = input('');
  readonly completionDescription = input('');
  readonly completionChecked = input(false);
  readonly completionDisabled = input(false);
  readonly completionRequested = output<void>();
  readonly contentsResource = this.contentService.listSectionContents(
    () => this.courseCohortId(),
    () => this.courseSectionId(),
  );
  readonly contents = computed<readonly CourseContent[]>(() => {
    const contents = this.contentsResource.error() ? [] : (this.contentsResource.value() ?? []);
    return contents.filter(content => content.status === 'READY');
  });
  readonly openingContentId = signal<string | null>(null);
  readonly fileOpenError = signal('');

  constructor() {
    effect(() => {
      const error = this.contentsResource.error();
      if (error instanceof HttpErrorResponse && (error.status === 403 || error.status === 404)) {
        this.sectionsService?.invalidateListingCache();
      }
    });
  }

  openFile(content: CourseContent): void {
    if (content.type !== 'FILE' || this.openingContentId()) return;
    const popup = this.document.defaultView?.open('', '_blank');
    if (!popup) {
      this.fileOpenError.set(
        'El navegador bloqueó la nueva pestaña. Habilitá las ventanas emergentes e intentá nuevamente.',
      );
      return;
    }
    popup.opener = null;
    popup.document.title = 'Abriendo archivo...';
    this.fileOpenError.set('');
    this.openingContentId.set(content.id);
    this.contentService
      .getDownloadUrl(content.id, true)
      .pipe(finalize(() => this.openingContentId.set(null)))
      .subscribe({
        next: download => popup.location.replace(download.url),
        error: () => {
          popup.close();
          this.fileOpenError.set(
            'No pudimos generar el acceso al archivo. Volvé a intentarlo en unos segundos.',
          );
        },
      });
  }
}
