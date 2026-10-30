import {
  CdkDrag,
  CdkDragDrop,
  CdkDragPlaceholder,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { Observable, catchError, finalize, forkJoin, map, of } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericDrawer,
  GenericEmptyState,
  GenericIcon,
  GenericIconButton,
  GenericMenuItem,
  GenericSelect,
  type GenericSelectOption,
  GenericSpinner,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { LoggerService } from '../../../../core/logger/logger.service';
import { StudentCourseOverview } from '../../data-access/student-course-overview.service';
import { CourseSideBlocksComponent } from '../../ui/course-side-blocks/course-side-blocks.component';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import { CourseContentService } from '../../data-access/course-content.service';
import { countReadyResourcesBySection } from '../../data-access/section-resource-counts';
import {
  courseCodeMessage,
  errorStatus,
  userErrorMessage,
} from '../../data-access/http-error.utils';
import {
  RestrictionCondition,
  SectionRestrictionConfiguration,
} from '../../data-access/course-section.models';
import {
  CreateSectionRequest,
  DEFAULT_SECTION_SETTINGS_RESPONSE,
  SECTIONS_PAGE_SIZE,
  SectionBlockedBy,
  SectionResponse,
  UpdateSectionRequest,
} from '../../data-access/section.models';
import { SectionRestrictionsService } from '../../data-access/section-restrictions.service';
import { SectionsService } from '../../data-access/sections.service';
import { RepositorySelectionPageComponent } from '../repository-selection-page/repository-selection-page.component';
import { SectionEditorDrawerComponent } from './section-editor-drawer.component';
import { SectionDeleteConfirmModalComponent } from '../../ui/section-delete-confirm-modal/section-delete-confirm-modal.component';
import {
  SectionFormModalComponent,
  SectionFormValue,
} from '../../ui/section-form-modal/section-form-modal.component';
import {
  roadmapsVisibleToGroup,
  type CourseRoadmap,
} from '../../../roadmap/data-access/course-roadmaps/course-roadmaps.models';
import { CourseRoadmapsService } from '../../../roadmap/data-access/course-roadmaps/course-roadmaps.service';
import { rankingRoadmapSelection } from '../../../roadmap/data-access/course-roadmaps/roadmap-selection';
import { RoadmapCourseStatusComponent } from '../../../roadmap/embeds';
import { ChallengePoolStore } from '../../../roadmap/data-access/challenge-pool/challenge-pool.store';
import { RoadmapStore } from '../../../roadmap/data-access/roadmap/roadmap.store';
import type {
  MaterialChoices,
  Section as RoadmapSection,
} from '../../../roadmap/data-access/roadmap/roadmap.models';
import {
  NodeCreationWizardComponent,
  type NodeWizardResult,
  type SectionWizardResult,
} from '../../../roadmap/ui/node-creation-wizard/node-creation-wizard.component';
import { formatIsoDay } from '../../../../core/format';
import { COURSES_HELP_TOPICS } from '../../help-topics';
import { CourseTabHeaderComponent } from '../../../../shared/ui/course-tab-header/course-tab-header.component';
import { sectionLockState } from '../../../roadmap/domain/unlock-rules';
import { GeneralSectionCardComponent } from './general-section-card.component';

/** Translated message per status; the backend text is never shown, it can carry technical ids. */
function requestErrorMessage(error: unknown, fallback: string, i18n: I18nPort): string {
  const specific = courseCodeMessage(error, i18n);
  if (specific) return specific;
  const status = errorStatus(error);
  if (status === 403) return i18n.t('courses.sectionErrors.forbidden');
  if (status === 404) return i18n.t('courses.sectionErrors.notFound');
  if (status === 409) return i18n.t('courses.sectionErrors.conflict');
  if (status === 428) return i18n.t('courses.sectionErrors.missingVersion');
  return userErrorMessage(error, i18n, i18n.t(fallback));
}

function errorCode(error: unknown): string | undefined {
  return typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
    ? error.code
    : undefined;
}

/** Professor & Student overview with rich course details, gamification HUD, tutors, and section contents. */
const BLOCKS_OPEN_KEY = 'course-side-panel-open';

@Component({
  selector: 'app-cohort-general-page',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    CdkDropList,
    CdkDrag,
    CdkDragPlaceholder,
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericEmptyState,
    GenericIcon,
    GenericIconButton,
    GenericTooltip,
    GenericSelect,
    GenericSpinner,
    RepositorySelectionPageComponent,
    CourseTabHeaderComponent,
    SectionDeleteConfirmModalComponent,
    SectionEditorDrawerComponent,
    SectionFormModalComponent,
    GeneralSectionCardComponent,
    RoadmapCourseStatusComponent,
    NodeCreationWizardComponent,
    HelpHintComponent,
    CourseSideBlocksComponent,
    TPipe,
  ],
  host: { '(keydown)': 'onSectionKeydown($event)' },
  template: `
    <div
      class="course-columns"
      [class.with-blocks]="isStudent()"
      [class.blocks-open]="blocksOpen()"
    >
      @if (cardSections().length > 0 || canWrite()) {
        <app-course-tab-header
          [hideHeading]="true"
          [heading]="
            (isStudent() ? 'courses.studentOverview.sections' : 'courses.general.contentTitle') | t
          "
          [description]="isStudent() ? '' : contentSummary()"
        >
          <span titleExtra>
            @if (!isStudent()) {
              <app-help-hint [topic]="help.sectionVisibility" />
            }
          </span>
          @if (isStudent()) {
            <div actions class="tab-actions">
              <generic-button
                variant="ghost"
                size="sm"
                [disabled]="sections().length === 0"
                (click)="toggleAllSectionsExpanded()"
              >
                {{
                  (allExpanded() ? 'courses.general.collapseAll' : 'courses.general.expandAll') | t
                }}
              </generic-button>
            </div>
          }
          <div class="content-toolbar">
            @if (
              (canWrite() || isStudent()) &&
              (commissionOptions().length > 1 || hasMultipleRoadmaps() || selectedGroupId())
            ) {
              <div class="content-toolbar-filters">
                @if (canWrite() && (commissionOptions().length > 1 || selectedGroupId())) {
                  <generic-select
                    class="commission-select"
                    [ariaLabel]="'courseEditor.commissionSelect.label' | t"
                    [options]="commissionOptions()"
                    [value]="selectedGroupId() ?? ''"
                    (valueChange)="onGroupChange($event)"
                  />
                }
                @if (hasMultipleRoadmaps()) {
                  <generic-select
                    class="roadmap-select"
                    [ariaLabel]="'courseEditor.roadmapSelect.label' | t"
                    [options]="roadmapOptions()"
                    [value]="selectedRoadmapId()"
                    (valueChange)="onRoadmapChange($event)"
                  />
                }
              </div>
            }
            <div class="content-toolbar-actions">
              @if (canWrite()) {
                <generic-button variant="primary" size="sm" (click)="openCreateSection()">
                  {{ 'courses.general.newSection' | t }}
                </generic-button>
                <generic-button variant="gold" size="sm" (click)="openRoadmapEditor()">
                  {{ 'courses.general.roadmap' | t }}
                </generic-button>
              }
              @if (!isStudent()) {
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="sections().length === 0"
                  (click)="toggleAllSectionsExpanded()"
                >
                  <generic-icon [name]="allExpanded() ? 'arrow-up' : 'arrow-down'" [size]="14" />
                  {{
                    (allExpanded() ? 'courses.general.collapseAll' : 'courses.general.expandAll')
                      | t
                  }}
                </generic-button>
              }
            </div>
          </div>
        </app-course-tab-header>
      }
      <section class="general-page-container" [attr.aria-label]="'courses.general.aria' | t">
        @if (sectionSuccess()) {
          <generic-callout tone="green" [title]="'courses.general.savedTitle' | t">
            <p>{{ sectionSuccess() }}</p>
          </generic-callout>
        }

        <!-- Roadmap of the cohort: each section edits its nodes; this syncs the units once. -->
        @if (canWrite() && cohortId(); as id) {
          <app-roadmap-course-status [courseCohortId]="id" [roadmapId]="roadmapId()" />
        }

        @if (reorderError()) {
          <div class="workspace-message">
            <generic-callout tone="danger" [title]="'courses.general.reorderErrorTitle' | t">
              <p>{{ reorderError() }}</p>
            </generic-callout>
          </div>
        }

        @if (sectionActionError()) {
          <div class="workspace-message">
            <generic-callout tone="danger" [title]="'courses.general.actionErrorTitle' | t">
              <p>{{ sectionActionError() }}</p>
            </generic-callout>
          </div>
        }
        <p class="sr-only" role="status" aria-live="polite">{{ sectionStatus() }}</p>

        @if (hasNoVisibleRoadmaps()) {
          <generic-empty-state
            [title]="'courseEditor.noRoadmapTitle' | t"
            [description]="'courseEditor.noRoadmapDescription' | t"
          />
        } @else if (isContentLoading()) {
          <div class="loading-state">
            <generic-spinner [label]="'courses.general.loading' | t" />
          </div>
        } @else if (contentError()) {
          <div class="workspace-message">
            <generic-callout tone="red" [title]="'courses.general.loadErrorTitle' | t">
              <p>{{ 'courses.general.loadErrorBody' | t }}</p>
              <generic-button variant="ghost" size="sm" (click)="reloadContent()">
                {{ 'courses.common.retry' | t }}
              </generic-button>
            </generic-callout>
          </div>
        } @else if (cardSections().length === 0) {
          <generic-empty-state
            [title]="'courses.general.emptyTitle' | t"
            [description]="'courses.general.emptyDescription' | t"
          >
            @if (canWrite()) {
              <generic-button action variant="primary" size="sm" (click)="openCreateSection()">
                {{ 'courses.general.newSection' | t }}
              </generic-button>
            }
          </generic-empty-state>
        } @else {
          <div
            class="section-list"
            cdkDropList
            [cdkDropListDisabled]="!canWrite() || isReordering()"
            (cdkDropListDropped)="onSectionDrop($event)"
          >
            @for (section of cardSections(); track section.id; let position = $index) {
              <div
                class="section-item"
                [attr.data-section-id]="section.id"
                cdkDrag
                cdkDragLockAxis="y"
                [cdkDragDisabled]="!canWrite() || isReordering()"
                (cdkDragStarted)="onSectionDragStarted()"
                (cdkDragEnded)="onSectionDragEnded()"
              >
                <div *cdkDragPlaceholder class="section-drag-placeholder"></div>
                <app-general-section-card
                  [section]="section"
                  [position]="position"
                  [roadmapOnly]="isNonPrimaryRoadmap()"
                  [subsections]="subsectionsFor(section.id)"
                  [subsectionsByParent]="subsectionsFor"
                  [canWrite]="canWrite()"
                  [studentView]="isStudent()"
                  [completingSectionId]="completingSectionId()"
                  [blockedBy]="blockedByById()"
                  [completionEligibleSectionIds]="completionEligibleSectionIds()"
                  [restrictions]="restrictionSummariesById()"
                  [mutatingId]="mutatingSectionId()"
                  [isDragging]="isDraggingSection()"
                  [resourceCounts]="resourceCounts()"
                  [bulkExpanded]="bulkExpanded()"
                  [collapsedForStudent]="isStudent() && section.id !== currentSectionId()"
                  (action)="handleSectionAction($event.section, $event.item)"
                  (completionRequested)="toggleSectionCompletion($event)"
                />
              </div>
            }
          </div>
        }
      </section>
      @if (isStudent() && cohortId(); as id) {
        <generic-tooltip
          class="panel-tab"
          [text]="
            (blocksOpen()
              ? 'courses.studentOverview.hidePanel'
              : 'courses.studentOverview.showPanel'
            ) | t
          "
        >
          <button
            genericIconButton
            type="button"
            class="panel-tab-button"
            aria-controls="course-side-panel"
            [attr.aria-label]="
              (blocksOpen()
                ? 'courses.studentOverview.hidePanel'
                : 'courses.studentOverview.showPanel'
              ) | t
            "
            [attr.aria-expanded]="blocksOpen()"
            (click)="toggleBlocks($event)"
          >
            <generic-icon name="chevron" [size]="20" />
          </button>
        </generic-tooltip>
        <app-course-side-blocks
          id="course-side-panel"
          [courseId]="id"
          [attendance]="overview?.attendance() ?? null"
          [grade]="overview?.grade() ?? null"
        />
      }
    </div>

    @if (isCreateSectionOpen()) {
      <app-section-form-modal
        mode="create"
        [entityKind]="subsectionParent() ? 'subsection' : 'section'"
        [submitting]="isCreatingSection()"
        [requestError]="sectionCreateError()"
        (submitted)="createSection($event)"
        (cancelled)="closeCreateSection()"
      />
    }
    @if (editingSection(); as section) {
      <app-section-form-modal
        mode="edit"
        [section]="section"
        [submitting]="isEditingSection()"
        [requestError]="sectionEditError()"
        (submitted)="updateSection($event)"
        (cancelled)="closeEditSection()"
      />
    }
    @if (deleteSectionTarget(); as section) {
      <app-section-delete-confirm-modal
        [section]="section"
        [submitting]="isDeletingSection()"
        [error]="sectionDeleteError()"
        (confirmed)="confirmSectionDelete()"
        (cancelled)="cancelSectionDelete()"
      />
    }
    @if (repositorySection(); as target) {
      <!-- «Repositorio de GitHub» opens as a panel like the other buttons of the menu. -->
      <generic-drawer
        [open]="true"
        size="xl"
        [title]="'courses.repositorySelection.title' | t"
        [closeLabel]="'common.actions.close' | t"
        [confirmClose]="true"
        (closeRequested)="closeRepositoryPanel()"
      >
        <app-repository-selection-page
          [embedded]="true"
          [sectionId]="target.linkedCourseSectionId ?? target.id"
          (finished)="onRepositoryFinished()"
        />
      </generic-drawer>
    }
    @if (drawerSection(); as section) {
      <app-section-editor-drawer
        [section]="section"
        (saved)="sectionsResource.reload()"
        (closed)="drawerSection.set(null)"
      />
    }
    @if (assistantOpen()) {
      <app-node-creation-wizard
        [sections]="roadmapStore.sections()"
        [challengePool]="challengePoolStore.catalog()"
        [materialsOf]="materialsOf"
        [saving]="assistantSaving()"
        (cancelled)="closeAssistant()"
        (retryChallengePool)="challengePoolStore.reload()"
        (retryMaterials)="roadmapStore.loadMaterials()"
        (completed)="onAssistantSave($event)"
        (sectionCompleted)="onAssistantSectionSave($event)"
      />
    }
  `,
  styles: `
    /* The blocks are a narrow column beside the sections, as in the mock. */
    .course-columns {
      display: flex;
      flex-direction: column;
      gap: var(--page-gap);
    }

    .course-columns.with-blocks {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 0;
      gap: var(--space-4) 0;
      align-items: start;
      transition:
        grid-template-columns 0.25s ease,
        column-gap 0.25s ease;
    }

    .course-columns.with-blocks.blocks-open {
      grid-template-columns: minmax(0, 1fr) 18.75rem;
      column-gap: var(--space-5);
    }

    /* Across both columns: the buttons stay put when the panel opens. */
    .with-blocks app-course-tab-header {
      grid-column: 1 / -1;
    }

    .tab-actions {
      display: flex;
      gap: var(--space-2);
    }

    .with-blocks .general-page-container {
      grid-column: 1;
      grid-row: 2;
    }

    /* Closed it takes no room and leaves the tab order; open it slides in from the right. */
    .with-blocks app-course-side-blocks {
      grid-column: 2;
      grid-row: 2;
      min-width: 0;
      overflow: hidden;
      visibility: hidden;
      opacity: 0;
      transform: translateX(1rem);
      transition:
        opacity 0.25s ease,
        transform 0.25s ease,
        visibility 0.25s;
    }

    /* Follows the scroll: opened from far down the page, it shows there and not above it. */
    .blocks-open app-course-side-blocks {
      position: sticky;
      inset-block-start: calc(var(--shell-sticky-top) + var(--space-4));
      overflow: visible;
      visibility: visible;
      opacity: 1;
      transform: none;
    }

    /* The tab of the panel, as Moodle's block drawer: on the window's edge, at the height the panel
       comes out from, and following the scroll with it. Past the shell's 1600px the content is
       centered, so the margin also crosses that free space. */
    .panel-tab {
      grid-column: 2;
      grid-row: 2;
      justify-self: end;
      position: sticky;
      inset-block-start: calc(var(--shell-sticky-top) + var(--space-4));
      z-index: 20;
      margin-inline-end: calc(-1 * (var(--shell-pad-inline) + max(0px, (100vw - 1600px) / 2)));
    }

    .panel-tab-button {
      width: 1.75rem;
      height: 3.5rem;
      border-radius: 999px 0 0 999px;
      background: var(--bg-surface-alt);
    }

    .panel-tab-button generic-icon {
      transform: rotate(180deg);
    }

    .blocks-open .panel-tab-button generic-icon {
      transform: none;
    }

    @media (prefers-reduced-motion: reduce) {
      .course-columns.with-blocks,
      .with-blocks app-course-side-blocks {
        transform: none;
        transition: none;
      }
    }

    /* A student with one roadmap has nothing to filter: no empty line under the header. */
    .content-toolbar:not(:has(generic-select, generic-button)) {
      display: none;
    }

    .with-blocks .section-list {
      gap: var(--space-4);
    }

    .general-page-container {
      display: flex;
      flex-direction: column;
      gap: var(--page-gap);
      width: 100%;
    }
    .roadmap-select {
      min-width: 14rem;
    }
    .content-toolbar-filters {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
    .content-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
    .content-toolbar-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: var(--space-2);
      margin-inline-start: auto;
    }
    .workspace-message {
      padding: 0.5rem 0;
    }
    .workspace-message p {
      margin: 0;
    }
    .section-list {
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
    }
    .section-item {
      border-radius: 9px;
      width: 100%;
    }
    .section-drag-placeholder {
      opacity: 0.25;
      border: 2px dashed var(--tpi-primary);
      border-radius: 9px;
      background: color-mix(in srgb, var(--tpi-primary) 5%, transparent);
      box-shadow: none;
      transition: transform 250ms cubic-bezier(0.2, 0, 0, 1);
    }
    .cdk-drag-preview {
      box-sizing: border-box;
      border-radius: 9px;
      box-shadow:
        0 16px 32px -4px rgba(0, 0, 0, 0.45),
        0 6px 16px -2px rgba(0, 0, 0, 0.3) !important;
      border: 1px solid var(--tpi-primary);
      background: var(--tpi-surface);
      opacity: 0.98;
      cursor: grabbing !important;
    }
    .cdk-drag-placeholder {
      box-shadow: none;
    }
    .cdk-drag-animating {
      transition: transform 250ms cubic-bezier(0.2, 0, 0, 1);
    }
    .section-list.cdk-drop-list-dragging .section-item:not(.cdk-drag-placeholder) {
      transition: transform 250ms cubic-bezier(0.2, 0, 0, 1);
    }
    .loading-state {
      display: grid;
      place-items: center;
      padding: 3rem;
    }
    .assistant-fab-container {
      position: fixed;
      bottom: 2rem;
      right: 2rem;
      z-index: 100;
    }
    .assistant-fab {
      box-shadow: 0 4px 16px color-mix(in srgb, var(--tpi-text) 25%, transparent);
      border-radius: 9999px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
    @media (max-width: 640px) {
      .assistant-fab-container {
        bottom: 1rem;
        right: 1rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGeneralPageComponent {
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly logger = inject(LoggerService);
  private readonly facade = inject(CohortContextFacade);
  private readonly cohortGroupsService = inject(CohortGroupsService);
  private readonly restrictionsService = inject(SectionRestrictionsService);
  private readonly sectionsService = inject(SectionsService);
  private readonly i18n = inject(I18nPort);
  private readonly courseRoadmaps = inject(CourseRoadmapsService);
  protected readonly roadmapStore = inject(RoadmapStore);

  /** Non-primary roadmap opened in the cohort (`?roadmap=<id>`); `null` is the primary one. */
  readonly roadmapId = toSignal(
    this.route.queryParamMap.pipe(map(params => params.get('roadmap'))),
    { initialValue: this.route.snapshot.queryParamMap.get('roadmap') },
  );
  readonly selectedGroupId = toSignal(
    this.route.queryParamMap.pipe(map(params => params.get('group'))),
    { initialValue: this.route.snapshot.queryParamMap.get('group') },
  );

  private readonly roadmapCourseIdSignal = computed(() =>
    this.facade.canWrite() || this.isStudent() ? (this.cohortId() ?? '') : '',
  );
  readonly roadmapsResource = this.courseRoadmaps.listResource(this.roadmapCourseIdSignal);

  readonly roadmaps = computed<CourseRoadmap[]>(() => {
    if ((!this.facade.canWrite() && !this.isStudent()) || this.roadmapsResource.error()) return [];
    return this.roadmapsResource.value() ?? [];
  });

  readonly visibleRoadmaps = computed(() =>
    this.isStudent()
      ? this.roadmaps()
      : roadmapsVisibleToGroup(this.roadmaps(), this.selectedGroupId()),
  );

  /** Students and a commission filter depend on the roadmap list to know what to show. */
  private readonly dependsOnRoadmapList = computed(
    () => this.isStudent() || !!this.selectedGroupId(),
  );

  /** Only a successful list can say there is no roadmap; a failed one is an error, not empty. */
  readonly hasNoVisibleRoadmaps = computed(
    () =>
      this.dependsOnRoadmapList() &&
      !this.roadmapsResource.isLoading() &&
      !this.roadmapsResource.error() &&
      this.visibleRoadmaps().length === 0,
  );

  readonly hasMultipleRoadmaps = computed(
    () => (this.facade.canWrite() || this.isStudent()) && this.visibleRoadmaps().length > 1,
  );

  readonly primaryRoadmap = computed(() => this.roadmaps().find(r => r.isPrimary));

  readonly selectedRoadmapId = computed(() => {
    const visible = this.visibleRoadmaps();
    if (this.isStudent()) return rankingRoadmapSelection(visible, true, this.roadmapId() ?? '');
    return (
      visible.find(r => r.roadmapId === this.roadmapId())?.roadmapId ??
      visible.find(r => r.isPrimary)?.roadmapId ??
      visible[0]?.roadmapId ??
      ''
    );
  });

  readonly roadmapOptions = computed<GenericSelectOption[]>(() => {
    const primaryLabel = this.i18n.t('courseEditor.roadmapSelect.primary');
    return this.visibleRoadmaps().map(r => ({
      value: r.roadmapId,
      label: r.isPrimary ? `${r.name} (${primaryLabel})` : r.name,
    }));
  });

  readonly commissionOptions = computed<GenericSelectOption[]>(() => [
    { value: '', label: this.i18n.t('courseEditor.commissionSelect.all') },
    ...(this.groupsResource.error() ? [] : (this.groupsResource.value() ?? [])).map(group => ({
      value: group.id,
      label: group.name,
    })),
  ]);

  readonly isNonPrimaryRoadmap = computed(() => {
    if (!this.facade.canWrite() && !this.isStudent()) return false;
    const rid = this.selectedRoadmapId();
    if (!rid) return false;
    const primary = this.primaryRoadmap();
    if (primary?.roadmapId === rid) return false;
    return true;
  });

  onRoadmapChange(roadmapId: string): void {
    const isPrimary =
      this.visibleRoadmaps().find(r => r.roadmapId === roadmapId)?.isPrimary ?? false;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { roadmap: isPrimary ? null : roadmapId },
      queryParamsHandling: 'merge',
    });
  }

  onGroupChange(groupId: string): void {
    const visible = roadmapsVisibleToGroup(this.roadmaps(), groupId || null);
    const selected = visible.find(roadmap => roadmap.roadmapId === this.roadmapId());
    const fallback = selected ?? visible.find(roadmap => roadmap.isPrimary) ?? visible[0];
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        group: groupId || null,
        roadmap: fallback?.isPrimary ? null : (fallback?.roadmapId ?? null),
      },
      queryParamsHandling: 'merge',
    });
  }

  /** Files and links of a unit, read from Courses: a reading node links to one of them. */
  readonly materialsOf = (sectionId: string): MaterialChoices =>
    this.roadmapStore.materialChoicesOf(sectionId);
  protected readonly challengePoolStore = inject(ChallengePoolStore);
  /** Node assistant, opened from the sections workspace (outside the units). */
  readonly assistantOpen = signal(false);
  /** A node is being created from the assistant: a second click must not create it again. */
  readonly assistantSaving = signal(false);
  readonly cohort = this.facade.cohort;
  /** The editing controls, only while the professor has editing on (NAV-23). */
  readonly canWrite = this.facade.editing;
  readonly isStudent = this.facade.isStudent;
  /** Provided by the course layout. */
  protected readonly overview = inject(StudentCourseOverview, { optional: true });
  /** The panel of the student's blocks: closed until they open it, and it stays as they left it. */
  protected readonly blocksOpen = signal(localStorage.getItem(BLOCKS_OPEN_KEY) === '1');

  protected toggleBlocks(event: MouseEvent): void {
    this.blocksOpen.update(open => !open);
    localStorage.setItem(BLOCKS_OPEN_KEY, this.blocksOpen() ? '1' : '0');
    // A mouse click leaves the tooltip of the focused button open; the keyboard (detail 0) keeps it.
    if (event.detail > 0) (event.currentTarget as HTMLElement).blur();
  }

  /** The first section a student can open and has not finished. */
  protected readonly currentSectionId = computed(
    () =>
      this.cardSections().find(section => !section.isCompleted && section.accessState !== 'LOCKED')
        ?.id,
  );
  /** Help of the course content: the teaching staff sees visibility, a student sees locks. */
  protected readonly help = COURSES_HELP_TOPICS;
  readonly isArchived = this.facade.isArchived;

  /** Identifier of the active cohort, derived from the shared cohort context. */
  readonly cohortId = computed(() => this.cohort()?.id);

  /** Restriction summaries are visible only to the teaching staff. */
  readonly canViewRestrictions = computed(
    () => !this.isNonPrimaryRoadmap() && this.canListGroups(),
  );

  /** Group choices are needed to navigate commissions, even on a non-primary roadmap. */
  readonly canListGroups = computed(() => {
    const role = this.facade.membership()?.role ?? this.cohort()?.professorRole;
    return role === 'GESTOR' || role === 'PROFESSOR' || role === 'PROFESSOR_READ_ONLY';
  });

  private readonly sectionPageSize = SECTIONS_PAGE_SIZE;
  readonly sectionsResource = this.sectionsService.listCohortSections(
    () => this.cohortId(),
    () => 0,
    () => this.sectionPageSize,
  );
  /** Keeps the visible tree mounted while a silent list refresh is in flight. */
  private readonly lastLoadedSections = signal<SectionResponse[]>([]);
  /** Optimistic root order while a section move is being persisted. */
  private readonly optimisticSectionIds = signal<readonly string[] | null>(null);
  readonly allSections = computed<SectionResponse[]>(() => {
    if (this.sectionsResource.error()) return [];
    return this.sectionsResource.value()?.content ?? this.lastLoadedSections();
  });
  readonly blockedByById = computed<Record<string, readonly SectionBlockedBy[]>>(() =>
    Object.fromEntries(this.allSections().map(section => [section.id, section.blockedBy ?? []])),
  );
  readonly completionEligibleSectionIds = computed<ReadonlySet<string>>(
    () =>
      new Set(
        this.allSections()
          .filter(section => section.isCompletionPrerequisite === true)
          .map(section => section.id),
      ),
  );
  readonly sections = computed<SectionResponse[]>(() => {
    const roots = this.allSections().filter(section => !section.parentSectionId);
    const optimisticIds = this.optimisticSectionIds();
    if (!optimisticIds) return roots.sort((left, right) => left.orderIndex - right.orderIndex);

    const byId = new Map(roots.map(section => [section.id, section]));
    const optimisticRoots = optimisticIds
      .map(id => byId.get(id))
      .filter((section): section is SectionResponse => section !== undefined);
    const includedIds = new Set(optimisticRoots.map(section => section.id));
    return [...optimisticRoots, ...roots.filter(section => !includedIds.has(section.id))];
  });

  /** OWN roadmap units and subsections in the same card shape used for Courses sections. */
  readonly roadmapSectionResponses = computed<SectionResponse[]>(() => {
    const cohortId = this.cohortId() ?? '';
    const responses: SectionResponse[] = [];
    const visit = (section: RoadmapSection, orderIndex: number): void => {
      const roadmap = this.roadmapStore.roadmap();
      const progress = this.roadmapStore.progress();
      responses.push({
        id: section.id,
        courseCohortId: cohortId,
        title: section.name,
        description: '',
        orderIndex,
        ...(section.parentSectionId ? { parentSectionId: section.parentSectionId } : {}),
        ...(section.courseSectionId ? { linkedCourseSectionId: section.courseSectionId } : {}),
        isVisible: section.visible !== false,
        isActive: true,
        activeActivityCount: section.activities.length,
        accessState:
          roadmap && progress
            ? sectionLockState(section, roadmap, progress).locked
              ? 'LOCKED'
              : 'AVAILABLE'
            : 'LOCKED',
        settings: DEFAULT_SECTION_SETTINGS_RESPONSE,
        createdAt: '',
        updatedAt: '',
      });
      for (const [index, subsection] of (section.subsections ?? []).entries()) {
        visit(subsection, index);
      }
    };
    this.roadmapStore.sections().forEach(visit);
    return responses;
  });

  /**
   * Root sections rendered on the card list: when a non-primary roadmap is open, its units are
   * mapped to the SectionResponse shape so the cards, statistics and node editor render identically.
   */
  readonly cardSections = computed<SectionResponse[]>(() => {
    if (this.isNonPrimaryRoadmap()) {
      return this.roadmapSectionResponses().filter(section => !section.parentSectionId);
    }
    return this.sections();
  });

  readonly isContentLoading = computed(() => {
    if (this.isNonPrimaryRoadmap()) {
      return (
        this.roadmapStore.roadmapStatus() === 'loading' && this.roadmapStore.sections().length === 0
      );
    }
    return this.sectionsResource.isLoading() && this.allSections().length === 0;
  });

  readonly contentError = computed(() => {
    if (this.dependsOnRoadmapList() && this.roadmapsResource.error()) return true;
    if (this.isNonPrimaryRoadmap()) {
      return this.roadmapStore.roadmapStatus() === 'error';
    }
    return !!this.sectionsResource.error();
  });
  private readonly contentService = inject(CourseContentService);

  /** Contents of every section, read once: the cards and the summary count its resources. */
  private readonly sectionContents = this.contentService.listContentsBySection(
    () => this.cohortId(),
    () => this.allSections().map(section => section.id),
  );

  /** Published resources per section id; null while they load or after a failure. */
  readonly resourceCounts = computed<ReadonlyMap<string, number> | null>(() => {
    if (this.sectionContents.error()) {
      return null;
    }
    const contents = this.sectionContents.value();
    return contents ? countReadyResourcesBySection(contents) : null;
  });

  /**
   * Compact "N units · M activities" summary shown under the content heading. The activities are
   * the published resources of the sections plus the other roadmap nodes of the units (challenges
   * and the like). A reading node points to one of those resources, so it is not counted twice;
   * while the resources load, the reading nodes stand in for them.
   */
  readonly contentSummary = computed<string>(() => {
    this.i18n.lang();
    const units = this.cardSections().length;
    const nodes = this.roadmapStore.sections().flatMap(section => section.activities);
    const readings = this.isNonPrimaryRoadmap()
      ? 0
      : nodes.filter(node => node.type === 'theory').length;
    const counts = this.resourceCounts();
    const resources = counts
      ? [...counts.values()].reduce((total, count) => total + count, 0)
      : readings;
    const activities = resources + nodes.length - readings;
    if (units === 0 && activities === 0) return '';
    return this.i18n.t('courses.general.contentSummary', { units, activities });
  });

  private readonly subsectionsByParent = computed(() => {
    const grouped = new Map<string, SectionResponse[]>();
    const sections = this.isNonPrimaryRoadmap()
      ? this.roadmapSectionResponses()
      : this.allSections();
    for (const section of sections) {
      if (!section.parentSectionId) continue;
      const siblings = grouped.get(section.parentSectionId) ?? [];
      siblings.push(section);
      grouped.set(section.parentSectionId, siblings);
    }
    for (const siblings of grouped.values()) {
      siblings.sort((left, right) => left.orderIndex - right.orderIndex);
    }
    return grouped;
  });
  readonly hasSubsections = computed(() => this.subsectionsByParent().size > 0);
  readonly groupsResource = this.cohortGroupsService.listGroups(() =>
    this.canListGroups() ? this.cohortId() : undefined,
  );
  private readonly selectedGroupFallback = effect(() => {
    const groups = this.groupsResource.error() ? undefined : this.groupsResource.value();
    this.roadmaps();
    if (!groups || this.roadmapsResource.isLoading()) return;
    const selected = this.roadmapId();
    if (!selected || this.visibleRoadmaps().some(roadmap => roadmap.roadmapId === selected)) return;
    const visible = this.visibleRoadmaps();
    const fallback = visible.find(roadmap => roadmap.isPrimary) ?? visible[0];
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { roadmap: fallback?.isPrimary ? null : (fallback?.roadmapId ?? null) },
      queryParamsHandling: 'merge',
    });
  });
  readonly restrictionConfigurations = signal<Record<string, SectionRestrictionConfiguration>>({});
  private readonly groupNames = computed(
    () => new Map((this.groupsResource.value() ?? []).map(group => [group.id, group.name])),
  );
  readonly sectionSuccess = signal('');
  readonly sectionActionError = signal('');
  readonly sectionStatus = signal('');
  readonly isCreateSectionOpen = signal(false);
  readonly isCreatingSection = signal(false);
  readonly sectionCreateError = signal('');
  readonly editingSection = signal<SectionResponse | null>(null);
  readonly drawerSection = signal<SectionResponse | null>(null);
  readonly isEditingSection = signal(false);
  readonly sectionEditError = signal('');
  readonly subsectionParent = signal<SectionResponse | null>(null);
  readonly mutatingSectionId = signal<string | null>(null);
  /** A student completion mutation currently in flight. */
  readonly completingSectionId = signal<string | null>(null);
  readonly deleteSectionTarget = signal<SectionResponse | null>(null);
  readonly isDeletingSection = signal(false);
  readonly sectionDeleteError = signal('');

  /** State for reordering units. */
  readonly isReordering = signal(false);
  readonly isDraggingSection = signal(false);
  /** Expand or collapse every section card at once; null leaves each card as it is. */
  readonly bulkExpanded = signal<boolean | null>(null);
  readonly reorderError = signal('');
  private pendingSectionOrder: {
    cohortId: string;
    rootIds: readonly string[];
    orderedIds: string[];
  } | null = null;
  private confirmedSectionIds: readonly string[] | null = null;
  private sectionOrderSnapshot: readonly SectionResponse[] | null = null;
  private sectionReorderEpoch = 0;

  constructor() {
    const qp = this.route.snapshot.queryParamMap;
    const targetSection = qp.get('sectionId');
    const targetAction = qp.get('action');
    if (targetSection) {
      this.bulkExpanded.set(true);
    }
    if (targetAction === 'add-resource' || targetAction === 'add-challenge') {
      this.assistantOpen.set(true);
    }

    effect(() => {
      const cohortId = this.cohortId();
      const roadmapId = this.selectedRoadmapId();
      if (!this.isStudent() || !cohortId || !roadmapId || !this.isNonPrimaryRoadmap()) return;
      this.roadmapStore.open(cohortId, roadmapId);
    });
    effect(() => {
      this.cohortId();
      this.sectionReorderEpoch++;
      this.pendingSectionOrder = null;
      this.confirmedSectionIds = null;
      this.sectionOrderSnapshot = null;
      this.isReordering.set(false);
      this.lastLoadedSections.set([]);
      this.optimisticSectionIds.set(null);
    });

    effect(() => {
      const page = this.sectionsResource.value();
      if (page) this.lastLoadedSections.set(page.content);
      if (
        page &&
        this.sectionOrderSnapshot &&
        page.content !== this.sectionOrderSnapshot &&
        !this.isReordering() &&
        !this.pendingSectionOrder
      ) {
        this.optimisticSectionIds.set(null);
        this.confirmedSectionIds = null;
        this.sectionOrderSnapshot = null;
      }
    });

    effect(() => {
      const allSections = this.allSections();
      const allSectionIds = new Set(allSections.map(section => section.id));
      const orphanIds = allSections
        .filter(section => section.parentSectionId && !allSectionIds.has(section.parentSectionId))
        .map(section => section.id);
      if (orphanIds.length > 0) {
        this.logger.warn('Course subsections were omitted because their parent was not loaded', {
          orphanSectionIds: orphanIds,
          cohortId: this.cohortId(),
        });
      }
    });

    effect(onCleanup => {
      // Restrictions can belong to root sections or to their subsections.
      // The API returns both levels in the flat section collection, so load
      // the configuration for every loaded section instead of roots only.
      const sections = this.allSections();
      const canViewRestrictions = this.canViewRestrictions();
      this.restrictionConfigurations.set({});

      if (!canViewRestrictions || sections.length === 0) return;

      const subscription = forkJoin(
        sections.map(section =>
          this.restrictionsService.getRestrictions(section.id).pipe(
            map(configuration => ({ sectionId: section.id, configuration })),
            // A missing configuration for one section must not hide the course content.
            catchError(() => of({ sectionId: section.id, configuration: null })),
          ),
        ),
      ).subscribe(results => {
        this.restrictionConfigurations.set(
          Object.fromEntries(
            results.flatMap(result =>
              result.configuration ? [[result.sectionId, result.configuration] as const] : [],
            ),
          ),
        );
      });

      onCleanup(() => subscription.unsubscribe());
    });
  }

  /** Restriction summaries of every loaded section, keyed by id; empty for roles that cannot see them. */
  readonly restrictionSummariesById = computed<Record<string, readonly string[]>>(() => {
    this.i18n.lang();
    return this.canViewRestrictions()
      ? Object.fromEntries(
          this.allSections().map(section => [section.id, this.restrictionSummaries(section)]),
        )
      : {};
  });

  /** Human-readable summaries shown in the section card without entering configuration. */
  restrictionSummaries(section: SectionResponse): string[] {
    const configuration = this.restrictionConfigurations()[section.id];
    if (!configuration) return [];

    return configuration.conditions.flatMap(condition => this.restrictionSummary(condition));
  }

  private restrictionSummary(condition: RestrictionCondition): string[] {
    if (condition.type === 'GROUP' && condition.cohortGroupId) {
      const groupName =
        this.groupNames().get(condition.cohortGroupId) ??
        this.i18n.t('courses.general.restrictions.deletedGroup');
      return [this.i18n.t('courses.general.restrictions.group', { name: groupName })];
    }

    if (condition.type === 'SECTION_COMPLETED' && condition.requiredSectionId) {
      const sectionName =
        this.allSections().find(section => section.id === condition.requiredSectionId)?.title ??
        this.i18n.t('courses.general.restrictions.fallbackSection');
      return [this.i18n.t('courses.general.restrictions.section', { name: sectionName })];
    }

    if (condition.type === 'DATE') {
      const from = condition.from ? this.formatRestrictionDate(condition.from) : '';
      const until = condition.until ? this.formatRestrictionDate(condition.until) : '';
      if (from && until)
        return [this.i18n.t('courses.general.restrictions.dateRange', { from, until })];
      if (from) return [this.i18n.t('courses.general.restrictions.dateFrom', { from })];
      if (until) return [this.i18n.t('courses.general.restrictions.dateUntil', { until })];
    }

    return [];
  }

  private formatRestrictionDate(value: string): string {
    return formatIsoDay(value, this.i18n.locale()) ?? value;
  }

  /** Returns the direct children of one section in sibling order. */
  readonly subsectionsFor = (sectionId: string): readonly SectionResponse[] =>
    this.subsectionsByParent().get(sectionId) ?? [];

  reloadContent(): void {
    if (this.isStudent()) {
      this.sectionsResource.reload();
      if (this.roadmapsResource.error()) {
        this.roadmapsResource.reload();
      }
      return;
    }
    if (this.roadmapsResource.error()) {
      this.roadmapsResource.reload();
    } else if (this.isNonPrimaryRoadmap()) {
      this.roadmapStore.reload();
    } else {
      this.sectionsResource.reload();
    }
  }

  openEditSection(section: SectionResponse): void {
    if (!this.canWrite()) return;
    this.sectionEditError.set('');
    this.editingSection.set(section);
  }

  closeEditSection(): void {
    if (!this.isEditingSection()) {
      this.editingSection.set(null);
    }
  }

  handleSectionAction(section: SectionResponse, item: GenericMenuItem): void {
    if (item.id === 'edit') {
      this.openEditSection(section);
      return;
    }
    if (item.id === 'view') {
      this.openSectionView(section);
      return;
    }
    if (item.id === 'add-resource') {
      this.openSectionResources(section);
      return;
    }
    if (item.id === 'add-repository') {
      this.openRepositoryBoard(section);
      return;
    }
    if (item.id === 'add-subsection') {
      this.openCreateSubsection(section);
      return;
    }
    if (item.id === 'settings') {
      this.openSectionSettings(section);
      return;
    }
    if (item.id === 'visibility') {
      this.toggleSectionVisibility(section);
      return;
    }
    if (item.id === 'delete') {
      this.requestSectionDelete(section);
    }
  }

  /** Persists a student completion toggle, then reloads the entire access tree from the backend. */
  toggleSectionCompletion(section: SectionResponse): void {
    if (
      !this.isStudent() ||
      section.accessState === 'LOCKED' ||
      section.isCompletionPrerequisite !== true ||
      this.completingSectionId() !== null
    ) {
      return;
    }

    this.completingSectionId.set(section.id);
    this.sectionActionError.set('');
    const request: Observable<unknown> = section.isCompleted
      ? this.sectionsService.uncompleteSection(section.id)
      : this.sectionsService.completeSection(section.id);

    request.pipe(finalize(() => this.completingSectionId.set(null))).subscribe({
      next: () => {
        this.sectionStatus.set(
          this.i18n.t(
            section.isCompleted
              ? 'courses.general.completionStatusPending'
              : 'courses.general.completionStatusCompleted',
            { title: section.title },
          ),
        );
        this.refreshSectionsAfterCompletion();
      },
      error: (error: unknown) => {
        // The interceptor turns a problem into an ApiError, so the status is read from either shape.
        const status = errorStatus(error);
        if (status === 401) {
          return;
        }
        const changed = status === 403 || status === 404;
        this.sectionActionError.set(
          changed
            ? this.i18n.t('courses.general.completionChangedError')
            : userErrorMessage(
                error,
                this.i18n,
                this.i18n.t('courses.general.completionUpdateError'),
              ),
        );
        if (changed) {
          this.refreshSectionsAfterCompletion();
        }
      },
    });
  }

  private refreshSectionsAfterCompletion(): void {
    this.sectionsService.invalidateListingCache();
    this.sectionsResource.reload();
  }

  /** Computes the nesting depth of a section (1 for root, 2 for direct child, etc.). */
  getSectionDepth(section: SectionResponse): number {
    let depth = 1;
    let current = section;
    const sections = this.isNonPrimaryRoadmap()
      ? this.roadmapSectionResponses()
      : this.allSections();
    const byId = new Map(sections.map(s => [s.id, s]));
    while (current.parentSectionId) {
      depth++;
      const parent = byId.get(current.parentSectionId);
      if (!parent || depth > 10) break;
      current = parent;
    }
    return depth;
  }

  openCreateSection(): void {
    if (!this.canWrite()) return;
    this.sectionCreateError.set('');
    this.subsectionParent.set(null);
    this.isCreateSectionOpen.set(true);
  }

  /** Opens the roadmap editor for this course, keeping the selected group and roadmap. */
  openRoadmapEditor(): void {
    const cohortId = this.cohortId();
    if (!cohortId) return;
    const groupId = this.selectedGroupId();
    const roadmapId = this.selectedRoadmapId();
    void this.router.navigate(['/roadmap/teacher/course', cohortId], {
      queryParams: {
        ...(groupId ? { group: groupId } : {}),
        ...(roadmapId && this.isNonPrimaryRoadmap() ? { roadmap: roadmapId } : {}),
      },
    });
  }

  /** Opens the subsection form under `parent`; only up to the fifth level. */
  openCreateSubsection(parent: SectionResponse): void {
    if (!this.canWrite() || this.getSectionDepth(parent) >= 5) return;
    this.sectionCreateError.set('');
    this.subsectionParent.set(parent);
    this.isCreateSectionOpen.set(true);
  }

  closeCreateSection(): void {
    if (!this.isCreatingSection()) {
      this.isCreateSectionOpen.set(false);
      this.subsectionParent.set(null);
    }
  }

  /** Opens the node assistant from the sections workspace; the unit is chosen in its stepper. */
  openAssistant(): void {
    if (!this.canWrite()) return;
    this.assistantOpen.set(true);
  }

  /** Closes the node assistant without saving. */
  closeAssistant(): void {
    this.assistantOpen.set(false);
    this.assistantSaving.set(false);
  }

  /** Saves the assistant node once, in the unit chosen in the stepper; a second click is ignored. */
  onAssistantSave(result: NodeWizardResult): void {
    if (this.assistantSaving()) return;
    this.assistantSaving.set(true);
    this.roadmapStore.addActivityAt(
      result.sectionId,
      result.node,
      result.position,
      () => this.closeAssistant(),
      () => this.assistantSaving.set(false),
    );
  }

  /** Saves the unit (section) the assistant asked for, then its prerequisites; closes on success. */
  onAssistantSectionSave(result: SectionWizardResult): void {
    this.roadmapStore.addSection(result.section, result.position, created => {
      if (result.ruleIds.length === 0) {
        this.closeAssistant();
        return;
      }
      this.roadmapStore.updateSectionRules(created.id, result.ruleMode, result.ruleIds, () =>
        this.closeAssistant(),
      );
    });
  }

  createSection(value: SectionFormValue): void {
    const cohortId = this.cohortId();
    if (!this.canWrite() || !cohortId || this.isCreatingSection()) return;

    if (this.isNonPrimaryRoadmap()) {
      this.isCreatingSection.set(true);
      this.sectionCreateError.set('');
      const parentSection = this.subsectionParent();
      this.roadmapStore.addSection(
        {
          name: value.title,
          description: value.description,
          xpThreshold: 0,
          ...(parentSection ? { parentSectionId: parentSection.id } : {}),
        },
        '__end',
        () => {
          this.isCreatingSection.set(false);
          this.isCreateSectionOpen.set(false);
          const entity = this.i18n.t(
            parentSection ? 'courses.general.entity.subsection' : 'courses.general.entity.section',
          );
          this.subsectionParent.set(null);
          this.sectionSuccess.set(
            this.i18n.t('courses.general.created', { entity, title: value.title }),
          );
          this.sectionStatus.set(
            this.i18n.t('courses.general.createdStatus', { entity, title: value.title }),
          );
        },
        () => {
          this.isCreatingSection.set(false);
          this.sectionCreateError.set(this.i18n.t('courses.general.createError'));
        },
      );
      return;
    }

    const parentSectionId = this.subsectionParent()?.id;
    const payload: CreateSectionRequest = {
      title: value.title,
      description: value.description,
      isVisible: value.isVisible,
      ...(parentSectionId ? { parentSectionId } : {}),
    };
    this.isCreatingSection.set(true);
    this.sectionCreateError.set('');
    this.sectionsService
      .createSection(cohortId, payload)
      .pipe(finalize(() => this.isCreatingSection.set(false)))
      .subscribe({
        next: section => {
          this.isCreateSectionOpen.set(false);
          const entity = this.i18n.t(
            section.parentSectionId
              ? 'courses.general.entity.subsection'
              : 'courses.general.entity.section',
          );
          this.subsectionParent.set(null);
          this.sectionSuccess.set(
            this.i18n.t('courses.general.created', { entity, title: section.title }),
          );
          this.sectionStatus.set(
            this.i18n.t('courses.general.createdStatus', { entity, title: section.title }),
          );
          this.reloadSections();
        },
        error: (error: HttpErrorResponse) =>
          this.sectionCreateError.set(
            requestErrorMessage(error, 'courses.general.createError', this.i18n),
          ),
      });
  }

  updateSection(value: SectionFormValue): void {
    const section = this.editingSection();
    if (!this.canWrite() || !section || this.isEditingSection()) return;

    if (this.isNonPrimaryRoadmap()) {
      this.isEditingSection.set(true);
      this.sectionEditError.set('');
      const unit = this.roadmapStore.sectionById(section.id);
      this.roadmapStore.editSection(
        section.id,
        {
          name: value.title,
          description: value.description,
          xpThreshold: unit?.xpThreshold ?? 0,
          biome: unit?.biome,
        },
        () => {
          this.isEditingSection.set(false);
          this.editingSection.set(null);
          this.sectionSuccess.set(this.i18n.t('courses.general.saved', { title: value.title }));
          this.sectionStatus.set(this.i18n.t('courses.general.saved', { title: value.title }));
        },
        () => {
          this.isEditingSection.set(false);
          this.sectionEditError.set(this.i18n.t('courses.general.createError'));
        },
      );
    }
  }

  openSectionSettings(section: SectionResponse): void {
    this.drawerSection.set(section);
  }

  openSectionDetail(section: SectionResponse): void {
    this.openSectionView(section);
  }

  openSectionView(section: SectionResponse): void {
    const cohortId = this.cohortId();
    if (!cohortId) return;
    void this.router.navigate(['/courses', cohortId, 'sections', section.id]);
  }

  openSectionInRoadmap(section: SectionResponse): void {
    const cohortId = this.cohortId();
    if (!cohortId) return;
    const roadmapId = this.selectedRoadmapId();
    const groupId = this.selectedGroupId();
    const queryParams = {
      ...(groupId ? { group: groupId } : {}),
      ...(roadmapId && (this.isNonPrimaryRoadmap() || this.isStudent())
        ? { roadmap: roadmapId }
        : {}),
    };
    void this.router.navigate(['/roadmap/play', cohortId, section.id], {
      queryParams: Object.keys(queryParams).length ? queryParams : undefined,
    });
  }

  openSectionResources(section: SectionResponse): void {
    // OWN-roadmap sections are not Courses sections; their add-resource action is handled by the
    // roadmap node editor in the card and must never fall through to Courses' settings route.
    if (this.isNonPrimaryRoadmap()) return;
    const cohortId = this.cohortId();
    if (!cohortId) return;
    void this.router.navigate(
      ['/courses', cohortId, 'general', 'sections', section.id, 'settings'],
      { queryParams: { tab: 'resources' } },
    );
  }

  /** «Repositorio de GitHub»: chooses what students see of a repository, then back here. */
  openRepositoryBoard(section: SectionResponse): void {
    if (!this.cohortId()) return;
    this.repositorySection.set(section);
  }

  /** Section whose repository panel is open; null when it is closed. */
  readonly repositorySection = signal<SectionResponse | null>(null);
  private readonly repositoryPanel = viewChild(RepositorySelectionPageComponent);

  /**
   * The drawer was asked to close (X, Escape, backdrop): the panel decides, since it may hold unsaved
   * choices. The drawer stays open (`confirmClose`) until the panel says it is `finished`.
   */
  closeRepositoryPanel(): void {
    const panel = this.repositoryPanel();
    if (panel) panel.requestClose();
    else this.repositorySection.set(null);
  }

  /** The panel published, saved or was discarded: close it and show what changed. */
  onRepositoryFinished(): void {
    this.repositorySection.set(null);
    this.sectionsResource.reload();
    this.roadmapStore.reload();
    this.roadmapStore.loadMaterials();
  }

  toggleSectionVisibility(section: SectionResponse): void {
    if (!this.canWrite() || this.mutatingSectionId()) return;
    const isVisible = !section.isVisible;
    if (this.isNonPrimaryRoadmap()) {
      this.mutatingSectionId.set(section.id);
      this.sectionActionError.set('');
      this.roadmapStore.updateSectionVisibility(
        section.id,
        isVisible,
        () => {
          this.mutatingSectionId.set(null);
          this.sectionStatus.set(
            this.i18n.t(
              isVisible ? 'courses.general.visibleStatus' : 'courses.general.hiddenStatus',
              { title: section.title },
            ),
          );
        },
        error => {
          this.mutatingSectionId.set(null);
          this.sectionActionError.set(
            errorCode(error) === 'section.visibility-from-courses'
              ? this.i18n.t('courses.general.visibilityFromCoursesError')
              : this.i18n.t('courses.general.visibilityError'),
          );
        },
      );
      return;
    }
    const payload: UpdateSectionRequest = {
      title: section.title,
      description: section.description,
      isVisible,
    };
    this.mutatingSectionId.set(section.id);
    this.sectionActionError.set('');
    this.sectionsService
      .updateSection(section.id, payload)
      .pipe(finalize(() => this.mutatingSectionId.set(null)))
      .subscribe({
        next: () => {
          this.sectionStatus.set(
            this.i18n.t(
              isVisible ? 'courses.general.visibleStatus' : 'courses.general.hiddenStatus',
              { title: section.title },
            ),
          );
          this.reloadSections();
        },
        error: (error: HttpErrorResponse) =>
          this.sectionActionError.set(
            requestErrorMessage(error, 'courses.general.visibilityError', this.i18n),
          ),
      });
  }

  requestSectionDelete(section: SectionResponse): void {
    if (!this.canWrite()) return;
    this.sectionDeleteError.set('');
    this.deleteSectionTarget.set(section);
  }

  cancelSectionDelete(): void {
    if (!this.isDeletingSection()) this.deleteSectionTarget.set(null);
  }

  confirmSectionDelete(): void {
    const section = this.deleteSectionTarget();
    if (!this.canWrite() || !section || this.isDeletingSection()) return;

    this.isDeletingSection.set(true);
    this.sectionDeleteError.set('');

    if (this.isNonPrimaryRoadmap()) {
      this.roadmapStore.removeSection(
        section.id,
        () => {
          this.isDeletingSection.set(false);
          this.deleteSectionTarget.set(null);
          this.sectionSuccess.set(this.i18n.t('courses.general.deleted', { title: section.title }));
          this.sectionStatus.set(
            this.i18n.t('courses.general.deletedStatus', { title: section.title }),
          );
        },
        () => {
          this.isDeletingSection.set(false);
          this.sectionDeleteError.set(this.i18n.t('courses.general.deleteError'));
        },
      );
      return;
    }

    this.sectionsService
      .deleteSection(section.id)
      .pipe(finalize(() => this.isDeletingSection.set(false)))
      .subscribe({
        next: () => {
          this.deleteSectionTarget.set(null);
          this.sectionSuccess.set(this.i18n.t('courses.general.deleted', { title: section.title }));
          this.sectionStatus.set(
            this.i18n.t('courses.general.deletedStatus', { title: section.title }),
          );
          this.reloadSections();
        },
        error: (error: HttpErrorResponse) =>
          this.sectionDeleteError.set(
            requestErrorMessage(error, 'courses.general.deleteError', this.i18n),
          ),
      });
  }

  onSectionDragStarted(): void {
    this.isDraggingSection.set(true);
  }

  onSectionDragEnded(): void {
    this.isDraggingSection.set(false);
  }

  readonly allExpanded = computed(() => this.bulkExpanded() === true);

  toggleAllSectionsExpanded(): void {
    const next = !this.allExpanded();
    this.setAllSectionsExpanded(next);
  }

  setAllSectionsExpanded(expanded: boolean): void {
    this.bulkExpanded.set(expanded);
  }

  onSectionDrop(event: CdkDragDrop<SectionResponse[]>): void {
    this.isDraggingSection.set(false);
    if (this.isReordering()) return;
    this.moveSection(event.previousIndex, event.currentIndex);
  }

  onSectionKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || !event.altKey || !this.canWrite()) return;
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const summary = event.target instanceof HTMLElement ? event.target : null;
    const item = summary?.closest<HTMLElement>('.section-item');
    // The node shortcuts and other controls inside an expanded section belong to that control.
    if (!summary || summary !== item?.querySelector('summary.section-summary')) return;
    event.preventDefault();
    const from = this.sections().findIndex(section => section.id === item?.dataset['sectionId']);
    const to = from + (event.key === 'ArrowUp' ? -1 : 1);
    if (from < 0 || to < 0 || to >= this.sections().length) return;
    this.moveSection(from, to);
    afterNextRender(() => summary.focus({ preventScroll: true }), { injector: this.injector });
  }

  private moveSection(from: number, to: number): void {
    const cohortId = this.cohortId();
    if (!cohortId || !this.canWrite()) return;
    const orderedSections = this.isNonPrimaryRoadmap() ? this.cardSections() : this.sections();
    if (from === to || from < 0 || to < 0 || to >= orderedSections.length) return;

    if (this.isNonPrimaryRoadmap()) {
      const currentSections = [...this.cardSections()];
      moveItemInArray(currentSections, from, to);
      const orderedIds = currentSections.map(s => s.id);

      this.isReordering.set(true);
      this.reorderError.set('');

      this.roadmapStore.reorderSections(
        orderedIds,
        () => {
          this.isReordering.set(false);
          this.sectionStatus.set(this.i18n.t('courses.general.saveOrderSuccess'));
        },
        () => {
          this.isReordering.set(false);
          this.reorderError.set(this.i18n.t('courses.general.saveOrderError'));
        },
      );
      return;
    }

    const currentSections = [...this.sections()];
    moveItemInArray(currentSections, from, to);
    const orderedIds = this.orderedSectionIds(currentSections);
    if (!this.isReordering()) {
      this.confirmedSectionIds = this.sections().map(section => section.id);
    }

    this.optimisticSectionIds.set(currentSections.map(section => section.id));
    this.reorderError.set('');
    // Full-order requests can coalesce rapid keyboard moves while one write is in flight.
    this.pendingSectionOrder = {
      cohortId,
      rootIds: currentSections.map(section => section.id),
      orderedIds,
    };
    this.savePendingSectionOrder();
  }

  private savePendingSectionOrder(): void {
    if (this.isReordering() || !this.pendingSectionOrder) return;
    const order = this.pendingSectionOrder;
    this.pendingSectionOrder = null;
    const epoch = this.sectionReorderEpoch;
    this.isReordering.set(true);
    this.sectionsService.reorderSections(order.cohortId, order.orderedIds).subscribe({
      next: () => {
        if (epoch !== this.sectionReorderEpoch) return;
        this.confirmedSectionIds = order.rootIds;
        this.isReordering.set(false);
        if (this.pendingSectionOrder) {
          this.savePendingSectionOrder();
          return;
        }
        this.sectionStatus.set(this.i18n.t('courses.general.saveOrderSuccess'));
        // Release the overlay only when the read after the final write supplies fresh data.
        this.sectionOrderSnapshot = this.sectionsResource.value()?.content ?? [];
        this.reloadSections();
      },
      error: (error: HttpErrorResponse) => {
        if (epoch !== this.sectionReorderEpoch) return;
        this.pendingSectionOrder = null;
        this.isReordering.set(false);
        this.optimisticSectionIds.set(this.confirmedSectionIds);
        this.reorderError.set(
          requestErrorMessage(error, 'courses.general.saveOrderError', this.i18n),
        );
        this.sectionOrderSnapshot = this.sectionsResource.value()?.content ?? [];
        this.sectionsResource.reload();
      },
    });
  }

  private reloadSections(): void {
    this.sectionsResource.reload();
    this.roadmapStore.syncSections({ quiet: true });
  }

  /** The order endpoint replaces the complete cohort order, including nested sections. */
  private orderedSectionIds(roots: readonly SectionResponse[]): string[] {
    const orderedIds: string[] = [];
    const included = new Set<string>();
    const collect = (section: SectionResponse): void => {
      if (included.has(section.id)) return;
      included.add(section.id);
      orderedIds.push(section.id);
      this.subsectionsFor(section.id).forEach(collect);
    };
    roots.forEach(collect);
    // Preserve loaded sections whose parent is absent from the visible tree as well.
    this.allSections().forEach(collect);
    return orderedIds;
  }
}
