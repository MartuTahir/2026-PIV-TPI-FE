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
  untracked,
  viewChild,
} from '@angular/core';

import { finalize } from 'rxjs';

import { GenericButton, GenericCallout, GenericIcon, type GenericIconName } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { CourseContent } from '../../data-access/course-content.models';
import { CourseContentService } from '../../data-access/course-content.service';
import { SectionsService } from '../../data-access/sections.service';
import {
  contentDetails,
  contentIconName,
  SectionResourceListComponent,
} from '../../ui/section-resource-list/section-resource-list.component';
import { RoadmapSectionNodesComponent, type SectionResource } from '../../../roadmap/embeds';
import { ChallengeAttemptService } from '../../../roadmap/data-access/challenge-attempt/challenge-attempt.service';
import {
  XP_BY_DIFFICULTY,
  type Activity,
} from '../../../roadmap/data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../../roadmap/data-access/roadmap/roadmap.store';
import { DIFFICULTY_LABEL, NODE_TYPE_LABEL } from '../../../roadmap/ui/labels';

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
    GenericIcon,
    RoadmapSectionNodesComponent,
    SectionResourceListComponent,
    TPipe,
  ],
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
        (removeResource)="removeResource($event)"
      />
    } @else {
      @if (challengeNodes().length) {
        <ul class="challenge-list">
          @for (node of challengeNodes(); track node.id) {
            <li>
              <span class="node-icon" aria-hidden="true">
                <generic-icon [name]="challengeIconName(node)" [size]="20" />
              </span>
              <span class="node-copy">
                <generic-button
                  class="node-title-link"
                  variant="link"
                  size="sm"
                  [disabled]="opening()"
                  (click)="openChallenge(node)"
                >
                  {{ node.name }}
                </generic-button>
                @if (challengeDetails(node); as details) {
                  <span class="node-details">{{ details }}</span>
                }
              </span>
            </li>
          }
        </ul>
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
    }
  `,
  styles: `
    .resource-error {
      margin-top: 1rem;
    }
    .resource-error p {
      margin: 0;
    }
    .challenge-list {
      display: grid;
      gap: var(--space-2);
      margin: 0 0 0.75rem;
      padding: 0;
      list-style: none;
    }
    .challenge-list li {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      gap: var(--space-3);
      padding: 0.65rem 0.75rem;
      border: 1px solid var(--tpi-border);
      border-radius: 8px;
      background: var(--tpi-surface);
    }
    .node-icon {
      display: grid;
      place-items: center;
      color: var(--tpi-primary);
    }
    .node-copy {
      display: grid;
      min-width: 0;
      gap: 0.15rem;
    }
    .node-title-link {
      display: inline-flex;
      max-width: 100%;
      overflow: hidden;
      color: var(--tpi-primary);
      font-weight: 700;
      text-decoration: underline;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .node-details {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-micro);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionResourcesContainerComponent {
  private readonly document = inject(DOCUMENT);
  private readonly contentService = inject(CourseContentService);
  private readonly sectionsService = inject(SectionsService, { optional: true });
  private readonly i18n = inject(I18nPort);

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
  /** Roadmap unit store, provided on the courses route; absent on pages that only read resources. */
  private readonly store = inject(RoadmapStore, { optional: true });

  /** Roadmap unit the section maps to, matched by name (same rule as the editor's node list). */
  private readonly unit = computed(() => this.store?.unitOfCourseSection(this.sectionTitle()));

  /** Challenge nodes of the unit, in order: the student's direct entry to each one. */
  readonly challengeNodes = computed<readonly Activity[]>(() =>
    (this.unit()?.activities ?? []).filter(
      node =>
        (node.type === 'theoretical-challenge' || node.type === 'practical-challenge') &&
        !!node.challengeId,
    ),
  );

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

  challengeIconName(node: Activity): GenericIconName {
    return node.type === 'practical-challenge' ? 'swords' : 'quiz';
  }

  challengeDetails(node: Activity): string {
    this.i18n.lang();
    const parts: string[] = [];
    parts.push(this.i18n.t(NODE_TYPE_LABEL[node.type]));
    if (node.difficulty) {
      parts.push(
        this.i18n.t('courseBuilder.xp', {
          label: DIFFICULTY_LABEL[node.difficulty],
          xp: XP_BY_DIFFICULTY[node.difficulty],
        }),
      );
    }
    return parts.join(' · ');
  }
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

  /** Opens the rules of the section's roadmap unit, as its own unit head used to. */
  openUnitRules(): void {
    this.nodes()?.openUnitRules();
  }

  /** Opens a file the roadmap nodes list points at by its content id. */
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
  readonly openingContentId = signal<string | null>(null);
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
