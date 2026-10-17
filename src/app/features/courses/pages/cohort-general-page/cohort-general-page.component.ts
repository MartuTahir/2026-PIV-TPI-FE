import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Observable, catchError, finalize, forkJoin, map, of } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericMenuItem,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { LoggerService } from '../../../../core/logger/logger.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import {
  RestrictionCondition,
  SectionRestrictionConfiguration,
} from '../../data-access/course-section.models';
import {
  CreateSectionRequest,
  SECTIONS_PAGE_SIZE,
  SectionBlockedBy,
  SectionResponse,
  UpdateSectionRequest,
} from '../../data-access/section.models';
import { SectionRestrictionsService } from '../../data-access/section-restrictions.service';
import { SectionsService } from '../../data-access/sections.service';
import { ExternalGroupsPanelComponent } from '../../../notifications/ui/external-groups-panel/external-groups-panel.component';
import { SectionDeleteConfirmModalComponent } from '../../ui/section-delete-confirm-modal/section-delete-confirm-modal.component';
import {
  SectionFormModalComponent,
  SectionFormValue,
} from '../../ui/section-form-modal/section-form-modal.component';
import {
  SectionReorderEvent,
  SectionReorderListComponent,
} from '../../ui/section-reorder-list/section-reorder-list.component';
import { RoadmapCourseStatusComponent } from '../../../roadmap/embeds';
import { ChallengePoolStore } from '../../../roadmap/data-access/challenge-pool/challenge-pool.store';
import { RoadmapStore } from '../../../roadmap/data-access/roadmap/roadmap.store';
import {
  NodeCreationWizardComponent,
  type NodeWizardResult,
  type SectionWizardResult,
} from '../../../roadmap/ui/node-creation-wizard/node-creation-wizard.component';
import { GeneralSectionCardComponent } from './general-section-card.component';

function requestErrorMessage(error: HttpErrorResponse, fallback: string, i18n: I18nPort): string {
  const body: unknown = error.error;
  if (typeof body === 'object' && body !== null) {
    if ('message' in body && typeof body.message === 'string') return body.message;
    if ('detail' in body && typeof body.detail === 'string') return body.detail;
  }
  if (error.status === 403) return i18n.t('courses.sectionErrors.forbidden');
  if (error.status === 404) return i18n.t('courses.sectionErrors.notFound');
  if (error.status === 409) return i18n.t('courses.sectionErrors.conflict');
  if (error.status === 428) return i18n.t('courses.sectionErrors.missingVersion');
  return i18n.t(fallback);
}

/** Professor & Student overview with rich course details, gamification HUD, tutors, and section contents. */
@Component({
  selector: 'app-cohort-general-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericSpinner,
    ExternalGroupsPanelComponent,
    SectionDeleteConfirmModalComponent,
    SectionFormModalComponent,
    GeneralSectionCardComponent,
    SectionReorderListComponent,
    RoadmapCourseStatusComponent,
    NodeCreationWizardComponent,
    RouterLink,
    TPipe,
  ],
  template: `
    <section class="general-page-container" [attr.aria-label]="'courses.general.aria' | t">
      @if (canWrite() && cohortId() && !isArchived()) {
        <div class="staff-actions-bar" [attr.aria-label]="'courses.general.staffActions' | t">
          <generic-button variant="gold" size="sm" (click)="openMarketplace()">
            {{ 'courses.general.manageMarketplace' | t }}
          </generic-button>
        </div>
      }

      <app-external-groups-panel [courseId]="cohortId() ?? ''" [canConfigure]="canWrite()" />

      @if (sectionSuccess()) {
        <generic-callout tone="green" [title]="'courses.general.savedTitle' | t">
          <p>{{ sectionSuccess() }}</p>
        </generic-callout>
      }

      <section class="sections-workspace" aria-labelledby="sections-title">
        <header class="workspace-header">
          <div class="workspace-title">
            <span class="title-icon">
              <generic-icon name="folder" [size]="20" />
            </span>
            <div>
              <h3 id="sections-title">{{ 'courses.general.contentTitle' | t }}</h3>
              <p>{{ 'courses.general.contentSubtitle' | t }}</p>
            </div>
          </div>
          @if (canWrite()) {
            <div class="workspace-actions">
              @if (isReorderMode()) {
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="isReordering()"
                  (click)="exitReorder()"
                >
                  {{ 'courses.general.exitReorder' | t }}
                </generic-button>
              } @else {
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="sections().length === 0 || hasSubsections()"
                  (click)="enterReorder()"
                >
                  {{ 'courses.general.reorder' | t }}
                </generic-button>
                <generic-button
                  variant="ghost"
                  size="sm"
                  [routerLink]="['/roadmap/teacher/course', cohortId()]"
                >
                  {{ 'courses.general.roadmapMap' | t }}
                </generic-button>
                <generic-button
                  variant="ghost"
                  size="sm"
                  [routerLink]="['/roadmap/badges', cohortId()]"
                >
                  {{ 'courses.general.roadmapBadges' | t }}
                </generic-button>
                <generic-button variant="primary" size="sm" (click)="openCreateSection()">
                  {{ 'courses.general.newSection' | t }}
                </generic-button>
                <generic-button variant="secondary" size="sm" (click)="openAssistant()">
                  {{ 'courseBuilder.wizard' | t }}
                </generic-button>
              }
            </div>
          }
        </header>

        <!-- Roadmap of the cohort: each section edits its nodes; this syncs the units once. -->
        @if (canWrite() && cohortId(); as id) {
          <app-roadmap-course-status [courseCohortId]="id" />
        }

        @if (sectionActionError()) {
          <div class="workspace-message">
            <generic-callout tone="red" [title]="'courses.general.actionErrorTitle' | t">
              <p>{{ sectionActionError() }}</p>
            </generic-callout>
          </div>
        }
        <p class="sr-only" role="status" aria-live="polite">{{ sectionStatus() }}</p>

        @if (sectionsResource.isLoading() && allSections().length === 0) {
          <div class="loading-state">
            <generic-spinner [label]="'courses.general.loading' | t" />
          </div>
        } @else if (sectionsResource.error()) {
          <div class="workspace-message">
            <generic-callout tone="red" [title]="'courses.general.loadErrorTitle' | t">
              <p>{{ 'courses.general.loadErrorBody' | t }}</p>
              <generic-button variant="ghost" size="sm" (click)="sectionsResource.reload()">
                {{ 'courses.common.retry' | t }}
              </generic-button>
            </generic-callout>
          </div>
        } @else if (isReorderMode()) {
          <div class="reorder-panel">
            <p>{{ 'courses.general.reorderHint' | t }}</p>
            @if (reorderError()) {
              <generic-callout tone="red" [title]="'courses.general.reorderErrorTitle' | t">
                <p>{{ reorderError() }}</p>
              </generic-callout>
            }
            @if (isLoadingOrder()) {
              <div class="loading-state">
                <generic-spinner [label]="'courses.general.loadingOrder' | t" />
              </div>
            } @else {
              <app-section-reorder-list
                [sections]="orderedSections()"
                [busy]="isReordering()"
                (reorder)="onReorder($event)"
              />
            }
          </div>
        } @else if (sections().length === 0) {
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
          <div class="section-list">
            @for (section of sections(); track section.id; let position = $index) {
              <app-general-section-card
                [section]="section"
                [position]="position"
                [subsections]="subsectionsFor(section.id)"
                [allSections]="allSections()"
                [canWrite]="canWrite()"
                [studentView]="isStudent()"
                [completingSectionId]="completingSectionId()"
                [blockedBy]="blockedByById()"
                [completionEligibleSectionIds]="completionEligibleSectionIds()"
                [restrictions]="restrictionSummariesById()"
                [mutatingId]="mutatingSectionId()"
                (action)="handleSectionAction($event.section, $event.item)"
                (completionRequested)="toggleSectionCompletion($event)"
              />
            }
          </div>
        }
      </section>
    </section>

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
    @if (deleteSectionTarget(); as section) {
      <app-section-delete-confirm-modal
        [section]="section"
        [submitting]="isDeletingSection()"
        [error]="sectionDeleteError()"
        (confirmed)="confirmSectionDelete()"
        (cancelled)="cancelSectionDelete()"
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
    .general-page-container {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }
    .staff-actions-bar {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-wrap: wrap;
    }
    .sections-workspace {
      background: var(--tpi-surface);
      border: 1px solid var(--tpi-border);
      border-radius: 12px;
    }
    .workspace-header,
    .workspace-title {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
    .workspace-header {
      justify-content: space-between;
      padding: 1.15rem 1.25rem;
      border-bottom: 1px solid var(--tpi-border);
      background: color-mix(in srgb, var(--tpi-text) 6%, var(--tpi-surface));
    }
    .workspace-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .workspace-message,
    .reorder-panel {
      padding: 1rem 1.25rem;
    }
    .sections-workspace > generic-empty-state {
      display: block;
      padding: 1rem 1.25rem;
    }
    .workspace-message p,
    .reorder-panel p {
      margin: 0;
    }
    .reorder-panel {
      display: grid;
      gap: 1rem;
    }
    .reorder-panel > p {
      color: var(--tpi-text-secondary);
      font-size: 0.85rem;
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
    .workspace-title h3 {
      margin: 0;
      color: var(--tpi-text);
      font-size: 1.05rem;
    }
    .workspace-title p {
      margin: 0.2rem 0 0;
      color: var(--tpi-text-secondary);
      font-size: 0.82rem;
    }
    .title-icon {
      display: grid;
      place-items: center;
      width: 2.35rem;
      height: 2.35rem;
      border-radius: 8px;
      color: var(--tpi-secondary);
      background: color-mix(in srgb, var(--tpi-secondary) 14%, transparent);
    }
    .loading-state {
      display: grid;
      place-items: center;
      padding: 3rem;
    }
    .section-list {
      display: flex;
      flex-direction: column;
      padding: 0.75rem;
      gap: 0.65rem;
    }

    @media (max-width: 560px) {
      .workspace-header {
        align-items: flex-start;
        flex-direction: column;
      }
      .banner-title-row > generic-badge {
        margin-left: 0;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGeneralPageComponent {
  private readonly router = inject(Router);
  private readonly logger = inject(LoggerService);
  private readonly facade = inject(CohortContextFacade);
  private readonly cohortGroupsService = inject(CohortGroupsService);
  private readonly restrictionsService = inject(SectionRestrictionsService);
  private readonly sectionsService = inject(SectionsService);
  private readonly i18n = inject(I18nPort);
  protected readonly roadmapStore = inject(RoadmapStore);

  /** Files and links of a unit, read from Courses: a reading node links to one of them. */
  readonly materialsOf = (sectionId: string) => this.roadmapStore.materialChoicesOf(sectionId);
  protected readonly challengePoolStore = inject(ChallengePoolStore);
  /** Node assistant, opened from the sections workspace (outside the units). */
  readonly assistantOpen = signal(false);
  /** A node is being created from the assistant: a second click must not create it again. */
  readonly assistantSaving = signal(false);
  readonly cohort = this.facade.cohort;
  readonly canWrite = this.facade.canWrite;
  readonly isStudent = this.facade.isStudent;
  readonly isArchived = this.facade.isArchived;

  /** Identifier of the active cohort, derived from the shared cohort context. */
  readonly cohortId = computed(() => this.cohort()?.id);

  /** Restriction summaries are visible only to the teaching staff. */
  readonly canViewRestrictions = computed(() => {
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
  readonly sections = computed<SectionResponse[]>(() =>
    this.allSections()
      .filter(section => !section.parentSectionId)
      .sort((left, right) => left.orderIndex - right.orderIndex),
  );
  private readonly subsectionsByParent = computed(() => {
    const grouped = new Map<string, SectionResponse[]>();
    for (const section of this.allSections()) {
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
    this.canViewRestrictions() ? this.cohortId() : undefined,
  );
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
  readonly subsectionParent = signal<SectionResponse | null>(null);
  readonly mutatingSectionId = signal<string | null>(null);
  /** A student completion mutation currently in flight. */
  readonly completingSectionId = signal<string | null>(null);
  readonly deleteSectionTarget = signal<SectionResponse | null>(null);
  readonly isDeletingSection = signal(false);
  readonly sectionDeleteError = signal('');
  readonly isReorderMode = signal(false);
  readonly isLoadingOrder = signal(false);
  readonly orderedSections = signal<SectionResponse[]>([]);
  readonly isReordering = signal(false);
  readonly reorderError = signal('');

  constructor() {
    effect(() => {
      this.cohortId();
      this.lastLoadedSections.set([]);
      this.isReorderMode.set(false);
      this.orderedSections.set([]);
    });

    effect(() => {
      const page = this.sectionsResource.value();
      if (page) this.lastLoadedSections.set(page.content);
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
    const [year, month, day] = value.slice(0, 10).split('-');
    return year && month && day ? `${day}/${month}/${year}` : value;
  }

  /** Returns the direct children of one root section in sibling order. */
  subsectionsFor(sectionId: string): readonly SectionResponse[] {
    return this.subsectionsByParent().get(sectionId) ?? [];
  }

  handleSectionAction(section: SectionResponse, item: GenericMenuItem): void {
    if (item.id === 'view') {
      this.openSectionView(section);
      return;
    }
    if (item.id === 'add-resource') {
      this.openSectionResources(section);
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
      error: (error: HttpErrorResponse) => {
        if (error.status === 401) {
          return;
        }
        this.sectionActionError.set(
          error.status === 403 || error.status === 404
            ? this.i18n.t('courses.general.completionChangedError')
            : this.i18n.t('courses.general.completionUpdateError'),
        );
        if (error.status === 403 || error.status === 404) {
          this.refreshSectionsAfterCompletion();
        }
      },
    });
  }

  private refreshSectionsAfterCompletion(): void {
    this.sectionsService.invalidateListingCache();
    this.sectionsResource.reload();
  }

  openCreateSection(): void {
    if (!this.canWrite()) return;
    this.sectionCreateError.set('');
    this.subsectionParent.set(null);
    this.isCreateSectionOpen.set(true);
  }

  depthOf(section: SectionResponse): number {
    const sectionsById = new Map(this.allSections().map(s => [s.id, s]));
    let depth = 1;
    let curr = section;
    const visited = new Set<string>([curr.id]);
    while (curr.parentSectionId && depth < 10) {
      const parent = sectionsById.get(curr.parentSectionId);
      if (!parent || visited.has(parent.id)) break;
      visited.add(parent.id);
      curr = parent;
      depth++;
    }
    return depth;
  }

  openCreateSubsection(parent: SectionResponse): void {
    if (!this.canWrite() || this.depthOf(parent) > 5) return;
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
          this.sectionsResource.reload();
        },
        error: (error: HttpErrorResponse) =>
          this.sectionCreateError.set(
            requestErrorMessage(error, 'courses.general.createError', this.i18n),
          ),
      });
  }

  openSectionSettings(section: SectionResponse): void {
    const cohortId = this.cohortId();
    if (!cohortId) return;
    void this.router.navigate([
      '/courses',
      cohortId,
      'general',
      'sections',
      section.id,
      'settings',
    ]);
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
    void this.router.navigate(['/roadmap/play', cohortId, section.id]);
  }

  openSectionResources(section: SectionResponse): void {
    const cohortId = this.cohortId();
    if (!cohortId) return;
    void this.router.navigate(
      ['/courses', cohortId, 'general', 'sections', section.id, 'settings'],
      { queryParams: { tab: 'resources' } },
    );
  }

  toggleSectionVisibility(section: SectionResponse): void {
    if (!this.canWrite() || this.mutatingSectionId()) return;
    const isVisible = !section.isVisible;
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
          this.sectionsResource.reload();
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
          this.sectionsResource.reload();
        },
        error: (error: HttpErrorResponse) =>
          this.sectionDeleteError.set(
            requestErrorMessage(error, 'courses.general.deleteError', this.i18n),
          ),
      });
  }

  enterReorder(): void {
    const cohortId = this.cohortId();
    if (!this.canWrite() || !cohortId || this.hasSubsections()) return;
    this.isReorderMode.set(true);
    this.isLoadingOrder.set(true);
    this.reorderError.set('');
    this.sectionsService
      .getAllActiveSections(cohortId)
      .pipe(finalize(() => this.isLoadingOrder.set(false)))
      .subscribe({
        next: sections => this.orderedSections.set(sections),
        error: (error: HttpErrorResponse) =>
          this.reorderError.set(
            requestErrorMessage(error, 'courses.general.loadOrderError', this.i18n),
          ),
      });
  }

  exitReorder(): void {
    if (this.isReordering()) return;
    this.isReorderMode.set(false);
    this.orderedSections.set([]);
    this.reorderError.set('');
    this.sectionsResource.reload();
  }

  onReorder(event: SectionReorderEvent): void {
    const cohortId = this.cohortId();
    if (!this.canWrite() || !cohortId || this.isReordering()) return;
    const previous = this.orderedSections();
    const byId = new Map(previous.map(section => [section.id, section]));
    this.orderedSections.set(
      event.orderedIds
        .map(id => byId.get(id))
        .filter((section): section is SectionResponse => section !== undefined),
    );
    this.isReordering.set(true);
    this.reorderError.set('');
    this.sectionsService
      .reorderSections(cohortId, event.orderedIds)
      .pipe(finalize(() => this.isReordering.set(false)))
      .subscribe({
        next: () => this.sectionStatus.set(event.message),
        error: (error: HttpErrorResponse) => {
          this.orderedSections.set(previous);
          this.reorderError.set(
            requestErrorMessage(error, 'courses.general.saveOrderError', this.i18n),
          );
        },
      });
  }

  openMarketplace(): void {
    const currentCohortId = this.cohortId();
    if (currentCohortId && !this.isArchived()) {
      void this.router.navigate(['/marketplace/manage', currentCohortId]);
    }
  }
}
