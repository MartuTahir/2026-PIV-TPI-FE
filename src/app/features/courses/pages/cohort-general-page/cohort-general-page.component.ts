import {
  CdkDrag,
  CdkDragDrop,
  CdkDragPlaceholder,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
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
  GenericButtonStyle,
  GenericCallout,
  GenericDropdown,
  GenericEmptyState,
  GenericIcon,
  GenericMenuItem,
  GenericSpinner,
  type GenericIconName,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { LoggerService } from '../../../../core/logger/logger.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortGroupsService } from '../../data-access/cohort-groups.service';
import { readCohortSettings } from '../../data-access/cohort-settings.models';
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
import { ExternalGroupsService } from '../../../notifications/data-access/services/external-groups.service';
import type { ExternalGroupView } from '../../../notifications/data-access/external-groups.model';
import { SectionDeleteConfirmModalComponent } from '../../ui/section-delete-confirm-modal/section-delete-confirm-modal.component';
import {
  SectionFormModalComponent,
  SectionFormValue,
} from '../../ui/section-form-modal/section-form-modal.component';
import { RoadmapCourseStatusComponent } from '../../../roadmap/embeds';
import { ChallengePoolStore } from '../../../roadmap/data-access/challenge-pool/challenge-pool.store';
import { RoadmapStore } from '../../../roadmap/data-access/roadmap/roadmap.store';
import type { MaterialChoices } from '../../../roadmap/data-access/roadmap/roadmap.models';
import {
  NodeCreationWizardComponent,
  type NodeWizardResult,
  type SectionWizardResult,
} from '../../../roadmap/ui/node-creation-wizard/node-creation-wizard.component';
import { COURSES_HELP_TOPICS } from '../../help-topics';
import { GeneralSectionCardComponent } from './general-section-card.component';

export interface CohortDisplayLink {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  readonly url: string;
  readonly icon: GenericIconName;
}

function resolveJoinUrl(
  view: ExternalGroupView | undefined,
  network: 'telegram' | 'discord',
): string | null {
  if (!view) return null;
  const url = network === 'telegram' ? view.telegram_join_url : view.discord_join_url;
  return url && url.trim().length > 0 ? url : null;
}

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
    CdkDropList,
    CdkDrag,
    CdkDragPlaceholder,
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericDropdown,
    GenericEmptyState,
    GenericIcon,
    GenericSpinner,
    SectionDeleteConfirmModalComponent,
    SectionFormModalComponent,
    GeneralSectionCardComponent,
    RoadmapCourseStatusComponent,
    NodeCreationWizardComponent,
    HelpHintComponent,
    TPipe,
  ],
  template: `
    <section class="general-page-container" [attr.aria-label]="'courses.general.aria' | t">
      @if (courseLinks().length > 0) {
        <section
          class="course-links-card"
          [attr.aria-label]="'courses.general.courseLinksAria' | t"
        >
          <header class="course-links-header">
            <span class="links-title-icon">
              <generic-icon name="link" [size]="16" />
            </span>
            <span class="course-links-title">{{ 'courses.general.courseLinksTitle' | t }}</span>
          </header>
          <div class="course-links-grid">
            @for (link of courseLinks(); track link.id) {
              <a
                class="course-link-chip"
                [href]="link.url"
                target="_blank"
                rel="noopener noreferrer"
                [attr.title]="link.description || link.name"
              >
                <span class="chip-icon">
                  <generic-icon [name]="link.icon" [size]="14" />
                </span>
                <span class="chip-text">
                  <strong class="chip-name">{{ link.name }}</strong>
                  @if (link.description) {
                    <span class="chip-desc">{{ link.description }}</span>
                  }
                </span>
              </a>
            }
          </div>
        </section>
      }

      @if (sectionSuccess()) {
        <generic-callout tone="green" [title]="'courses.general.savedTitle' | t">
          <p>{{ sectionSuccess() }}</p>
        </generic-callout>
      }

      <div class="course-content-block">
        @if (sections().length > 0 || canWrite()) {
          <header class="content-header">
            <div class="content-heading">
              <div class="title-row">
                <h2 class="content-title">{{ 'courses.general.contentTitle' | t }}</h2>
                @if (isStudent()) {
                  <app-help-hint [topic]="help.lockedSections" />
                } @else {
                  <app-help-hint [topic]="help.sectionVisibility" />
                }
              </div>
              @if (contentSummary()) {
                <p class="content-summary">{{ contentSummary() }}</p>
              }
            </div>
            @if (canWrite()) {
              <div class="content-header-actions">
                <generic-button variant="primary" size="sm" (click)="openCreateSection()">
                  {{ 'courses.general.newSection' | t }}
                </generic-button>
                <generic-dropdown
                  [label]="'courses.general.moreActions' | t"
                  align="right"
                  [items]="workspaceItems()"
                  (itemSelect)="onWorkspaceAction($event)"
                />
              </div>
            } @else if (isStudent() && cohortId(); as id) {
              <!-- The student's own badges of the course: earned (why and when) and pending -->
              <div class="content-header-actions">
                <a
                  genericButton
                  variant="secondary"
                  size="sm"
                  [routerLink]="['/roadmap/badges', id]"
                >
                  {{ 'courses.general.myBadges' | t }}
                </a>
              </div>
            }
            }
          </header>
        }

        <!-- Roadmap of the cohort: each section edits its nodes; this syncs the units once. -->
        @if (canWrite() && cohortId(); as id) {
          <app-roadmap-course-status [courseCohortId]="id" />
        }

        @if (reorderError()) {
          <div class="workspace-message">
            <generic-callout tone="red" [title]="'courses.general.reorderErrorTitle' | t">
              <p>{{ reorderError() }}</p>
            </generic-callout>
          </div>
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
          <div
            class="section-list"
            cdkDropList
            [cdkDropListDisabled]="!canWrite() || isReordering()"
            (cdkDropListDropped)="onSectionDrop($event)"
          >
            @for (section of sections(); track section.id; let position = $index) {
              <div
                class="section-item"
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
                  (action)="handleSectionAction($event.section, $event.item)"
                  (completionRequested)="toggleSectionCompletion($event)"
                />
              </div>
            }
          </div>
        }
      </div>
    </section>

    @if (canWrite()) {
      <aside class="assistant-fab-container">
        <generic-button
          variant="primary"
          size="md"
          class="assistant-fab"
          [attr.aria-label]="'courseBuilder.wizard' | t"
          (click)="openAssistant()"
        >
          <generic-icon name="bot" [size]="18" />
          <span>{{ 'courseBuilder.wizard' | t }}</span>
        </generic-button>
      </aside>
    }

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
      gap: var(--page-gap);
      width: 100%;
    }
    .course-links-card {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      padding: 0.85rem 1rem;
      border: 1px solid var(--tpi-border);
      border-radius: 8px;
      background: var(--tpi-surface);
      max-width: 100%;
      min-width: 0;
      overflow: hidden;
      box-sizing: border-box;
    }
    .course-links-header {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      color: var(--tpi-text);
      font-weight: 600;
      font-size: 0.88rem;
    }
    .links-title-icon {
      display: grid;
      place-items: center;
      color: var(--tpi-primary);
    }
    .course-links-title {
      letter-spacing: 0.01em;
    }
    .course-links-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 0.6rem;
      max-width: 100%;
      min-width: 0;
    }
    .course-link-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.4rem 0.75rem;
      border: 1px solid var(--tpi-border);
      border-radius: 6px;
      background: var(--tpi-bg);
      color: var(--tpi-text);
      text-decoration: none;
      font-size: 0.85rem;
      max-width: 100%;
      min-width: 0;
      box-sizing: border-box;
      transition:
        border-color 0.15s ease,
        background 0.15s ease;
    }
    .course-link-chip:hover {
      border-color: var(--tpi-primary);
      background: color-mix(in srgb, var(--tpi-primary) 8%, var(--tpi-bg));
    }
    .course-link-chip:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }
    .chip-icon {
      display: grid;
      place-items: center;
      color: var(--tpi-primary);
      flex-shrink: 0;
    }
    .chip-text {
      display: inline-flex;
      flex-direction: column;
      line-height: 1.2;
      min-width: 0;
      max-width: 100%;
      overflow: hidden;
    }
    .chip-name {
      font-weight: 500;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .chip-desc {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary);
      overflow-wrap: anywhere;
      word-break: break-word;
      white-space: normal;
    }
    .course-content-block {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
    }
    .content-header {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
      padding-bottom: 0.5rem;
      border-bottom: 1px solid var(--tpi-border);
    }
    .content-heading {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
      min-width: 0;
    }
    .title-row {
      display: flex;
      flex-shrink: 0;
      align-items: center;
      gap: var(--space-1);
      min-width: 0;
    }
    .content-title {
      margin: 0;
      font-size: var(--fs-h2);
      font-weight: 700;
      color: var(--tpi-text);
      letter-spacing: -0.01em;
    }
    .content-summary {
      margin: 0;
      font-size: var(--fs-small);
      color: var(--tpi-text-secondary);
    }
    .content-header-actions {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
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
      .content-header {
        align-items: flex-start;
      }
      .assistant-fab-container {
        bottom: 1rem;
        right: 1rem;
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
  private readonly externalGroupsApi = inject(ExternalGroupsService);
  private readonly i18n = inject(I18nPort);
  protected readonly roadmapStore = inject(RoadmapStore);

  /** Files and links of a unit, read from Courses: a reading node links to one of them. */
  readonly materialsOf = (sectionId: string): MaterialChoices =>
    this.roadmapStore.materialChoicesOf(sectionId);
  protected readonly challengePoolStore = inject(ChallengePoolStore);
  /** Node assistant, opened from the sections workspace (outside the units). */
  readonly assistantOpen = signal(false);
  /** A node is being created from the assistant: a second click must not create it again. */
  readonly assistantSaving = signal(false);
  readonly cohort = this.facade.cohort;
  readonly canWrite = this.facade.canWrite;
  readonly isStudent = this.facade.isStudent;
  /** Help of the course content: the teaching staff sees visibility, a student sees locks. */
  protected readonly help = COURSES_HELP_TOPICS;
  readonly isArchived = this.facade.isArchived;

  /** Identifier of the active cohort, derived from the shared cohort context. */
  readonly cohortId = computed(() => this.cohort()?.id);

  private readonly courseIdSignal = computed(() => this.cohortId() ?? '');
  readonly externalGroupsResource = this.externalGroupsApi.watch(this.courseIdSignal);
  /**
   * External groups of the course, or nothing while Notifications fails: a resource in error
   * throws when its value is read, and that would leave the whole General tab without content.
   */
  private readonly externalGroups = computed(() =>
    this.externalGroupsResource.error() ? undefined : this.externalGroupsResource.value(),
  );
  readonly telegramJoinUrl = computed(() => resolveJoinUrl(this.externalGroups(), 'telegram'));
  readonly discordJoinUrl = computed(() => resolveJoinUrl(this.externalGroups(), 'discord'));

  /** Aggregated links and external channels (Telegram, Discord, general course links). */
  readonly courseLinks = computed<readonly CohortDisplayLink[]>(() => {
    const list: CohortDisplayLink[] = [];
    const settings = readCohortSettings(this.cohort()?.settings);
    for (const link of settings.generalLinks) {
      if (link.url.trim()) {
        list.push({
          id: link.id || link.url,
          name: link.name.trim() || link.url,
          description: link.description?.trim(),
          url: link.url,
          icon: 'link',
        });
      }
    }
    const telegram = this.telegramJoinUrl();
    if (telegram) {
      list.push({
        id: 'telegram',
        name: this.i18n.t('courses.links.telegramGroup'),
        url: telegram,
        icon: 'chat',
      });
    }
    const discord = this.discordJoinUrl();
    if (discord) {
      list.push({
        id: 'discord',
        name: this.i18n.t('courses.links.discordGroup'),
        url: discord,
        icon: 'chat',
      });
    }
    return list;
  });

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

  /**
   * Compact "N units · M activities" summary shown under the content heading. The activities are
   * the roadmap nodes living inside the units (Courses no longer counts them per section, since the
   * content of a unit is its roadmap nodes).
   */
  readonly contentSummary = computed<string>(() => {
    this.i18n.lang();
    const units = this.sections().length;
    const activities = this.roadmapStore
      .sections()
      .reduce((total, section) => total + section.activities.length, 0);
    if (units === 0 && activities === 0) return '';
    return this.i18n.t('courses.general.contentSummary', { units, activities });
  });

  /** Secondary actions grouped under "More actions" so the primary CTA stays alone. */
  readonly workspaceItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'roadmap-map', label: this.i18n.t('courses.general.roadmapMap') },
      { id: 'roadmap-badges', label: this.i18n.t('courses.general.roadmapBadges') },
    ];
  });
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

  /** State for reordering units. */
  readonly isReordering = signal(false);
  readonly isDraggingSection = signal(false);
  readonly reorderError = signal('');

  constructor() {
    effect(() => {
      this.cohortId();
      this.lastLoadedSections.set([]);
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

  /** Returns the direct children of one section in sibling order. */
  readonly subsectionsFor = (sectionId: string): readonly SectionResponse[] =>
    this.subsectionsByParent().get(sectionId) ?? [];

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

  /** Computes the nesting depth of a section (1 for root, 2 for direct child, etc.). */
  getSectionDepth(section: SectionResponse): number {
    let depth = 1;
    let current = section;
    const byId = new Map(this.allSections().map(s => [s.id, s]));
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

  /** Runs a "More actions" entry: the roadmap map or the badge catalog of the cohort. */
  onWorkspaceAction(item: GenericMenuItem): void {
    const cohortId = this.cohortId();
    if (!cohortId) return;
    if (item.id === 'roadmap-map') {
      void this.router.navigate(['/roadmap/teacher/course', cohortId]);
      return;
    }
    if (item.id === 'roadmap-badges') {
      void this.router.navigate(['/roadmap/badges', cohortId]);
    }
  }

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

  onSectionDragStarted(): void {
    this.isDraggingSection.set(true);
  }

  onSectionDragEnded(): void {
    this.isDraggingSection.set(false);
  }

  onSectionDrop(event: CdkDragDrop<SectionResponse[]>): void {
    this.isDraggingSection.set(false);
    const cohortId = this.cohortId();
    if (!cohortId || !this.canWrite() || this.isReordering()) return;
    if (event.previousIndex === event.currentIndex) return;

    const currentSections = [...this.sections()];
    moveItemInArray(currentSections, event.previousIndex, event.currentIndex);
    const orderedIds = currentSections.map(s => s.id);

    this.isReordering.set(true);
    this.reorderError.set('');

    this.sectionsService
      .reorderSections(cohortId, orderedIds)
      .pipe(finalize(() => this.isReordering.set(false)))
      .subscribe({
        next: () => {
          this.sectionStatus.set(this.i18n.t('courses.general.saveOrderSuccess'));
          this.sectionsResource.reload();
        },
        error: (error: HttpErrorResponse) => {
          this.reorderError.set(
            requestErrorMessage(error, 'courses.general.saveOrderError', this.i18n),
          );
        },
      });
  }
}
