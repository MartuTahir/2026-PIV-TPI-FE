import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import { finalize } from 'rxjs';

import { GenericCallout } from '@2026-p4-fe/ui';

import { CourseContent } from '../../data-access/course-content.models';
import { CourseContentService } from '../../data-access/course-content.service';
import { SectionResourceListComponent } from '../../ui/section-resource-list/section-resource-list.component';

import { TPipe } from '../../../../core/i18n';
/** Smart section-level resource loader used by the cohort overview. */
@Component({
  selector: 'app-section-resources-container',
  standalone: true,
  imports: [TPipe, GenericCallout, SectionResourceListComponent],
  template: `
    @if (fileOpenError()) {
      <div class="resource-error">
        <generic-callout
          tone="danger"
          [title]="'courses.sectionResourcesContainer.noSePudoAbrirEl' | t"
        >
          <p>{{ fileOpenError() }}</p>
        </generic-callout>
      </div>
    }
    <app-section-resource-list
      [contents]="contents()"
      [isLoading]="contentsResource.isLoading()"
      [openingContentId]="openingContentId()"
      (openFileRequested)="openFile($event)"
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

  readonly courseCohortId = input.required<string>();
  readonly courseSectionId = input.required<string>();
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
