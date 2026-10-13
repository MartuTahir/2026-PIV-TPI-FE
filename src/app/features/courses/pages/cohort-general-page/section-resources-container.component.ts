import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

import { finalize } from 'rxjs';

import { GenericCallout } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { CourseContent } from '../../data-access/course-content.models';
import { CourseContentService } from '../../data-access/course-content.service';
import {
  contentDetails,
  contentIconName,
  SectionResourceListComponent,
} from '../../ui/section-resource-list/section-resource-list.component';
import { RoadmapSectionNodesComponent, type SectionResource } from '../../../roadmap/embeds';

/**
 * Smart section-level resource loader used by the cohort overview. For whoever edits the course,
 * the resources are the reading nodes of the section's roadmap unit, listed with its challenges.
 */
@Component({
  selector: 'app-section-resources-container',
  standalone: true,
  imports: [GenericCallout, RoadmapSectionNodesComponent, SectionResourceListComponent, TPipe],
  template: `
    @if (fileOpenError()) {
      <div class="resource-error">
        <generic-callout tone="danger" [title]="'courses.resources.openErrorTitle' | t">
          <p>{{ fileOpenError() }}</p>
        </generic-callout>
      </div>
    }
    @if (editNodes()) {
      <!-- Whoever edits the course sees the resources as the reading nodes of the roadmap. -->
      <app-roadmap-section-nodes
        [sectionTitle]="sectionTitle()"
        [resources]="resources()"
        (openResource)="openFileById($event)"
      />
    } @else {
      <app-section-resource-list
        [contents]="contents()"
        [isLoading]="contentsResource.isLoading()"
        [openingContentId]="openingContentId()"
        (openFileRequested)="openFile($event)"
      />
    }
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
  private readonly i18n = inject(I18nPort);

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

  /** Whether the section is edited: its resources are then listed as roadmap nodes. */
  readonly editNodes = input(false);
  /** Title of the section, which names its roadmap unit. */
  readonly sectionTitle = input('');

  /** The ready resources as the roadmap nodes list shows them. */
  readonly resources = computed<SectionResource[]>(() => {
    this.i18n.lang();
    return this.contents().map(content => ({
      id: content.id,
      title: content.title,
      kind: content.type === 'FILE' ? 'FILE' : content.type === 'LINK' ? 'LINK' : 'VIDEO',
      icon: contentIconName(content),
      detail: contentDetails(this.i18n, content),
      url: content.type === 'FILE' ? null : content.externalUrl,
    }));
  });

  private readonly nodes = viewChild(RoadmapSectionNodesComponent);

  /** «Añadir contenido → Desafío»: opens the node dialog of the section's roadmap nodes. */
  addChallenge(): void {
    this.nodes()?.addChallenge();
  }

  /** Opens a file the roadmap nodes list points at by its content id. */
  openFileById(contentId: string): void {
    const content = this.contents().find(item => item.id === contentId);
    if (content) this.openFile(content);
  }
  readonly openingContentId = signal<string | null>(null);
  readonly fileOpenError = signal('');

  openFile(content: CourseContent): void {
    if (content.type !== 'FILE' || this.openingContentId()) return;
    const popup = this.document.defaultView?.open('', '_blank');
    if (!popup) {
      this.fileOpenError.set(this.i18n.t('courses.resources.popupBlocked'));
      return;
    }
    popup.opener = null;
    popup.document.title = this.i18n.t('courses.resources.opening');
    this.fileOpenError.set('');
    this.openingContentId.set(content.id);
    this.contentService
      .getDownloadUrl(content.id, true)
      .pipe(finalize(() => this.openingContentId.set(null)))
      .subscribe({
        next: download => popup.location.replace(download.url),
        error: () => {
          popup.close();
          this.fileOpenError.set(this.i18n.t('courses.resources.accessError'));
        },
      });
  }
}
