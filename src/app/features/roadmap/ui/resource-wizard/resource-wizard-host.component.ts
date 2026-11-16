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
import { Observable, finalize, map, of, switchMap, tap, throwError } from 'rxjs';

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
import { ResourceWizardComponent } from './resource-wizard.component';
import {
  availabilityWindow,
  type ResourceDraft,
  type WizardPanelRow,
  type WizardSubmission,
} from './resource-wizard.state';

/** A resource already published by a try of the alta; a retry reuses it instead of uploading it again. */
interface PublishedResource {
  readonly key: string;
  readonly contentId: string;
  readonly resourceUrl: string | undefined;
}

/**
 * The wizard of one resource, with what it needs to exist: it publishes the content in Courses (the
 * same services the course editor uses), then creates the reading node at the end of the unit with
 * its availability and its requirement. Covers the screen, the errors and the retry.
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

  /** Unit the resource goes into. */
  readonly unitId = input.required<string>();
  /** Courses section the files and pages are published in; empty for a unit of its own roadmap. */
  readonly courseSectionId = input('');
  /** The rows of the unit as the list shows them, before the new resource. */
  readonly unitRows = input<readonly WizardPanelRow[]>([]);

  /** The resource was added: the parent reloads its list and closes the wizard. */
  readonly finished = output<void>();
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
  protected readonly leaveConfirmation = signal(false);

  /** The content of the last try, kept while its node is not created: the retry does not upload it again. */
  private published: PublishedResource | null = null;

  protected onSubmitted(submission: WizardSubmission): void {
    if (this.busy()) return;
    const cohortId = this.store.courseCohortId();
    const unit = this.unit();
    if (!cohortId || !unit) {
      this.errorMessage.set(this.i18n.t('resourceWizard.errors.courseNotLoaded'));
      return;
    }
    this.busy.set(true);
    this.errorMessage.set('');
    const sectionId = this.courseSectionId() || undefined;
    const key = fingerprintOf(submission.draft);
    const reuse = this.published?.key === key ? this.published : null;
    if (!reuse) this.discardPublished();

    const content$: Observable<PublishedResource> = reuse
      ? of(reuse)
      : this.publish(cohortId, submission.draft, sectionId, key).pipe(
          tap(published => (this.published = published)),
        );
    content$
      .pipe(
        switchMap(published => this.addNode(unit.id, submission, published)),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: () => {
          this.published = null;
          this.toast.show(
            'success',
            this.i18n.t('resourceWizard.added', { unit: this.unitTitle() }),
            undefined,
            3000,
          );
          this.finished.emit();
        },
        error: (error: unknown) => {
          const nodeFailed = this.published !== null;
          const reason = this.store.failureMessage(
            error,
            this.i18n.t('resourceWizard.errors.unknownReason'),
          );
          this.errorMessage.set(
            this.i18n.t(
              nodeFailed
                ? 'resourceWizard.errors.nodeFailed'
                : 'resourceWizard.errors.contentFailed',
              { reason },
            ),
          );
        },
      });
  }

  /** Close: with something written, the teacher confirms first. */
  protected requestClose(): void {
    if (this.busy()) return;
    if (this.hasWritten() || this.published) {
      this.leaveConfirmation.set(true);
      return;
    }
    this.closed.emit();
  }

  protected confirmLeave(): void {
    this.leaveConfirmation.set(false);
    this.discardPublished();
    this.closed.emit();
  }

  /** Puts the content in Courses the way the course editor does, by kind. */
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
    submission: WizardSubmission,
    published: PublishedResource,
  ): Observable<void> {
    return new Observable<void>(subscriber => {
      const unit = this.store.sectionById(unitId);
      if (!unit) {
        subscriber.error(new Error('unit missing'));
        return;
      }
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

  /** Deletes the content of a try that is not going to be used; a failure leaves it as it is. */
  private discardPublished(): void {
    const published = this.published;
    this.published = null;
    if (!published) return;
    this.contents.deleteContent(published.contentId, { quiet: true }).subscribe({
      error: () => undefined,
    });
  }

  private hasWritten(): boolean {
    const draft = this.wizard()?.state.draft();
    if (!draft) return false;
    return !!(
      draft.kind !== null ||
      draft.title.trim() ||
      draft.description.trim() ||
      draft.file !== null ||
      draft.linkUrl.trim() ||
      draft.videoUrl.trim() ||
      draft.markdown.trim() ||
      draft.html.trim()
    );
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
