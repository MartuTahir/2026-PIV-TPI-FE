import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  untracked,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { Router } from '@angular/router';

import { finalize, forkJoin } from 'rxjs';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericModal,
  GenericPageLoading,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
<<<<<<< HEAD
import { TPipe } from '../../../../core/i18n';
=======
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
>>>>>>> origin/develop
import type { LeaveConfirmable } from '../../../../core/guards/unsaved-changes.guard';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
<<<<<<< HEAD
=======
import { PermissionsService } from '../../../../core/services/permissions.service';
>>>>>>> origin/develop
import { safeReturnUrl } from '../../../../core/utils/safe-return-url';
import { scrollPageToTop } from '../../../../core/utils/scroll-to-top';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { CourseContentService } from '../../../courses/data-access/course-content.service';
import {
  CatalogManageService,
  mapOffer,
} from '../../../marketplace/data-access/catalog-manage.service';
import type { CourseCatalogManageOffer } from '../../../marketplace/data-access/catalog-manage.models';
<<<<<<< HEAD
import { withSubsections } from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import {
  NO_PREREQUISITE_OPTIONS,
  prerequisiteOptionsForNewNode,
} from '../../domain/prerequisite-options';
import { flatRule } from '../../domain/rule-tree';
import { newNodeFromEditor } from '../../ui/entity-editor-dialog/editor-mappers';
=======
import { isEditableActivity, withSubsections } from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { NodeDraftStorage, type NodeDraft } from '../../data-access/node-draft/node-draft.storage';
import {
  NO_PREREQUISITE_OPTIONS,
  prerequisiteOptionsForNewNode,
  prerequisiteOptionsOf,
} from '../../domain/prerequisite-options';
import { flatRule, ruleLeavesTyped } from '../../domain/rule-tree';
import { savedNodeRuleOf } from '../../domain/graph-editor-projection';
import { nodeRuleCandidates } from '../../domain/unlock-rules';
import {
  editedNodeFromEditor,
  newNodeFromEditor,
} from '../../ui/entity-editor-dialog/editor-mappers';
>>>>>>> origin/develop
import {
  EntityEditorDialogComponent,
  type EditorResult,
  type NodeEditorTab,
} from '../../ui/entity-editor-dialog/entity-editor-dialog.component';

/**
 * «Añadir contenido → Actividad o recurso» as a page, like the challenge node page: the node
 * editor the side panel used keeps every option it has (file, link, video, HTML or Markdown page,
 * availability, rules) and is hosted here inline, its tabs drawn as the steps beside the title.
 * The node is created at the end of its unit, as the panel did, and the page goes back to the course.
 */
@Component({
  selector: 'app-content-node-create-page',
  imports: [
    EntityEditorDialogComponent,
<<<<<<< HEAD
=======
    ErrorStateComponent,
>>>>>>> origin/develop
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericConfirmModal,
    GenericModal,
    GenericPageLoading,
    OverlayFocusDirective,
    PageComponent,
    TPipe,
  ],
  templateUrl: './content-node-create-page.component.html',
  styleUrl: './content-node-create-page.component.css',
  // The step strip is projected into the page header: its rules are scoped by the host tag.
  encapsulation: ViewEncapsulation.None,
  host: {
    '(window:beforeunload)': 'onBeforeUnload($event)',
    'data-hide-course-header': '',
    'data-hide-course-nav': '',
<<<<<<< HEAD
=======
    // Like the challenge node page: the steps fit the window, so the course layout adds no
    // full-window height below them (that empty space made every step scroll).
    'data-fit-viewport': '',
>>>>>>> origin/develop
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContentNodeCreatePageComponent implements LeaveConfirmable {
  private readonly router = inject(Router);
<<<<<<< HEAD
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly facade = inject(CohortContextFacade);
=======
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly facade = inject(CohortContextFacade);
  readonly permissions = inject(PermissionsService);
>>>>>>> origin/develop
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly marketCatalog = inject(CatalogManageService);
  private readonly contents = inject(CourseContentService);
  readonly store = inject(RoadmapStore);
<<<<<<< HEAD
=======
  private readonly drafts = inject(NodeDraftStorage);
>>>>>>> origin/develop

  /** Route `:cohortId`. */
  readonly cohortId = input.required<string>();
  /** Route `:sectionId`: the Courses section; absent for a unit that exists only in its roadmap. */
  readonly sectionId = input<string>();
<<<<<<< HEAD
  /** Query `nodeUnitId`: the roadmap unit the node goes into. */
  readonly nodeUnitId = input<string>();
=======
  readonly nodeId = input<string>();
  readonly resumeNodeDraft = input<string>();
  readonly resourceId = input<string>();
  readonly resourceTitle = input<string>();
  readonly resourceUrl = input<string>();
  readonly resourceType = input<'FILE' | 'LINK' | 'VIDEO_EXTERNAL' | 'GITHUB_REPO'>();
  readonly resourceFormat = input<'html' | 'markdown'>();
  readonly openRichFormat = input<'html' | 'markdown'>();
  readonly repositoryId = input<string>();
  readonly draft = signal<NodeDraft | null>(null);
  /** Query `nodeUnitId`: the roadmap unit the node goes into. */
  readonly nodeUnitId = input<string>();
  readonly roadmapId = input<string>();
  readonly group = input<string>();
  readonly prerequisiteId = input<string>();
  readonly prerequisiteKind = input<'node' | 'section'>();
>>>>>>> origin/develop
  /** Query `returnUrl`: the course page the teacher came from. */
  readonly returnUrl = input<string>();

  /** The editor hosted by the page: it owns the form, its tabs are this page's steps. */
  protected readonly editor = viewChild(EntityEditorDialogComponent);

  /**
   * The unit the node goes into: the one the page was sent with or, when this page's own store does
   * not have it (a subsection created a moment ago), the one of the Courses section in the route.
   */
  readonly unit = computed(() => {
<<<<<<< HEAD
=======
    const nodeId = this.nodeId();
    if (nodeId)
      return withSubsections(this.store.sections()).find(unit =>
        unit.activities.some(node => node.id === nodeId),
      );
>>>>>>> origin/develop
    const id = this.nodeUnitId();
    const byId = id ? this.store.sectionById(id) : undefined;
    if (byId) return byId;
    const courseSectionId = this.sectionId();
    return courseSectionId
      ? withSubsections(this.store.sections()).find(
          unit => unit.courseSectionId === courseSectionId,
        )
      : undefined;
  });
  readonly loading = computed(
    () =>
      (this.store.roadmapStatus() !== 'ready' && this.store.roadmapStatus() !== 'error') ||
      this.store.sectionSync().status === 'syncing',
  );
<<<<<<< HEAD
  readonly unitMissing = computed(() => !this.loading() && !this.unit());
  readonly canWrite = this.facade.canWrite;
=======
  readonly node = computed(() => this.unit()?.activities.find(node => node.id === this.nodeId()));
  readonly nodeMissing = computed(
    () => !!this.nodeId() && !this.loading() && (!this.node() || !isEditableActivity(this.node()!)),
  );
  readonly unitMissing = computed(() => !this.loading() && !this.unit() && !this.nodeId());
  readonly nodeRule = computed(() =>
    this.node() ? savedNodeRuleOf(this.node()!, this.store.connections()) : undefined,
  );
  readonly ruleIds = computed(() =>
    this.nodeRule()
      ? ruleLeavesTyped(this.nodeRule()!, 'node')
          .filter(leaf => leaf.kind === 'node')
          .map(leaf => leaf.id)
      : [],
  );
  readonly ruleCandidates = computed(() =>
    this.nodeId()
      ? nodeRuleCandidates(this.store.sections(), this.store.connections(), this.nodeId()!)
      : [],
  );
  readonly canWrite = computed(
    () =>
      this.facade.canWrite() ||
      (this.permissions.can('editRoadmap') &&
        !!this.facade.cohort() &&
        !this.facade.isLoading() &&
        !this.facade.error() &&
        !this.facade.isArchived()),
  );
>>>>>>> origin/develop
  readonly aiEnabled = computed(() => this.facade.cohort()?.aiEnabled !== false);
  readonly currentUserId = computed(() => this.auth.currentUser()?.id ?? null);
  readonly isAdmin = this.tokenStore.isAdmin;

  readonly exitUrl = computed(
    () => safeReturnUrl(this.returnUrl() ?? null) ?? `/courses/${this.cohortId()}/general`,
  );
  /** The way back as an address with its query and its fragment, so the course opens where it was. */
<<<<<<< HEAD
  readonly backLink = computed(() => this.router.parseUrl(this.exitUrl()));
=======
  readonly backLink = computed(() => this.router.parseUrl(this.returnWithSelection()));
>>>>>>> origin/develop

  /** Courses section the files of the new reading are published in. */
  readonly courseSectionId = computed(() => this.sectionId() ?? this.unit()?.courseSectionId ?? '');
  readonly materials = computed(() => this.store.materialChoicesOf(this.unit()?.id ?? ''));
  readonly ruleOptions = computed(() => {
<<<<<<< HEAD
=======
    if (this.nodeId())
      return prerequisiteOptionsOf(this.store.sections(), this.store.connections(), this.nodeId()!);
>>>>>>> origin/develop
    const unitId = this.unit()?.id;
    return unitId
      ? prerequisiteOptionsForNewNode(this.store.sections(), this.store.connections(), unitId)
      : NO_PREREQUISITE_OPTIONS;
  });

  private readonly marketOffers = this.marketCatalog.catalogResource(
    () => this.store.courseCohortId() ?? undefined,
  );
  /** Offers of the course catalog, with the name and effect the teacher picks from. */
  readonly itemOffers = computed<CourseCatalogManageOffer[]>(() => {
    if (this.marketOffers.error()) return [];
    return (this.marketOffers.value() ?? []).map(mapOffer);
  });

  /** The node is being created: a second «Guardar» must not create it twice. */
  readonly saving = signal(false);
<<<<<<< HEAD
=======
  readonly saveError = signal('');
  readonly pendingTurnOff = signal<EditorResult | null>(null);
>>>>>>> origin/develop
  readonly pendingNavigation = signal<{ url: string } | null>(null);
  /** The resources are being deleted before leaving. */
  readonly removingResources = signal(false);
  readonly removalFailed = signal(false);

  /**
   * Files and links published from this page and not linked to a node: publishing is immediate in
   * Courses, so leaving without saving the node would leave them behind as loose resources.
   */
  readonly sessionResources = computed(() => this.editor()?.publishedResources() ?? []);
  readonly sessionResourceNames = computed(() =>
    this.sessionResources()
      .map(resource => resource.title)
      .join(', '),
  );
  private leaveConfirmed = false;
  /** The unit is looked up in Courses once: a section that has none is not in the course. */
  private syncTried = false;

  /** Position of the step the editor is on. */
  readonly activeIndex = computed(() => {
    const editor = this.editor();
    if (!editor) return 0;
    return Math.max(
      0,
      editor.tabs().findIndex(tab => tab.id === editor.activeTab()),
    );
  });

  constructor() {
    // The shell scrolls inside, so a page opened from a long one would keep its scroll: the page
    // starts at its top, and again once it has loaded and grown.
    effect(() => {
      this.loading();
      untracked(() =>
        afterNextRender(() => scrollPageToTop(this.host.nativeElement), {
          injector: this.injector,
        }),
      );
    });
    // This route has its own store: open the course, then read the files its unit can link.
<<<<<<< HEAD
    effect(() => this.store.ensureOpen(this.cohortId()));
=======
    effect(() => {
      const cohortId = this.cohortId();
      const roadmapId = this.roadmapId();
      const group = this.group();
      untracked(() => {
        if (roadmapId) this.store.open(cohortId, roadmapId);
        else this.store.ensureOpen(cohortId);
        if (group) this.store.selectGroup(group);
      });
    });
>>>>>>> origin/develop
    // A subsection created a moment ago has no unit yet: Courses is synced once to bring it in, as
    // the course page does before sending the teacher here.
    effect(() => {
      if (this.store.roadmapStatus() !== 'ready' || this.unit() || this.syncTried) return;
      this.syncTried = true;
      untracked(() => this.store.syncSections({ quiet: true }));
    });
    effect(() => {
      if (this.unit()) untracked(() => this.store.loadMaterials());
    });
<<<<<<< HEAD
=======
    effect(() => {
      const unit = this.unit();
      if (unit && this.resumeNodeDraft() === '1' && !this.draft()) {
        const draft = this.drafts.take(unit.id);
        if (draft) untracked(() => this.draft.set(draft));
      }
    });
>>>>>>> origin/develop
    // The window of availability is the whole step: show it open instead of a closed card.
    effect(() => {
      const editor = this.editor();
      if (editor) untracked(() => editor.setGroupOpen('retries', true));
    });
  }

  /**
   * Opens the step the teacher clicked in the strip beside the title. Going back is always free;
   * going forward asks for the same as «Siguiente»: the editor shows what the step is missing.
   */
  goToStep(id: string): void {
    const editor = this.editor();
    if (!editor) return;
    const tabs = editor.tabs();
    const target = tabs.findIndex(tab => tab.id === id);
    if (target < 0) return;
<<<<<<< HEAD
    if (target > this.activeIndex() && !editor.canAdvance()) {
=======
    if (!this.nodeId() && target > this.activeIndex() && !editor.canAdvance()) {
>>>>>>> origin/develop
      editor.nextStep();
      return;
    }
    editor.activeTab.set(id as NodeEditorTab);
  }

  /** Creates the node at the end of its unit, with the rule only if the teacher opened the rules. */
<<<<<<< HEAD
  onSave(result: EditorResult): void {
    const unit = this.unit();
    if (!unit || this.saving() || !result.title.trim()) return;
    this.saving.set(true);
    const done = (): void => {
      this.saving.set(false);
      this.leaveTo(this.exitUrl());
=======
  onSave(result: EditorResult, confirmed = false): void {
    const unit = this.unit();
    if (!unit || this.saving() || !result.title.trim()) return;
    const current = this.node();
    if (this.nodeId()) {
      if (!current || !isEditableActivity(current)) return;
      if (
        !confirmed &&
        result.available === false &&
        (current.available ?? true) &&
        this.store.requirersOf(current.id).length
      ) {
        this.pendingTurnOff.set(result);
        return;
      }
      this.saving.set(true);
      this.saveError.set('');
      this.store.saveNodeEdit(
        unit.id,
        current,
        editedNodeFromEditor(result, current),
        result,
        () => {
          this.saving.set(false);
          this.leaveTo(this.returnWithSelection());
        },
        error => {
          this.saving.set(false);
          this.saveError.set(
            this.store.failureMessage(error, this.i18n.t('graphEditor.nodeActions.saveFailed')),
          );
        },
        { inlineError: true },
      );
      return;
    }
    this.saving.set(true);
    const done = (created?: { id: string }): void => {
      this.saving.set(false);
      const tree = this.router.parseUrl(this.exitUrl());
      if (
        created &&
        tree.root.children['primary']?.segments.some(segment => segment.path === 'map')
      ) {
        tree.queryParams = { ...tree.queryParams, select: created.id };
      }
      this.leaveTo(this.router.serializeUrl(tree));
>>>>>>> origin/develop
    };
    const failed = (): void => this.saving.set(false);
    if (result.ruleIds === undefined) {
      this.store.addActivityAfterPrevious(unit.id, newNodeFromEditor(result), done, failed);
    } else {
      this.store.addActivityAt(
        unit.id,
        newNodeFromEditor(result),
        '__end',
        done,
        failed,
        result.rule ?? flatRule(result.ruleMode ?? 'AND', result.ruleIds),
      );
    }
  }

<<<<<<< HEAD
=======
  readonly turnOffMessage = computed(() =>
    this.store
      .requirersOf(this.nodeId() ?? '')
      .map(node => node.name)
      .join(', '),
  );

  confirmTurnOff(): void {
    const result = this.pendingTurnOff();
    this.pendingTurnOff.set(null);
    if (result) this.onSave(result, true);
  }

  private returnWithSelection(): string {
    const tree = this.router.parseUrl(this.exitUrl());
    if (this.nodeId()) tree.queryParams = { ...tree.queryParams, select: this.nodeId() };
    return this.router.serializeUrl(tree);
  }

>>>>>>> origin/develop
  /** The editor already asked before discarding what was typed. */
  cancel(): void {
    if (this.saving()) return;
    if (this.sessionResources().length > 0) {
<<<<<<< HEAD
      this.pendingNavigation.set({ url: this.exitUrl() });
      return;
    }
    this.leaveTo(this.exitUrl());
=======
      this.pendingNavigation.set({ url: this.returnWithSelection() });
      return;
    }
    this.leaveTo(this.returnWithSelection());
>>>>>>> origin/develop
  }

  private leaveTo(url: string): void {
    this.leaveConfirmed = true;
    void this.router.navigateByUrl(url).then(departed => {
      if (!departed) this.leaveConfirmed = false;
    });
  }

  /** Asked by the route guard: unsaved work holds the navigation and opens the confirmation. */
  canLeave(targetUrl: string): boolean {
    if (this.leaveConfirmed || !this.hasUnsavedWork()) return true;
    if (!this.pendingNavigation()) this.pendingNavigation.set({ url: targetUrl });
    return false;
  }

  /** Something typed, or a resource published, that no saved node holds yet. */
  private hasUnsavedWork(): boolean {
    return !!this.editor()?.formDirty() || this.sessionResources().length > 0;
  }

  confirmLeave(): void {
    // Resources published from this page never stay without a node: they are deleted or the node is saved.
    if (this.sessionResources().length > 0) return;
    const pending = this.pendingNavigation();
    this.pendingNavigation.set(null);
    if (pending) this.leaveTo(pending.url);
  }

  cancelLeave(): void {
    if (this.removingResources()) return;
    this.removalFailed.set(false);
    this.pendingNavigation.set(null);
  }

  /** Leaves and deletes the resources published from this page, so none is left loose. */
  removeResourcesAndLeave(): void {
    const pending = this.pendingNavigation();
    const resources = this.sessionResources();
    if (!pending || this.removingResources()) return;
    if (resources.length === 0) {
      this.pendingNavigation.set(null);
      this.leaveTo(pending.url);
      return;
    }
    this.removingResources.set(true);
    this.removalFailed.set(false);
    forkJoin(resources.map(resource => this.contents.deleteContent(resource.id, { quiet: true })))
      .pipe(finalize(() => this.removingResources.set(false)))
      .subscribe({
        next: () => {
          this.pendingNavigation.set(null);
          this.leaveTo(pending.url);
        },
        error: () => this.removalFailed.set(true),
      });
  }

  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.leaveConfirmed || !this.hasUnsavedWork()) return;
    event.preventDefault();
    event.returnValue = '';
  }
}
