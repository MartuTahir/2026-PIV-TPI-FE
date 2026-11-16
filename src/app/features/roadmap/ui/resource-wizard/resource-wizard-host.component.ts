import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { GenericConfirmModal } from '@2026-p4-fe/ui';
import {
  Observable,
  catchError,
  concatMap,
  finalize,
  from,
  map,
  of,
  switchMap,
  tap,
  throwError,
  toArray,
} from 'rxjs';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { cleanRichHtml } from '../../../../core/ui/html-sanitize/html-sanitize';
import { ToastService } from '../../../../core/services/toast.service';
import { CourseContentService } from '../../../courses/data-access/course-content.service';
import { CourseHtmlPageService } from '../../../courses/data-access/course-html-page.service';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import {
  previousPrerequisiteOf,
  readingNodeFor,
  requirementGroupsOf,
  requirementRuleOf,
} from './resource-wizard.creation';
import type {
  BatchItemSubmission,
  ResourceUploadPort,
  UploadedFile,
} from './resource-wizard.batch';
import { ResourceWizardComponent } from './resource-wizard.component';
import {
  availabilityWindow,
  type ResourceDraft,
  type WizardPanelRow,
} from './resource-wizard.state';
import { uploadResourceFile } from './resource-wizard.upload';

/** A resource already published by a try of the alta; a retry reuses it instead of publishing it again. */
interface PublishedResource {
  readonly key: string;
  readonly contentId: string;
  readonly resourceUrl: string | undefined;
}

/** The content of a resource is in Courses; the reading node of the unit failed. */
class NodeStageError extends Error {
  constructor(readonly original: unknown) {
    super('node stage failed');
  }
}

/** What happened to one resource of the batch in this try. */
interface ItemResult {
  readonly item: BatchItemSubmission;
  readonly failed: boolean;
  readonly error: unknown;
}

/**
 * The wizard of the resources of a unit, with what they need to exist. For each resource in order,
 * it puts the content in Courses (the same services the course editor uses; a file is already there
 * when the wizard uploaded it) and then creates its reading node at the end of the unit, with its
 * availability and its requirement. A failure does not stop the rest: the created resources leave
 * the list, and the failed ones stay with their message to be tried again.
 */
@Component({
  selector: 'app-resource-wizard-host',
  imports: [GenericConfirmModal, ResourceWizardComponent, TPipe],
  templateUrl: './resource-wizard-host.component.html',
  styleUrl: './resource-wizard-host.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResourceWizardHostComponent {
  private readonly store = inject(RoadmapStore);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly contents = inject(CourseContentService);
  private readonly htmlPages = inject(CourseHtmlPageService);

  /** Unit the resources go into. */
  readonly unitId = input.required<string>();
  /** Courses section the files and pages are published in; empty for a unit of its own roadmap. */
  readonly courseSectionId = input('');
  /** The rows of the unit as the list shows them, before the new resources. */
  readonly unitRows = input<readonly WizardPanelRow[]>([]);

  /** Every resource was added: the parent reloads its list and closes the wizard. */
  readonly finished = output<void>();
  /** Some resources were added and others failed: the parent reloads its list and the wizard stays. */
  readonly progressed = output<void>();
  /** The wizard is closed without adding anything. */
  readonly closed = output<void>();

  private readonly wizard = viewChild(ResourceWizardComponent);

  protected readonly unit = computed(() => this.store.sectionById(this.unitId()));
  protected readonly unitTitle = computed(() => this.unit()?.name ?? '');
  protected readonly previousTitle = computed(() => {
    const unit = this.unit();
    return unit ? (previousPrerequisiteOf(unit)?.name ?? null) : null;
  });
  protected readonly requirementGroups = computed(() => {
    this.i18n.lang();
    return requirementGroupsOf(
      this.store.sections(),
      this.unitId(),
      this.i18n.t('resourceWizard.requirements.laterUnit'),
    );
  });

  protected readonly busy = signal(false);
  protected readonly errorMessage = signal('');
  /** The reason each failed resource gave, by its id; the list marks them. */
  protected readonly itemErrors = signal<Record<number, string>>({});
  protected readonly leaveConfirmation = signal(false);

  /** Uploads of the wizard: they start on pick, in Courses, with the course the alta belongs to. */
  protected readonly uploadPort: ResourceUploadPort = {
    start: (file, title) => {
      const cohortId = this.store.courseCohortId();
      if (!cohortId)
        return throwError(() => new Error(this.i18n.t('resourceWizard.errors.courseNotLoaded')));
      return uploadResourceFile(
        this.contents,
        cohortId,
        this.courseSectionId() || undefined,
        file,
        title,
      );
    },
    discard: contentId => {
      this.contents.deleteContent(contentId, { quiet: true }).subscribe({ error: () => undefined });
    },
    describe: error =>
      this.store.failureMessage(error, this.i18n.t('resourceWizard.errors.unknownReason')),
  };

  /** Content published by a try whose node failed, by resource id: the retry reuses it. */
  private readonly published = new Map<number, PublishedResource>();

  /**
   * Adds the resources of the batch, one by one and in order. Each one is created after the one
   * before it, so the requirement «seguir el orden» chains to the one just added.
   */
  protected onSubmitted(items: readonly BatchItemSubmission[]): void {
    if (this.busy()) return;
    const cohortId = this.store.courseCohortId();
    const unit = this.unit();
    if (!cohortId || !unit) {
      this.errorMessage.set(this.i18n.t('resourceWizard.errors.courseNotLoaded'));
      return;
    }
    this.busy.set(true);
    this.errorMessage.set('');
    this.itemErrors.set({});
    const sectionId = this.courseSectionId() || undefined;
    const total = items.length;
    let created = 0;

    from(items)
      .pipe(
        concatMap(item =>
          this.addItem(unit.id, cohortId, sectionId, item).pipe(
            tap(() => {
              created++;
              this.published.delete(item.id);
              this.wizard()?.forget([item.id]);
            }),
            map((): ItemResult => ({ item, failed: false, error: undefined })),
            catchError((error: unknown) => of<ItemResult>({ item, failed: true, error })),
          ),
        ),
        toArray(),
        finalize(() => this.busy.set(false)),
      )
      .subscribe(results => this.settle(results, created, total));
  }

  /** Ends an alta: all added, or the failed ones named with their reason, to try again. */
  private settle(results: readonly ItemResult[], created: number, total: number): void {
    const failed = results.filter(result => result.failed);
    if (failed.length === 0) {
      this.published.clear();
      const unit = this.unitTitle();
      this.toast.show(
        'success',
        total === 1
          ? this.i18n.t('resourceWizard.added', { unit })
          : this.i18n.t('resourceWizard.addedMany', { count: total, unit }),
        undefined,
        3000,
      );
      this.finished.emit();
      return;
    }
    const messages: Record<number, string> = {};
    const lines: string[] = [];
    if (created > 0) {
      lines.push(this.i18n.t('resourceWizard.errors.partialDone', { created, total }));
    }
    for (const { item, error } of failed) {
      const message = this.messageOf(error);
      messages[item.id] = message;
      lines.push(
        `${this.i18n.t('resourceWizard.errors.itemFailed', { name: item.draft.title.trim() })} ${message}`,
      );
    }
    this.itemErrors.set(messages);
    this.errorMessage.set(lines.join(' '));
    if (created > 0) this.progressed.emit();
  }

  /** What one failure says: the node failed (the content is there) or the content did not get in. */
  private messageOf(error: unknown): string {
    const nodeFailed = error instanceof NodeStageError;
    const cause = nodeFailed ? error.original : error;
    const reason = this.store.failureMessage(
      cause,
      this.i18n.t('resourceWizard.errors.unknownReason'),
    );
    return this.i18n.t(
      nodeFailed ? 'resourceWizard.errors.nodeFailed' : 'resourceWizard.errors.contentFailed',
      { reason },
    );
  }

  /** Close: with something written, the teacher confirms first. */
  protected requestClose(): void {
    if (this.busy()) return;
    if (this.wizard()?.hasWritten() || this.published.size > 0) {
      this.leaveConfirmation.set(true);
      return;
    }
    this.closed.emit();
  }

  protected confirmLeave(): void {
    this.leaveConfirmation.set(false);
    this.wizard()?.discardUploads();
    for (const id of [...this.published.keys()]) this.discardPublished(id);
    this.closed.emit();
  }

  /** One resource: its content (uploaded, or published now), then its node. */
  private addItem(
    unitId: string,
    cohortId: string,
    sectionId: string | undefined,
    item: BatchItemSubmission,
  ): Observable<void> {
    const key = fingerprintOf(item.draft);
    const cached = this.published.get(item.id);
    const reuse = cached?.key === key ? cached : null;
    if (cached && !reuse) this.discardPublished(item.id);

    let content$: Observable<PublishedResource>;
    if (reuse) {
      content$ = of(reuse);
    } else if (item.file) {
      content$ = this.uploadedContent(item, item.file);
    } else {
      content$ = this.publish(cohortId, item.draft, sectionId, key).pipe(
        tap(published => this.published.set(item.id, published)),
      );
    }
    return content$.pipe(
      switchMap(published =>
        this.addNode(unitId, item, published).pipe(
          catchError((error: unknown) => throwError(() => new NodeStageError(error))),
        ),
      ),
    );
  }

  /**
   * A file the wizard uploaded is already in Courses. When the teacher renamed the resource after the
   * upload, the content takes the new title too (it needs the revision it was created with).
   */
  private uploadedContent(
    item: BatchItemSubmission,
    file: UploadedFile,
  ): Observable<PublishedResource> {
    const published: PublishedResource = {
      key: fingerprintOf(item.draft),
      contentId: file.contentId,
      resourceUrl: undefined,
    };
    const title = item.draft.title.trim();
    if (title === file.title || file.rowVersion === undefined) return of(published);
    return this.contents
      .updateContent(file.contentId, { title }, file.rowVersion)
      .pipe(map(() => published));
  }

  /** Puts a resource the wizard did not upload in Courses, the way the course editor does, by kind. */
  private publish(
    cohortId: string,
    draft: ResourceDraft,
    sectionId: string | undefined,
    key: string,
  ): Observable<PublishedResource> {
    const title = draft.title.trim();
    const done = (contentId: string, resourceUrl?: string): PublishedResource => ({
      key,
      contentId,
      resourceUrl,
    });
    switch (draft.kind) {
      case 'file': {
        if (!draft.file) return throwError(() => new Error('missing file'));
        const file = draft.file;
        return this.contents
          .publish(cohortId, { type: 'FILE', title, file }, sectionId)
          .pipe(map(content => done(content.id)));
      }
      case 'link': {
        const url = draft.linkUrl.trim();
        return this.contents
          .publish(cohortId, { type: 'LINK', title, url }, sectionId)
          .pipe(map(content => done(content.id, url)));
      }
      case 'video': {
        const url = draft.videoUrl.trim();
        return this.contents
          .publish(cohortId, { type: 'VIDEO_EXTERNAL', title, url }, sectionId)
          .pipe(map(content => done(content.id, url)));
      }
      case 'text': {
        if (draft.textFormat === 'html') {
          // The page is sanitized before it is saved, as the preview shows it.
          return this.htmlPages
            .publish(cohortId, sectionId, title, cleanRichHtml(draft.html))
            .pipe(map(content => done(content.id)));
        }
        const file = new File([draft.markdown], `${title}.md`, { type: 'text/markdown' });
        return this.contents
          .publish(cohortId, { type: 'FILE', title, file }, sectionId)
          .pipe(map(content => done(content.id)));
      }
      default:
        return throwError(() => new Error('missing kind'));
    }
  }

  /** The reading node of the resource at the end of its unit, with its window and its requirement. */
  private addNode(
    unitId: string,
    submission: BatchItemSubmission,
    published: PublishedResource,
  ): Observable<void> {
    return new Observable<void>(subscriber => {
      const unit = this.store.sectionById(unitId);
      if (!unit) {
        subscriber.error(new Error('unit missing'));
        return;
      }
      // «Seguir el orden» requires the last resource of the unit at this moment: the one just added.
      const rule = requirementRuleOf(submission.requirement, previousPrerequisiteOf(unit));
      const node = readingNodeFor({
        title: submission.draft.title.trim(),
        description: submission.draft.description,
        contentId: published.contentId,
        resourceUrl: published.resourceUrl,
        window: availabilityWindow(submission.availability),
      });
      this.store.addActivityAt(
        unitId,
        node,
        '__end',
        created => {
          if (!created) {
            subscriber.error(new Error('node not created'));
            return;
          }
          subscriber.next();
          subscriber.complete();
        },
        error => subscriber.error(error),
        rule,
        { silent: true, awaitReload: true },
      );
    });
  }

  /** Deletes the content a try published and will not use; a failure leaves it as it is. */
  private discardPublished(id: number): void {
    const published = this.published.get(id);
    this.published.delete(id);
    if (!published) return;
    this.contents.deleteContent(published.contentId, { quiet: true }).subscribe({
      error: () => undefined,
    });
  }
}

/** What makes two drafts publish the same content: the kind, the title and what the kind carries. */
function fingerprintOf(draft: ResourceDraft): string {
  return [
    draft.kind,
    draft.title.trim(),
    draft.linkUrl.trim(),
    draft.videoUrl.trim(),
    draft.file?.name ?? '',
    draft.file?.size ?? 0,
    draft.textFormat,
    draft.textFormat === 'html' ? draft.html : draft.markdown,
  ].join('\u0001');
}
