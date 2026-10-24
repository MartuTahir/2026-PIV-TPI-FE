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
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericIcon,
  type GenericIconName,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { contentPreviewKindOf } from '../../data-access/content-preview';
import { CourseContent } from '../../data-access/course-content.models';
import { CourseContentService } from '../../data-access/course-content.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { isHtmlPage } from '../../data-access/html-page';
import { SectionsService } from '../../data-access/sections.service';
import {
  contentDetails,
  contentIconName,
  SectionResourceListComponent,
} from '../../ui/section-resource-list/section-resource-list.component';
import {
  RoadmapSectionNodesComponent,
  nodeRequirementsOf,
  type ResourceTarget,
  type SectionResource,
} from '../../../roadmap/embeds';
import { ChallengeAttemptService } from '../../../roadmap/data-access/challenge-attempt/challenge-attempt.service';
import type { Activity } from '../../../roadmap/data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../../roadmap/data-access/roadmap/roadmap.store';
import { NODE_TYPE_LABEL } from '../../../roadmap/ui/labels';

/**
 * Smart section-level resource loader used by the cohort overview. For whoever edits the course,
 * the resources are the reading nodes of the section's roadmap unit, listed with its challenges.
 */
@Component({
  selector: 'app-section-resources-container',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericIcon,
    RoadmapSectionNodesComponent,
    SectionResourceListComponent,
    TPipe,
  ],
  templateUrl: './section-resources-container.component.html',
  styleUrl: './section-resources-container.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionResourcesContainerComponent {
  private readonly contentService = inject(CourseContentService);
  private readonly sectionsService = inject(SectionsService, { optional: true });
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  /** Cohort of the page: its AI switch decides whether a node may use the platform AI. */
  private readonly cohortFacade = inject(CohortContextFacade, { optional: true });

  /** Whether the course has the AI on; absent context keeps it on (the cohort never said no). */
  readonly aiEnabled = computed(() => this.cohortFacade?.cohort()?.aiEnabled !== false);

  readonly courseCohortId = input.required<string>();
  readonly courseSectionId = input.required<string>();
  readonly showCompletion = input(false);
  readonly completionLabel = input('');
  readonly completionDescription = input('');
  readonly completionChecked = input(false);
  readonly completionDisabled = input(false);
  readonly completionRequested = output<void>();

  /** Attempts service: the same entry the 3D world uses, so the student opens the challenge here. */
  private readonly attempts = inject(ChallengeAttemptService);
  /** True while the gate + attempt round-trip is in flight. */
  readonly opening = this.attempts.opening;
  /** A challenge waits while another opens, but its own pending attempt can be re-entered. */
  isChallengeLocked(nodeId: string): boolean {
    return this.attempts.isLocked(nodeId);
  }
  /** Roadmap unit store, provided on the courses route; absent on pages that only read resources. */
  private readonly store = inject(RoadmapStore, { optional: true });

  /** Roadmap unit the section maps to, matched by name (same rule as the editor's node list). */
  readonly unit = computed(() => this.store?.unitOfCourseSection(this.sectionTitle()));

  /** Challenge nodes of the unit, in order: the student's direct entry to each one. */
  readonly challengeNodes = computed<readonly Activity[]>(() =>
    (this.unit()?.activities ?? []).filter(
      node =>
        (node.type === 'theoretical-challenge' || node.type === 'practical-challenge') &&
        !!node.challengeId,
    ),
  );

  /** Completed roadmap nodes do not open a new attempt until the student chooses to repeat them. */
  readonly completedNodeIds = computed(() => this.store?.completedNodeIds() ?? new Set<string>());

  isCompleted(node: Activity): boolean {
    return this.completedNodeIds().has(node.id);
  }

  /** Opens the student's attempt history without starting or resuming an attempt. */
  viewAttempts(): void {
    void this.router.navigate(['/attempts']);
  }

  /**
   * Opens the challenge attempt from the simplified view. The unit travels with the attempt so the
   * attempt screen can offer a way back to that unit in the roadmap.
   * @param node the challenge node tapped
   */
  openChallenge(node: Activity): void {
    const unit = this.unit();
    if (!node.challengeId || !unit) return;
    this.attempts.open({
      courseId: this.courseCohortId(),
      nodeId: node.id,
      challengeId: node.challengeId,
      nodeType: node.type as 'theoretical-challenge' | 'practical-challenge',
      sectionId: unit.id,
      livesPolicy: node.livesPolicy,
    });
  }

  /**
   * Opens the challenge of a node read-only for whoever edits the course, with a way back to this
   * section once the professor leaves the challenge.
   * @param node the challenge node clicked in the roadmap nodes list
   */
  viewChallenge(node: Activity): void {
    if (!node.challengeId) return;
    void this.router.navigate(['/challenges', node.challengeId, 'view'], {
      queryParams: {
        origin: 'course',
        courseCohortId: this.courseCohortId(),
        sectionId: this.courseSectionId(),
        returnUrl: this.router.url,
      },
    });
  }

  challengeIconName(node: Activity): GenericIconName {
    return node.type === 'practical-challenge' ? 'swords' : 'quiz';
  }

  /** Line under the challenge name: kind of challenge, obligatoriedad, and prerequisites (#581). */
  challengeDetails(node: Activity): string {
    this.i18n.lang();
    const parts: string[] = [];
    if (node.type) {
      parts.push(this.i18n.t(NODE_TYPE_LABEL[node.type]));
    }
    if (this.store) {
      const summary = nodeRequirementsOf(node, this.store, this.i18n);
      parts.push(summary.mandatoryLabel);
      parts.push(summary.ruleText);
    }
    return parts.join(' · ');
  }

  /** Map of course content id to formatted obligatoriedad and requirements for reading nodes (#581). */
  readonly resourceRequirements = computed<ReadonlyMap<string, string>>(() => {
    const store = this.store;
    const unit = this.unit();
    if (!store || !unit) return new Map();
    const map = new Map<string, string>();
    const theoryNodes = unit.activities.filter(a => a.type === 'theory');
    for (const content of this.contents()) {
      const node = theoryNodes.find(n =>
        content.type === 'FILE'
          ? n.contentId === content.id
          : (!!content.externalUrl && n.resourceUrl === content.externalUrl) ||
            (!n.contentId && !n.resourceUrl && n.name === content.title),
      );
      if (node) {
        const summary = nodeRequirementsOf(node, store, this.i18n);
        map.set(content.id, summary.formatted);
      }
    }
    return map;
  });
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
      detail: isHtmlPage(content)
        ? this.i18n.t('courses.htmlPage.kind')
        : contentDetails(this.i18n, content),
      url: content.type === 'FILE' ? null : content.externalUrl,
      ...(isHtmlPage(content) ? { htmlPage: true } : {}),
    }));
  });

  private readonly nodes = viewChild(RoadmapSectionNodesComponent);

  /** Opens the editor on a saved page, with its code already loaded. */
  editHtmlPage(contentId: string): void {
    this.openHtmlPageEditor(contentId);
  }

  /**
   * The HTML page editor of the section: a new page for the reading being created (which waits in
   * its draft and links the page on the way back), or a saved page to change.
   */
  private openHtmlPageEditor(contentId?: string): void {
    void this.router.navigate(
      [
        '/courses',
        this.courseCohortId(),
        'general',
        'sections',
        this.courseSectionId(),
        'html-page',
      ],
      { queryParams: { ...(contentId ? { contentId } : {}), returnUrl: this.router.url } },
    );
  }

  /** «Añadir contenido → Desafío»: opens the node dialog of the section's roadmap nodes. */
  addChallenge(): void {
    this.nodes()?.addChallenge();
  }

  /**
   * «Añadir contenido → Actividad o recurso»: opens the node dialog on a new reading. False when
   * the section is not a roadmap unit yet, so the card falls back to the resources page.
   */
  addContent(): boolean {
    return this.nodes()?.addContent() ?? false;
  }

  /**
   * Takes the teacher to make the resource a new reading needs, with the way back to this page,
   * where the node dialog opens again with the draft: the resources of the section to upload a
   * file, or the HTML page editor.
   */
  openSectionResources(target: ResourceTarget = 'file'): void {
    if (target === 'html') {
      this.openHtmlPageEditor();
      return;
    }
    void this.router.navigate(
      [
        '/courses',
        this.courseCohortId(),
        'general',
        'sections',
        this.courseSectionId(),
        'settings',
      ],
      { queryParams: { tab: 'resources', returnUrl: this.router.url } },
    );
  }

  /** Opens the rules of the section's roadmap unit, as its own unit head used to. */
  openUnitRules(): void {
    this.nodes()?.openUnitRules();
  }

  /** Opens a file the roadmap nodes list points at by its content id. */
  /** Material the professor asked to remove, waiting for the confirmation. */
  readonly resourceToRemove = signal<string | null>(null);
  readonly resourceToRemoveTitle = computed(
    () => this.contents().find(item => item.id === this.resourceToRemove())?.title ?? '',
  );

  askRemoveResource(contentId: string): void {
    this.resourceToRemove.set(contentId);
  }

  confirmRemoveResource(): void {
    const contentId = this.resourceToRemove();
    this.resourceToRemove.set(null);
    if (contentId) this.removeResource(contentId);
  }

  /** Deletes a material of the section listed as a pending node (a Courses content). */
  removeResource(contentId: string): void {
    this.contentService.deleteContent(contentId).subscribe({
      next: () => this.contentsResource.reload(),
      error: () => this.fileOpenError.set(this.i18n.t('courses.resources.removeError')),
    });
  }

  openFileById(contentId: string): void {
    const content = this.contents().find(item => item.id === contentId);
    if (content) this.openFile(content);
  }
  readonly fileOpenError = signal('');

  constructor() {
    // Read-only viewers have no course status widget opening the store: open it here so the
    // student sees the unit's challenges too. A no-op when the page already opened this course.
    effect(() => {
      const id = this.courseCohortId();
      untracked(() => this.store?.ensureOpen(id));
    });

    effect(() => {
      const error = this.contentsResource.error();
      if (error instanceof HttpErrorResponse && [403, 404].includes(error.status)) {
        this.sectionsService?.invalidateListingCache();
      }
    });
  }

  /**
   * Opens a file, or a YouTube or Vimeo video, in the viewer page of the course, with the way back
   * to this page. The viewer shows it inside the page when the browser can, and offers the new tab
   * and the download.
   */
  openFile(content: CourseContent): void {
    if (content.type !== 'FILE' && contentPreviewKindOf(content) !== 'video') return;
    // An HTML page is never opened as a raw file: on the app's origin it would run as the user.
    if (isHtmlPage(content)) {
      void this.router.navigate(
        ['/courses', this.courseCohortId(), 'general', 'pages', content.id],
        { queryParams: { sectionId: content.courseSectionId ?? undefined } },
      );
      return;
    }
    void this.router.navigate(['/courses', this.courseCohortId(), 'files', content.id], {
      queryParams: { sectionId: content.courseSectionId ?? undefined, returnUrl: this.router.url },
    });
  }
}
