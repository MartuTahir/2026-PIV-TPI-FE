import { DOCUMENT, Location, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ApplicationRef,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  TemplateRef,
  untracked,
  viewChild,
  ViewContainerRef,
} from '@angular/core';
import { DomPortalOutlet, TemplatePortal } from '@angular/cdk/portal';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  catchError,
  filter,
  finalize,
  map,
  of,
  Subject,
  switchMap,
  take,
  type Observable,
} from 'rxjs';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericConfirmModal,
  GenericDropdown,
  GenericIcon,
  type GenericIconName,
  type GenericMenuItem,
  GenericModal,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { skipErrorToast } from '../../../../core/http';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { AuthService } from '../../../../core/auth/auth.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { withFragment } from '../../../../core/utils/with-fragment';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import { contentErrorMessage } from '../../../courses/data-access/course-content-error';
import type {
  CourseContent,
  SectionContentPublishRequest,
} from '../../../courses/data-access/course-content.models';
import { CourseContentService } from '../../../courses/data-access/course-content.service';
import {
  CatalogManageService,
  mapOffer,
} from '../../../marketplace/data-access/catalog-manage.service';
import type { CourseCatalogManageOffer } from '../../../marketplace/data-access/catalog-manage.models';
import {
  CREATED_CHALLENGE_STATE_KEY,
  type CreatedChallengeForNode,
} from '../../../challenges/utils/challenge-authoring-context.util';
import { challengeDefaultsOf } from '../../data-access/challenge-pool/challenge-defaults';
import type { MotorChallengeDefaults } from '../../data-access/challenge-pool/challenge-pool.models';
import { ChallengePoolStore } from '../../data-access/challenge-pool/challenge-pool.store';
import { CourseParametersStore } from '../../data-access/course-parameters/course-parameters.store';
import { SaveFeedbackService } from '../../data-access/feedback/save-feedback.service';
import {
  type NodeDraft,
  type NodeWizardDraft,
  NodeDraftStorage,
} from '../../data-access/node-draft/node-draft.storage';
import {
  ITEM_EFFECTS,
  type Activity,
  type AiRole,
  type Difficulty,
  type EditableActivity,
  type IconKey,
  type LivesPolicy,
  type NewActivity,
  type NodeType,
  type PrerequisiteMode,
  type RuleGroup,
  type RuleNode,
  type Section,
} from '../../data-access/roadmap/roadmap.models';
import {
  activitiesOf,
  isEditableActivity,
  prerequisiteModeOf,
  sectionPath,
  withSubsections,
  BASE_DIFFICULTIES,
} from '../../data-access/roadmap/roadmap.models';
import {
  combinedRuleOf,
  describeRuleTree,
  flatRule,
  isRuleGroup,
  ruleLeavesTyped,
} from '../../domain/rule-tree';
import {
  NO_PREREQUISITE_OPTIONS,
  prerequisiteOptionsForNewNode,
  prerequisiteOptionsOf,
  type PrerequisiteOptions,
} from '../../domain/prerequisite-options';
import {
  connectionsWithoutBoundary,
  nodeRuleCandidates,
  prerequisitesOf,
  ruleElementNames,
  type RuleCandidate,
  unitRuleCandidates,
} from '../../domain/unlock-rules';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import type { Biome as EditorBiome } from '../../domain/world-gen/world-types';
import {
  editedNodeFromEditor,
  newNodeFromEditor,
} from '../../ui/entity-editor-dialog/editor-mappers';
import {
  EntityEditorDialogComponent,
  type EditChallengeRequest,
  type EditorResult,
  type PendingLink,
} from '../../ui/entity-editor-dialog/entity-editor-dialog.component';
import { PrerequisiteJumpService } from '../../ui/prerequisite-chips/prerequisite-jump.service';
import { TurnOffConfirmComponent } from '../../ui/turn-off-confirm/turn-off-confirm.component';
import { NODE_TYPE_LIST_ICON, NODE_TYPE_LABEL } from '../../ui/labels';
import {
  type PrerequisiteChip,
  PrerequisiteChipsComponent,
} from '../../ui/prerequisite-chips/prerequisite-chips.component';
import {
  NodeCreationWizardComponent,
  type NodeWizardResult,
  type SectionWizardResult,
} from '../../ui/node-creation-wizard/node-creation-wizard.component';
import {
  describeRule,
  type RulesChoice,
  RulesWizardComponent,
} from '../../ui/rules-wizard/rules-wizard.component';
import type { SectionResource } from './section-resource';
import {
  ContentReplaceDialogComponent,
  replaceActionOf,
} from './content-replace-dialog/content-replace-dialog.component';
import { DragAutoScrollService } from './drag-auto-scroll.service';

interface Editing extends Pick<
  EditorResult,
  | 'availableFrom'
  | 'availableUntil'
  | 'allowedRetries'
  | 'timeLimitMinutes'
  | 'allowedItemEffects'
  | 'ruleIds'
  | 'ruleMode'
> {
  isNew: boolean;
  sectionId: string;
  nodeId?: string;
  heading: string;
  title: string;
  description: string;
  biome: EditorBiome;
  nodeType: NodeType;
  url: string;
  challengeId?: string;
  /** Motor title of a just-created challenge, until the pool lists it. */
  challengeTitle?: string;
  isMandatory?: boolean;
  livesPolicy?: LivesPolicy;
  available?: boolean;
  challengeUnavailable?: boolean;
  iconKey?: IconKey;
  contentId?: string;
  repositoryContentId?: string;
  difficulty?: Difficulty;
  resourceType?: 'FILE' | 'LINK' | 'VIDEO_EXTERNAL' | 'GITHUB_REPO';
  resourceUrl?: string | null;
  /** Source format of the Courses material attached to the node. */
  resourceFormat?: 'html' | 'markdown';
  /** Opens the rich-content workspace immediately for a saved HTML or Markdown resource. */
  richContentFormat?: 'html' | 'markdown';
  availableFrom?: string;
  availableUntil?: string;
  /** A draft restored with «Siempre disponible» on. */
  alwaysAvailable?: boolean;
  allowedRetries?: number;
  timeLimitMinutes?: number;
  /** Whether the node uses the platform AI; null means it inherits the challenge's own. */
  usesAi?: boolean | null;
  /** Assistants of the node; absent means no override (the challenge's own). */
  aiRoles?: AiRole[] | null;
  /** Coming back from creating the challenge or resource: the dialog links it once listed. */
  pendingLink?: PendingLink;
  /** Whether to show a success announcement in the drawer when a challenge was just created and selected. */
  challengeCreatedNotice?: boolean;
}

/**
 * One row of the list: a roadmap node (with the resource it reads, if any) or a resource of the
 * section that has no node yet. Both look and act the same; the node of a resource is created the
 * first time it is edited or given rules.
 */
type NodeRow =
  | { readonly kind: 'node'; readonly node: EditableActivity; readonly resource?: SectionResource }
  | { readonly kind: 'resource'; readonly resource: SectionResource };

/** A prerequisite of the node in focus, in course order, with the unit it lives in. */
interface Prerequisite {
  readonly id: string;
  readonly name: string;
  /** Name of its unit when it is another one than the list's; null when it is in this list. */
  readonly otherUnit: string | null;
  readonly type: NodeType | null;
  /** Mode of the group it is in: all of them (AND) or any one (OR). */
  readonly mode: PrerequisiteMode;
}

/** Where a node of the course lives, for the prerequisite lookups. */
interface ActivityEntry {
  readonly activity: Activity;
  readonly sectionId: string;
  readonly sectionName: string;
  /** Position in the whole course, so prerequisites keep the course order. */
  readonly order: number;
}

/** Lookups built once per change of the roadmap, shared by every node of the list. */
interface DependencyIndex {
  readonly activities: ReadonlyMap<string, ActivityEntry>;
  /** Origins of the edges that point to each node. */
  readonly prerequisites: ReadonlyMap<string, readonly string[]>;
}

/** What a node needs before it opens, ready to show. */
interface Dependencies {
  readonly nodeId: string;
  readonly prerequisites: readonly Prerequisite[];
  readonly ids: ReadonlySet<string>;
  /** «Requiere: …» (or «Abierto al entrar a la unidad»), the same words as the rules dialog. */
  readonly rule: string;
  /** i18n key of how they combine; null with fewer than two prerequisites. */
  readonly modeKey: string | null;
  /** Whether the rule has groups, so the list alone does not say how they combine. */
  readonly combined: boolean;
}

/** Pause before the focus clears when the pointer leaves a row, so crossing a gap does not flicker. */
const FOCUS_LEAVE_DELAY_MS = 120;

/** Page size of the fallback catalogue read; the Motor caps `size` at 100. */
const CATALOG_PAGE_SIZE = 100;

/**
 * Nodes of one Courses section, edited where the section lives (the course content of Courses).
 * Its resources are its reading nodes: they are listed together with the challenges, all with the
 * look of a Courses resource and the same actions (reorder, edit, rules, remove). The section is the
 * roadmap unit named after it (HU-36); the `RoadmapStore` must already be open on the cohort,
 * which `RoadmapCourseStatusComponent` does once for the whole page.
 */
/** What the teacher leaves to make for a new reading: a file, or an HTML page. */
export type ResourceTarget = 'file' | 'html' | 'repository';

@Component({
  selector: 'app-roadmap-section-nodes',
  standalone: true,
  imports: [
    ContentReplaceDialogComponent,
    EntityEditorDialogComponent,
    NodeCreationWizardComponent,
    TurnOffConfirmComponent,
    OverlayFocusDirective,
    PrerequisiteChipsComponent,
    RulesWizardComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericConfirmModal,
    GenericDropdown,
    GenericIcon,
    GenericModal,
    GenericTitle,
    NgTemplateOutlet,
    TPipe,
  ],
  providers: [DragAutoScrollService],
  // Row events are delegated here: a list item takes no handlers of its own (it is not focusable).
  // `mouseover` is added by hand in the constructor (see `onPointerOver`).
  host: {
    '(keydown)': 'onKeydown($event)',
    '(document:keydown)': 'onShortcutKeydown($event)',
    '(document:focusin)': 'onDocumentFocusChange($event)',
    '(document:pointerdown)': 'onDocumentFocusChange($event)',
    '(mouseleave)': 'onPointerLeave()',
    '(focusin)': 'onFocusIn($event)',
    '(focusout)': 'scheduleFocusClear()',
  },
  templateUrl: './roadmap-section-nodes.component.html',
  styleUrl: './roadmap-section-nodes.component.css',
})
export class RoadmapSectionNodesComponent {
  readonly store = inject(RoadmapStore);
  private readonly i18n = inject(I18nPort);
  private readonly challenges = inject(ChallengesService);
  private readonly permissions = inject(PermissionsService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStoreService);
  /** Viewer identity for the node dialog: only the author of a challenge edits its quiz questions. */
  readonly currentUserId = computed(() => this.auth.currentUser()?.id ?? null);
  readonly isAdmin = this.tokenStore.isAdmin;
  private readonly feedback = inject(SaveFeedbackService);
  /** Motor challenge pool (HU-47) read for the assistant. */
  readonly challengePoolStore = inject(ChallengePoolStore);
  /** Effective PAR-01/PAR-13/PAR-20 of the cohort. */
  readonly courseParameters = inject(CourseParametersStore);
  private readonly marketCatalog = inject(CatalogManageService);
  private readonly marketOffers = this.marketCatalog.catalogResource(
    () => this.store.courseCohortId() ?? undefined,
  );
  /** Offers of the course catalog, with the name and effect the teacher picks from. */
  readonly itemOffers = computed<CourseCatalogManageOffer[]>(() => {
    if (this.marketOffers.error()) return [];
    return (this.marketOffers.value() ?? []).map(mapOffer);
  });
  private readonly drafts = inject(NodeDraftStorage);
  private readonly toast = inject(ToastService);

  /**
   * Whether the page can take the teacher to upload the resource of a new reading and bring them
   * back: only then does the dialog offer it.
   */
  readonly canLeaveToCreate = input(false);
  /** HTML page creation requires a Courses section; cohort-level materials do not have one. */
  readonly canAddHtmlPage = input(true);
  /** Courses section these nodes belong to, so the page reopens it on the way back. */
  readonly courseSectionId = input('');
  /**
   * The teacher leaves to make the resource of a new reading, a file or an HTML page; the draft
   * waits for them.
   */
  readonly addResource = output<ResourceTarget>();

  /** Whether the user can edit nodes: false for students (read-only without actions or drag). */
  readonly canWrite = input(true);
  /** Whether the course has the platform AI on: with it off the node editor locks the AI switch. */
  readonly aiEnabled = input(true);
  /** Whether the dialog may start the challenge authoring flow this page cannot complete for GESTOR. */
  readonly canAuthorChallenges = computed(() => this.permissions.can('authorChallenges'));
  /** Emitted when a challenge node is clicked (typically by a student). */
  readonly openChallenge = output<Activity>();

  /** Title of the Courses section: the roadmap unit is the one named after it. */
  readonly sectionTitle = input.required<string>();
  /** Own-roadmap cards do not use Courses' name-based section pairing. */
  readonly roadmapOnly = input(false);
  /** Id of an OWN roadmap unit rendered as a section card; absent on Courses/primary views. */
  readonly roadmapUnitId = input<string | null>(null);
  /** Files and links of the section: each one is a reading node of the unit. */
  readonly resources = input<readonly SectionResource[]>([]);
  /** A file was clicked: the page opens it through Courses. Carries the resource id. */
  readonly openResource = output<string>();
  /** A resource was published from the inline node editor; the host refreshes its resource list. */
  readonly resourceUploaded = output<void>();
  /**
   * What an expandable resource shows under its row, drawn by the embedding page: the roadmap only
   * opens and closes it. Without it, an expandable resource opens like any file.
   */
  readonly resourceDetail = input<TemplateRef<{ $implicit: SectionResource }> | null>(null);
  /** Ids of the expandable resources open under their row; all start closed. */
  readonly expandedResources = signal<ReadonlySet<string>>(new Set());

  /** Whether the title of a resource opens its detail under the row instead of the resource. */
  expands(resource: SectionResource): boolean {
    return !!resource.expandable && !!this.resourceDetail();
  }

  /** Opens a file through Courses, or opens and closes the detail of an expandable one. */
  pickResource(resource: SectionResource): void {
    if (!this.expands(resource)) {
      this.openResource.emit(resource.id);
      return;
    }
    const next = new Set(this.expandedResources());
    if (next.has(resource.id)) next.delete(resource.id);
    else next.add(resource.id);
    this.expandedResources.set(next);
  }

  /** Files and links of a unit, read from Courses: a reading node links to one of them. */
  readonly materialsOf = (sectionId: string): ReturnType<RoadmapStore['materialChoicesOf']> =>
    this.store.materialChoicesOf(sectionId);

  /** A material of the section that is not a node yet is removed from Courses (not the roadmap). */
  readonly removeResource = output<string>();

  /**
   * Roadmap unit or zone of the section. OWN roadmaps identify their cards by roadmap id; the
   * primary roadmap pairs a Courses section with its unit or zone by `courseSectionId`, and by
   * name only when the id is missing and the name is unique.
   */
  readonly unit = computed(() => {
    const unitId = this.roadmapUnitId();
    if (this.roadmapOnly()) return unitId ? this.store.sectionById(unitId) : undefined;
    return this.store.unitOfCourseSection(this.sectionTitle(), this.courseSectionId());
  });

  /** Name of each node type, written under the node's name in its row. */
  protected readonly nodeTypeLabel = NODE_TYPE_LABEL;

  /** Type of the node under its name, with the recovery profile when it gives lives back. */
  protected nodeTypeText(node: EditableActivity): string {
    const type = this.i18n.t(NODE_TYPE_LABEL[node.type]);
    if (node.livesPolicy !== 'RECOVERY') return type;
    return `${type} - ${this.i18n.t('roadmapLabels.livesPolicy.RECOVERY')}`;
  }
  private pendingNodeMoves = 0;
  private shortcutNodeId: string | null = null;

  /**
   * Nodes of the unit in their order, each with the resource it reads, followed by the resources
   * that are not a node yet. The start/end boundaries a unit may carry (HU-64) are left out: they
   * are created by the system, the map draws them read-only, and this list only edits nodes.
   */
  readonly rows = computed<NodeRow[]>(() => {
    const resources = this.resources();
    const unit = this.unit();
    const nodes = (unit?.activities ?? []).filter(isEditableActivity);
    const used = new Set<string>();
    const rows: NodeRow[] = nodes.map(node => {
      const resource = resources.find(r => readsResource(node, r));
      if (resource) used.add(resource.id);
      return resource ? { kind: 'node', node, resource } : { kind: 'node', node };
    });
    for (const resource of resources) {
      if (!used.has(resource.id)) rows.push({ kind: 'resource', resource });
    }
    return rows;
  });

  readonly editing = signal<Editing | null>(null);
  /** The node editor's save is in flight: a second «Guardar» must not create the node twice. */
  readonly nodeSaving = signal(false);
  readonly pendingTurnOff = signal<{
    nodeId: string;
    name: string;
    requirerNames: string[];
    result: EditorResult;
  } | null>(null);
  /**
   * What the rule of the node being edited can require: every mandatory node of the course, plus
   * every unit and subsection. Recomputed only when the roadmap or the open node changes.
   */
  readonly editingRuleOptions = computed<PrerequisiteOptions>(() => {
    const editing = this.editing();
    if (editing?.nodeId) {
      return prerequisiteOptionsOf(this.store.sections(), this.store.connections(), editing.nodeId);
    }
    // A node being created has no id yet: it can require the same things, but not its own unit.
    return editing?.isNew
      ? prerequisiteOptionsForNewNode(
          this.store.sections(),
          this.store.connections(),
          editing.sectionId,
        )
      : NO_PREREQUISITE_OPTIONS;
  });
  readonly wizardSectionId = signal<string | null>(null);
  /** A node is being created from the assistant: a second click must not create it again. */
  readonly wizardSaving = signal(false);
  readonly wizardDraft = signal<NodeWizardDraft | null>(null);
  /**
   * «Subir archivo» of the assistant: the file is published in the Courses section with the same
   * service the node editor's upload uses, and the assistant links the published content.
   */
  readonly contentUploading = signal(false);
  readonly contentUploadError = signal<string | null>(null);
  readonly uploadedContent = signal<CourseContent | null>(null);
  private readonly courseContent = inject(CourseContentService);
  private readonly destroyRef = inject(DestroyRef);
  /** What the open dialog shows of its node, to notice a change made from another screen. */
  private editingNodeSnapshot: string | null = null;
  /** A reload asked by the tab becoming visible is waiting for the roadmap to land. */
  private readonly pendingNodeCheck = signal(false);
  readonly challengeAuthoring = signal(false);
  readonly rulesNodeId = signal<string | null>(null);
  /**
   * Configuration reported by the Motor for the node being edited (P-23): read-only, never saved.
   * Every selection starts a new read and cancels the previous one (`switchMap`), so a late
   * answer for another challenge never overwrites the one on screen (race condition).
   */
  private readonly motorDefaultsRequests = new Subject<string | undefined>();
  readonly challengeDefaultsFromMotor = toSignal(
    this.motorDefaultsRequests.pipe(
      switchMap(challengeId =>
        challengeId ? this.defaultsOf(challengeId) : of<MotorChallengeDefaults | null>(null),
      ),
    ),
    { initialValue: null },
  );

  /** Retries the Motor brings for the node being edited; `null` while unknown or without a challenge. */
  readonly retriesFromMotor = computed(() => this.challengeDefaultsFromMotor()?.retries ?? null);

  /** Row (a node or a material without node) whose removal is waiting for the confirmation. */
  readonly pendingRemoval = signal<NodeRow | null>(null);

  /** Material getting a new version (a file, a link or a video), or null while none is. */
  readonly replacingResource = signal<SectionResource | null>(null);

  /** Whether the node dialog, the assistant, the rules or a removal confirmation are open. */
  readonly dialogOpen = computed(
    () =>
      !!this.editing() ||
      !!this.wizardSectionId() ||
      !!this.rulesNodeId() ||
      !!this.pendingRemoval() ||
      this.unitRulesOpen(),
  );

  private readonly dialogs = viewChild.required<TemplateRef<unknown>>('dialogs');
  private readonly viewContainer = inject(ViewContainerRef);
  private readonly document = inject(DOCUMENT);
  private readonly jump = inject(PrerequisiteJumpService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dragAutoScroll = inject(DragAutoScrollService);
  private readonly appRef = inject(ApplicationRef);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private dialogOutlet: DomPortalOutlet | null = null;

  constructor() {
    effect(() => {
      // Replacing a material draws its dialog in the same layer, but offers no challenges.
      const open = this.dialogOpen() || !!this.replacingResource();
      untracked(() => this.attachDialogs(open));
    });
    // The pool is only read when a dialog that offers challenges opens: mounting the unit must not
    // ask the Motor for the catalogues of a course nobody is editing.
    effect(() => {
      if (this.dialogOpen()) untracked(() => this.challengePoolStore.enable());
    });
    // Back from uploading a resource or authoring the challenge of this unit: the dialog opens
    // again with the state it had, and a created challenge arrives selected.
    effect(() => {
      const unit = this.unit();
      if (!unit) return;
      untracked(() => {
        this.resumeDraft(unit.id);
        this.assignCreatedChallenge(unit.id);
      });
    });
    effect(() => {
      this.rows();
      untracked(() => this.restoreFocus());
    });
    const hostElement = this.host.nativeElement;
    this.dragAutoScroll.listen(hostElement);
    hostElement.addEventListener('mouseover', this.onPointerOver);
    // Coming back to the tab, another professor may have saved this node: re-read the roadmap and
    // say so. The node log is not read: the editor hides it, so the notice cannot name the author.
    const onVisible = (): void => {
      if (this.document.visibilityState !== 'visible') return;
      if (!this.editing()?.nodeId || !this.editingNodeSnapshot) return;
      this.pendingNodeCheck.set(true);
      this.store.reload();
    };
    this.document.addEventListener('visibilitychange', onVisible);
    inject(DestroyRef).onDestroy(() => {
      hostElement.removeEventListener('mouseover', this.onPointerOver);
      this.document.removeEventListener('visibilitychange', onVisible);
      this.dialogOutlet?.dispose();
      clearTimeout(this.focusClearTimer);
    });
    effect(() => {
      const pending = this.pendingNodeCheck();
      const editing = this.editing();
      if (!pending || !editing?.nodeId) return;
      const fresh = this.nodeInRoadmap(editing.nodeId);
      untracked(() => {
        this.pendingNodeCheck.set(false);
        if (!fresh) return;
        const snapshot = nodeFingerprint(fresh);
        if (snapshot === this.editingNodeSnapshot) return;
        this.editingNodeSnapshot = snapshot;
        this.toast.show(
          'warning',
          this.i18n.t('entityEditor.changes.nodeSettings', {
            teacher: this.i18n.t('entityEditor.changes.unknownTeacher'),
          }),
          undefined,
          8000,
        );
      });
    });
  }

  /** The node as the roadmap now has it, or undefined when it is gone. */
  private nodeInRoadmap(nodeId: string): Activity | undefined {
    for (const section of withSubsections(this.store.sections())) {
      const node = section.activities.find(activity => activity.id === nodeId);
      if (node) return node;
    }
    return undefined;
  }

  /**
   * Shows the dialogs at the end of the body, out of every section card, so no stacking context
   * of the page can leave them under the app header; their bindings stay those of this component.
   */
  private attachDialogs(open: boolean): void {
    if (open && !this.dialogOutlet?.hasAttached()) {
      // An own container: disposing an outlet removes its element, so it is never the body.
      if (!this.dialogOutlet) {
        const host = this.document.createElement('div');
        host.className = 'roadmap-node-dialogs';
        this.document.body.appendChild(host);
        this.dialogOutlet = new DomPortalOutlet(host, this.appRef, this.injector);
      }
      this.dialogOutlet.attach(new TemplatePortal(this.dialogs(), this.viewContainer));
    } else if (!open && this.dialogOutlet?.hasAttached()) {
      this.dialogOutlet.detach();
    }
  }

  rowKey(row: NodeRow): string {
    return row.kind === 'node' ? row.node.id : `resource:${row.resource.id}`;
  }

  titleOf(row: NodeRow): string {
    return row.kind === 'node' ? row.node.name : row.resource.title;
  }

  iconOf(row: NodeRow): GenericIconName {
    if (row.resource) return row.resource.icon;
    if (row.kind !== 'node') return 'book';
    // The recovery node gives lives back: the heart is the cue the student's map list uses.
    return row.node.livesPolicy === 'RECOVERY' ? 'heart' : NODE_TYPE_LIST_ICON[row.node.type];
  }

  /** Rows that are nodes, in order: the keyboard moves a node only among these. */
  private nodeRows(): Extract<NodeRow, { kind: 'node' }>[] {
    return this.rows().filter(
      (row): row is Extract<NodeRow, { kind: 'node' }> => row.kind === 'node',
    );
  }

  /** Position of a node row among the node rows (-1 when it is not a node). */
  private nodePosition(row: NodeRow): number {
    const key = this.rowKey(row);
    return this.nodeRows().findIndex(r => this.rowKey(r) === key);
  }

  /** Row being dragged (a node or a material), for the drop cue and the move. */
  readonly dragRow = signal<NodeRow | null>(null);
  /** Row the dragged item hovers, and the half of it (before/after) it would land on. */
  readonly dropKey = signal<string | null>(null);
  readonly dropBefore = signal(true);
  readonly isDropping = signal(false);
  readonly isCreatingNode = signal(false);

  onRowDragStart(event: DragEvent, row: NodeRow): void {
    this.focusedNodeId.set(null);
    // The row is draggable, so a press that starts on the action buttons (edit, remove) would begin a drag and swallow the click. Cancel that drag: the buttons keep working.
    if (this.pressedOnActions || this.isCreatingNode()) {
      event.preventDefault();
      return;
    }
    this.dragRow.set(row);
    if (event.dataTransfer) {
      event.dataTransfer.setData('text/plain', this.rowKey(row));
      event.dataTransfer.effectAllowed = 'move';
    }
  }

  /** Whether the press that may start a drag began on the row's action buttons. */
  private pressedOnActions = false;
  onRowMouseDown(event: MouseEvent): void {
    this.pressedOnActions = !!(event.target as HTMLElement | null)?.closest(
      '.node-actions, .node-detail, .dependency-chip',
    );
  }

  /** Accepts the drop (rejected by default) and marks which half of the row is under the pointer. */
  onRowDragOver(event: DragEvent, row: NodeRow): void {
    const dragged = this.dragRow();
    if (!dragged || this.rowKey(dragged) === this.rowKey(row)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    const el = event.currentTarget as HTMLElement | null;
    if (dragged.kind === 'node' && row.kind === 'node') {
      // A drop onto a sibling takes its position. Using the pointer's half can make an
      // adjacent move a no-op (e.g. dropping the first node before the second).
      this.dropBefore.set(this.nodePosition(dragged) > this.nodePosition(row));
    } else if (el) {
      const rect = el.getBoundingClientRect();
      this.dropBefore.set(event.clientY < rect.top + rect.height / 2);
    }
    this.dropKey.set(this.rowKey(row));
  }

  onRowDragEnd(): void {
    this.dragRow.set(null);
    this.dropKey.set(null);
  }

  /**
   * Drops the dragged row next to the target one, before or after it. A node moves in the unit's
   * order; a material without a node yet creates its reading node at that position, so a reading
   * can sit between two challenges instead of always landing at the end of the unit.
   */
  onRowDrop(sectionId: string, target: NodeRow, event?: DragEvent): void {
    event?.preventDefault();
    event?.stopPropagation();
    const dragged = this.dragRow();
    const before = this.dropBefore();
    this.onRowDragEnd();
    const unit = this.unit();
    if (!dragged || unit?.id !== sectionId) return;
    if (this.rowKey(dragged) === this.rowKey(target)) return;
    if (this.isCreatingNode()) return;

    // Node ids in order, to resolve where a material lands.
    const nodeIds: string[] = [];
    for (const row of this.rows()) if (row.kind === 'node') nodeIds.push(row.node.id);

    if (dragged.kind === 'node') {
      if (target.kind === 'node') {
        // Before/after the target node, by its own order (works with sort_order gaps).
        this.moveNodeTo(sectionId, dragged.node.id, target.node.id, before);
      } else {
        // Dropped onto a material row: send it to the end of the unit.
        const last = nodeIds[nodeIds.length - 1];
        if (last) {
          this.moveNodeTo(sectionId, dragged.node.id, last, false);
        }
      }
      return;
    }

    // A material without a node yet: create its reading node next to the target node.
    this.isDropping.set(true);
    this.isCreatingNode.set(true);
    const reset = (): void => {
      this.isCreatingNode.set(false);
      this.isDropping.set(this.pendingNodeMoves > 0);
    };
    if (target.kind === 'node') {
      const index = nodeIds.indexOf(target.node.id);
      const afterId = before ? nodeIds[index - 1] : target.node.id;
      this.store.addActivityAt(
        sectionId,
        readingNodeOf(dragged.resource),
        afterId ?? '__start',
        reset,
        reset,
      );
      return;
    }
    this.store.addActivityAt(sectionId, readingNodeOf(dragged.resource), '__end', reset, reset);
  }

  /** Row of the list an event happened in, read from the `data-row-key` of its item. */
  private rowFromEvent(event: Event): NodeRow | undefined {
    return this.rowOf(event.target);
  }

  /** Row of the list an element is in, if any. */
  private rowOf(target: EventTarget | null): NodeRow | undefined {
    const element = target instanceof Element ? target : null;
    if (!element || !this.host.nativeElement.contains(element)) return undefined;
    const key = element.closest<HTMLElement>('li[data-row-key]')?.dataset['rowKey'];
    return key === undefined ? undefined : this.rows().find(row => this.rowKey(row) === key);
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.focusedNodeId()) {
      // WCAG 1.4.13: what appears on hover or focus can be dismissed without moving.
      this.dismissedNodeId = this.focusedNodeId();
      this.focusedNodeId.set(null);
      return;
    }
  }

  /**
   * A document listener keeps rapid shortcuts working if a reorder briefly drops DOM focus.
   */
  onShortcutKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented) return;
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    if (!this.canWrite() || !this.unit()) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('.row-menu, [role="menu"]')) return;
    const activeRow = this.rowOf(this.document.activeElement);
    // Reordering can leave focus on <body> for a frame, including after the request has already
    // completed. Keep using the last focused node during that gap instead of requiring a request
    // to still be in flight; an actual focus target elsewhere never uses this fallback.
    const focusWasDropped =
      this.document.activeElement === this.document.body &&
      (target === this.document.body || target === null);
    const queuedRow = focusWasDropped
      ? this.nodeRows().find(
          (row): row is Extract<NodeRow, { kind: 'node' }> =>
            row.kind === 'node' && row.node.id === this.shortcutNodeId,
        )
      : undefined;
    const row = this.rowFromEvent(event) ?? activeRow ?? queuedRow;
    if (row?.kind !== 'node') return;
    event.preventDefault();
    this.shortcutNodeId = row.node.id;
    const focused =
      target instanceof HTMLElement && this.host.nativeElement.contains(target)
        ? target
        : this.host.nativeElement.querySelector<HTMLElement>(
            `li[data-row-key="${CSS.escape(this.rowKey(row))}"]`,
          );
    this.moveRow(row, event.key === 'ArrowUp' ? 'up' : 'down', () => focused);
  }

  /** A node can go up only if another node precedes it (pending resource rows do not count). */
  canMoveUp(row: NodeRow): boolean {
    return this.nodePosition(row) > 0;
  }

  /** A node can go down only if another node follows it (pending resource rows do not count). */
  canMoveDown(row: NodeRow): boolean {
    const position = this.nodePosition(row);
    return position >= 0 && position < this.nodeRows().length - 1;
  }

  /**
   * Single-pointer alternative to dragging (WCAG 2.5.7): the small arrows of a node row, beside its
   * ⋮ menu. The focus goes back to the same arrow once the row is redrawn in its new place; when the
   * move takes the node to an end of the unit that arrow turns disabled, which cannot hold the
   * focus, so the row takes it instead, as with Alt + ↑ / Alt + ↓.
   */
  onMoveClick(row: NodeRow, direction: 'up' | 'down'): void {
    const key = this.rowKey(row);
    const target = this.nodePosition(row) + (direction === 'up' ? -1 : 1);
    const reachesEnd = direction === 'up' ? target === 0 : target === this.nodeRows().length - 1;
    const selector = `li[data-row-key="${CSS.escape(key)}"]`;
    this.moveRow(row, direction, () =>
      this.host.nativeElement.querySelector<HTMLElement>(
        reachesEnd ? selector : `${selector} .move-${direction} button`,
      ),
    );
  }

  /**
   * «Editar nodo», «Reemplazar archivo» or «Editar enlace o video», and «Eliminar» of each row's ⋮
   * menu. Editing needs the unit in the roadmap, like removing a node; a material not linked yet can
   * always be replaced or removed. Replacing keeps the material's id, so its node stays linked.
   */
  readonly rowMenus = computed(() => {
    this.i18n.lang();
    const inRoadmap = !!this.unit();
    const menus = new Map<string, GenericMenuItem[]>();
    for (const row of this.rows()) {
      const replace = replaceActionOf(row.resource);
      menus.set(this.rowKey(row), [
        { id: 'edit', label: this.i18n.t('roadmapNodes.editNode'), disabled: !inRoadmap },
        ...(replace
          ? [
              {
                id: 'replace',
                label: this.i18n.t(
                  replace === 'file' ? 'roadmapNodes.replaceFile' : 'roadmapNodes.editLink',
                ),
              },
            ]
          : []),
        {
          id: 'delete',
          label: this.i18n.t('common.actions.delete'),
          danger: true,
          disabled: row.kind === 'node' && !inRoadmap,
        },
      ]);
    }
    return menus;
  });

  onRowMenuPick(item: GenericMenuItem, row: NodeRow): void {
    if (item.id === 'edit') this.edit(row);
    else if (item.id === 'replace' && row.resource) this.replacingResource.set(row.resource);
    else if (item.id === 'delete') this.removeRow(row);
  }

  /** A new version is available: the page reads its materials again to show it. */
  onResourceReplaced(): void {
    this.replacingResource.set(null);
    this.resourceUploaded.emit();
  }

  /**
   * Moves a node one place among the nodes of the unit, announces its new position and, once the
   * row is redrawn, gives the focus back to the control `focusTarget` returns.
   */
  private moveRow(
    row: NodeRow,
    direction: 'up' | 'down',
    focusTarget: () => HTMLElement | null,
  ): void {
    const unit = this.unit();
    if (!this.canWrite() || !unit || row.kind !== 'node') return;
    const focused = focusTarget();
    const position = this.nodePosition(row);
    const total = this.nodeRows().length;
    const target = direction === 'up' ? position - 1 : position + 1;
    if (position < 0 || target < 0 || target >= total) return;
    if (focused) {
      this.pendingFocus = { nodeId: row.node.id, position: target, element: focused };
    }
    const neighbor = this.nodeRows()[target];
    this.moveNodeTo(unit.id, row.node.id, neighbor.node.id, direction === 'up', () => {
      this.pendingFocus = null;
      focused?.focus({ preventScroll: true });
    });
    this.moveAnnouncement.set(
      this.i18n.t('roadmapNodes.movedTo', {
        name: row.node.name,
        position: target + 1,
        total,
      }),
    );
    // The list changes immediately; restore focus after that render without waiting for a save.
    this.restoreFocus();
  }

  /** Only the last focused list may recover a shortcut when DOM reordering drops focus. */
  onDocumentFocusChange(event: Event): void {
    if (!(event.target instanceof Node) || !this.host.nativeElement.contains(event.target)) {
      this.shortcutNodeId = null;
    }
  }

  private focusTargetForNode(nodeId: string): HTMLElement | null {
    const row = this.nodeRows().find(
      (candidate): candidate is Extract<NodeRow, { kind: 'node' }> =>
        candidate.kind === 'node' && candidate.node.id === nodeId,
    );
    return row
      ? this.host.nativeElement.querySelector<HTMLElement>(
          `li[data-row-key="${CSS.escape(this.rowKey(row))}"]`,
        )
      : null;
  }

  /** Node whose prerequisites are shown (pointer over or focus inside its row); null at rest. */
  readonly focusedNodeId = signal<string | null>(null);
  /** Node whose panel was closed with Escape: it stays closed until another row takes the focus. */
  private dismissedNodeId: string | null = null;
  private focusClearTimer: ReturnType<typeof setTimeout> | undefined;

  /** Key of the row under the pointer (null between rows), so only a change of row does work. */
  private hoveredRowKey: string | null = null;

  /**
   * Pointer over the list. Registered with `addEventListener` and not as a host listener: a host
   * listener runs change detection for every child the pointer crosses, while this one only
   * writes state (and so only renders) when the pointer moves to another row.
   */
  private readonly onPointerOver = (event: MouseEvent): void => {
    const target = event.target instanceof Element ? event.target : null;
    const key = target?.closest<HTMLElement>('li[data-row-key]')?.dataset['rowKey'] ?? null;
    if (key === this.hoveredRowKey) return;
    this.hoveredRowKey = key;
    const row = key === null ? undefined : this.rowOf(target);
    if (row?.kind === 'node') this.focusNode(row.node.id);
    else this.scheduleFocusClear();
  };

  onPointerLeave(): void {
    this.hoveredRowKey = null;
    this.scheduleFocusClear();
  }

  onFocusIn(event: FocusEvent): void {
    const row = this.rowFromEvent(event);
    if (row?.kind === 'node') {
      this.shortcutNodeId = row.node.id;
      this.focusNode(row.node.id);
    } else {
      this.scheduleFocusClear();
    }
  }

  private focusNode(nodeId: string): void {
    clearTimeout(this.focusClearTimer);
    if (this.jump.isMovingFocus || this.dragRow() || nodeId === this.dismissedNodeId) return;
    this.dismissedNodeId = null;
    this.focusedNodeId.set(nodeId);
  }

  /**
   * Clears the focus a moment after the pointer or the keyboard leaves a row; entering another row
   * meanwhile cancels it. A node row that still holds the keyboard focus keeps it.
   */
  scheduleFocusClear(): void {
    clearTimeout(this.focusClearTimer);
    this.focusClearTimer = setTimeout(() => {
      const row = this.rowOf(this.document.activeElement);
      const nodeId = row?.kind === 'node' ? row.node.id : null;
      if (nodeId !== this.dismissedNodeId) this.dismissedNodeId = null;
      this.focusedNodeId.set(nodeId === this.dismissedNodeId ? null : nodeId);
    }, FOCUS_LEAVE_DELAY_MS);
  }

  /**
   * Every node of the course with its unit, and the prerequisites of each node, built in one pass
   * over the sections and the edges, so describing every row stays linear in the course size.
   */
  private readonly dependencyIndex = computed<DependencyIndex>(() => {
    const activities = new Map<string, ActivityEntry>();
    let order = 0;
    const sections = this.store.sections();
    for (const section of withSubsections(sections)) {
      for (const activity of section.activities) {
        activities.set(activity.id, {
          activity,
          sectionId: section.id,
          sectionName: sectionPath(sections, section.id)
            .map(pathSection => pathSection.name)
            .join(' › '),
          order: order++,
        });
      }
    }
    const prerequisites = new Map<string, string[]>();
    // Boundary wiring (START/END) is the system's: it is not a dependency the teacher set.
    const roadmapConnections = connectionsWithoutBoundary(
      this.store.sections(),
      this.store.connections(),
    );
    for (const connection of roadmapConnections) {
      const origins = prerequisites.get(connection.nodeDestinationId);
      if (origins) origins.push(connection.nodeOriginId);
      else prerequisites.set(connection.nodeDestinationId, [connection.nodeOriginId]);
    }
    return { activities, prerequisites };
  });

  /** Saved rules only: typed references distinguish a section from a node with the same id. */
  readonly savedConnections = computed(() => {
    this.i18n.lang();
    const sections = withSubsections(this.store.sections());
    const nodes = new Map(
      sections.flatMap(section => section.activities.map(node => [node.id, node] as const)),
    );
    const units = new Map(sections.map(section => [section.id, section] as const));
    const edges = connectionsWithoutBoundary(this.store.sections(), this.store.connections());
    const result = new Map<
      string,
      { requirements: string[]; dependents: string[]; ruleText: string | null }
    >();
    const names = ruleElementNames(this.store.sections());
    const references = (node: Activity): { kind: 'node' | 'section'; id: string }[] =>
      node.rule
        ? ruleLeavesTyped(node.rule, 'node')
        : edges
            .filter(edge => edge.nodeDestinationId === node.id)
            .map(edge => ({ kind: 'node' as const, id: edge.nodeOriginId }));
    for (const row of this.rows()) {
      if (row.kind !== 'node') continue;
      const requirements = references(row.node).flatMap(ref => {
        const entity = ref.kind === 'node' ? nodes.get(ref.id) : units.get(ref.id);
        return entity
          ? [this.i18n.t(`roadmap.sectionNodes.requirements.${ref.kind}`, { name: entity.name })]
          : [];
      });
      const dependents: string[] = [];
      for (const node of nodes.values()) {
        if (references(node).some(ref => ref.kind === 'node' && ref.id === row.node.id))
          dependents.push(node.name);
      }
      for (const section of sections) {
        if (
          section.rule &&
          ruleLeavesTyped(section.rule, 'section').some(
            ref => ref.kind === 'node' && ref.id === row.node.id,
          )
        )
          dependents.push(section.name);
      }
      // A combined rule says how its parts join («and», «or»); the list of names would not.
      const ruleText = row.node.rule
        ? describeRuleTree(
            row.node.rule,
            id => names.get(id) ?? id,
            (key, params) => this.i18n.t(key, params),
          )
        : null;
      result.set(row.node.id, { requirements, dependents, ruleText });
    }
    return result;
  });

  /** Prerequisites of the node in focus; null at rest, when nothing is highlighted. */
  readonly dependencyFocus = computed<Dependencies | null>(() => {
    const nodeId = this.focusedNodeId();
    return nodeId ? this.dependenciesOf(nodeId, this.dependencyIndex()) : null;
  });

  /** Chips of every node of the list, built once per change so the inputs stay stable. */
  readonly prerequisiteChips = computed(() => {
    const index = this.dependencyIndex();
    const byNode = new Map<
      string,
      { readonly chips: readonly PrerequisiteChip[]; readonly modeKey: string | null }
    >();
    for (const row of this.rows()) {
      if (row.kind !== 'node') continue;
      const dependencies = this.dependenciesOf(row.node.id, index);
      if (!dependencies?.prerequisites.length) continue;
      byNode.set(row.node.id, {
        modeKey: dependencies.modeKey,
        chips: dependencies.prerequisites.map(prerequisite => ({
          id: prerequisite.id,
          name: prerequisite.name,
          type: prerequisite.type,
          unit: prerequisite.otherUnit,
          mode: prerequisite.mode,
          completed: null,
        })),
      });
    }
    return byNode;
  });

  /** Reveals the unit containing a prerequisite and focuses its row. */
  goToPrerequisite(nodeId: string): void {
    const entry = this.dependencyIndex().activities.get(nodeId);
    if (!entry) return;
    this.focusedNodeId.set(null);
    this.jump.go(entry.sectionName.split(' › '), `roadmap-node-${nodeId}`);
  }

  /** What each node of the list requires, in words, for screen readers (the summary is visual). */
  readonly dependencyTexts = computed(() => {
    const texts = new Map<string, string>();
    const index = this.dependencyIndex();
    for (const node of this.unit()?.activities ?? []) {
      const deps = this.dependenciesOf(node.id, index);
      if (!deps) continue;
      const others = deps.prerequisites
        .filter(p => p.otherUnit !== null)
        .map(p =>
          this.i18n.t('roadmapNodes.dependency.inUnit', { name: p.name, unit: p.otherUnit ?? '' }),
        );
      texts.set(
        node.id,
        others.length
          ? `${deps.rule}. ${this.i18n.t('roadmapNodes.dependency.otherUnits', { list: others.join(', ') })}`
          : deps.rule,
      );
    }
    return texts;
  });

  /** Dependency state of a row while a node is in focus: the node, one it needs, or neither. */
  dependencyRoleOf(row: NodeRow): 'focus' | 'prerequisite' | 'dimmed' | null {
    const focus = this.dependencyFocus();
    if (!focus) return null;
    if (row.kind !== 'node') return 'dimmed';
    if (row.node.id === focus.nodeId) return 'focus';
    return focus.ids.has(row.node.id) ? 'prerequisite' : 'dimmed';
  }

  /**
   * Prerequisites of a node from the edges of the roadmap and, for a combined rule, every node its
   * tree names, each with the mode of the group it is in.
   */
  private dependenciesOf(nodeId: string, index: DependencyIndex): Dependencies | null {
    this.i18n.lang();
    const node = index.activities.get(nodeId)?.activity;
    if (!node) return null;
    const mode = prerequisiteModeOf(node);
    const combined = combinedRuleOf(node);
    const modes = new Map<string, PrerequisiteMode>(combined ? leafModes(combined) : []);
    for (const id of index.prerequisites.get(nodeId) ?? []) {
      if (!modes.has(id)) modes.set(id, mode);
    }
    const unitId = this.unit()?.id;
    const prerequisites: Prerequisite[] = [];
    const entries: ActivityEntry[] = [];
    for (const id of modes.keys()) {
      const entry = index.activities.get(id);
      if (entry) entries.push(entry);
    }
    entries.sort((a, b) => a.order - b.order);
    for (const { activity, sectionId, sectionName } of entries) {
      prerequisites.push({
        id: activity.id,
        name: activity.name,
        otherUnit: sectionId === unitId ? null : sectionName,
        type: activity.type ?? null,
        mode: modes.get(activity.id) ?? mode,
      });
    }
    let rule: string;
    if (combined) {
      const names = ruleElementNames(this.store.sections());
      rule = describeRuleTree(
        combined,
        id => names.get(id) ?? id,
        (key, params) => this.i18n.t(key, params),
      );
    } else {
      const flat = describeRule(
        prerequisites.map(p => p.name),
        mode,
      );
      rule = this.i18n.t(flat.key, flat.params);
    }
    let modeKey: string | null = null;
    if (combined) modeKey = 'roadmapNodes.dependency.modeCombined';
    else if (prerequisites.length > 1) {
      modeKey =
        mode === 'OR' ? 'roadmapNodes.dependency.modeAny' : 'roadmapNodes.dependency.modeAll';
    }
    return {
      nodeId,
      prerequisites,
      ids: new Set(modes.keys()),
      rule,
      modeKey,
      combined: !!combined,
    };
  }

  /** Polite announcement of the last keyboard move, read by screen readers. */
  readonly moveAnnouncement = signal('');

  /** Control to focus again once its node row shows at its new position after a keyboard move. */
  private pendingFocus: { nodeId: string; position: number; element: HTMLElement } | null = null;

  /**
   * Gives the focus back to the control once its row has been redrawn in its new place: moving a
   * row in the DOM drops the focus of what is inside it. Resolve the node by ID if its control
   * was replaced, and prevent automatic scrolling from undoing the visible movement.
   */
  private restoreFocus(): void {
    const pending = this.pendingFocus;
    if (!pending) return;
    const position = this.nodeRows().findIndex(
      r => r.kind === 'node' && r.node.id === pending.nodeId,
    );
    if (position !== pending.position) return;
    this.pendingFocus = null;
    afterNextRender(
      () => {
        const element = pending.element.isConnected
          ? pending.element
          : this.focusTargetForNode(pending.nodeId);
        if (element && this.document.activeElement !== element) {
          element.focus({ preventScroll: true });
        }
      },
      { injector: this.injector },
    );
  }

  private moveNodeTo(
    sectionId: string,
    nodeId: string,
    targetId: string,
    before: boolean,
    onError: () => void = (): void => undefined,
  ): void {
    this.pendingNodeMoves++;
    this.isDropping.set(true);
    const reset = (): void => {
      this.pendingNodeMoves = Math.max(0, this.pendingNodeMoves - 1);
      this.isDropping.set(this.pendingNodeMoves > 0);
    };
    this.store.moveActivityTo(
      sectionId,
      nodeId,
      targetId,
      before,
      () => {
        reset();
      },
      () => {
        reset();
        onError();
      },
    );
  }

  /** Motor authoring value for a PAR-01 key; a custom key has no base equivalent. */
  motorDifficultyOf(key: string | undefined): 'BASIC' | 'MEDIUM' | 'ADVANCED' | null {
    if (key === 'easy') return 'BASIC';
    if (key === 'medium') return 'MEDIUM';
    if (key === 'hard') return 'ADVANCED';
    return null;
  }

  /** Label of a PAR-01 key: base keys are translated, custom ones read as the admin named them. */
  difficultyLabel(key: string): string {
    const normalized =
      key === 'BASIC' ? 'easy' : key === 'MEDIUM' ? 'medium' : key === 'ADVANCED' ? 'hard' : key;
    const base: readonly string[] = BASE_DIFFICULTIES;
    if (base.includes(normalized)) return this.i18n.t(`roadmapLabels.difficulty.${normalized}`);
    return key.replace(/[_-]+/g, ' ').replace(/\b\p{L}/gu, letter => letter.toUpperCase());
  }

  /** Second line of a row: what the resource is, then what the node asks of the student. */
  detailsOf(row: NodeRow): string {
    this.i18n.lang();
    const parts: string[] = [];
    if (row.resource) parts.push(row.resource.detail);
    if (row.kind === 'resource') {
      parts.push(this.i18n.t('roadmapNodes.noNodeYet'));
      return parts.join(' · ');
    }
    const node = row.node;
    if (!row.resource) parts.push(this.i18n.t(NODE_TYPE_LABEL[node.type]));
    if (node.type === 'theory') {
      parts.push(
        this.i18n.t(node.isMandatory ? 'courseBuilder.mandatory' : 'courseBuilder.optional'),
      );
      if (node.contentId && !row.resource) {
        parts.push(this.i18n.t('courseBuilder.material', { label: this.materialLabel(node) }));
      }
    }
    if (node.difficulty) {
      parts.push(
        this.i18n.t('courseBuilder.xp', {
          label: this.difficultyLabel(node.difficulty),
          xp: this.courseParameters.xpOf(node.difficulty) ?? 0,
        }),
      );
    }
    const combined = combinedRuleOf(node);
    if (combined) {
      const names = ruleElementNames(this.store.sections());
      parts.push(
        describeRuleTree(
          combined,
          id => names.get(id) ?? id,
          (key, params) => this.i18n.t(key, params),
        ),
      );
    } else {
      const rule = describeRule(this.prerequisiteNamesOf(node.id), prerequisiteModeOf(node));
      parts.push(this.i18n.t(rule.key, rule.params));
    }
    parts.push(
      this.i18n.t(
        node.challengeUnavailable
          ? 'courseBuilder.challengeUnavailable'
          : node.available === false
            ? 'courseBuilder.unavailable'
            : 'courseBuilder.available',
      ),
    );
    return parts.join(' · ');
  }

  /** Title Courses gives to the material of a reading node, or why there is none to show. */
  private materialLabel(node: Activity): string {
    const sectionId = this.unit()?.id ?? '';
    if (!node.contentId) return this.i18n.t('courseBuilder.noMaterial');
    const title = this.store.materialTitle(sectionId, node.contentId);
    if (title) return title;
    return this.i18n.t(
      this.store.materialChoicesOf(sectionId).status === 'loading'
        ? 'courseBuilder.loadingMaterial'
        : 'courseBuilder.materialMissing',
    );
  }

  prerequisiteCountFor(nodeId: string): number {
    return connectionsWithoutBoundary(this.store.sections(), this.store.connections()).filter(
      connection => connection.nodeDestinationId === nodeId,
    ).length;
  }

  /** Names of what a node requires, in course order, for its «Requiere: …» line. */
  private prerequisiteNamesOf(nodeId: string): string[] {
    const required = new Set(
      prerequisitesOf(
        connectionsWithoutBoundary(this.store.sections(), this.store.connections()),
        nodeId,
      ),
    );
    return activitiesOf(this.store.sections())
      .filter(activity => required.has(activity.id))
      .map(activity => activity.name);
  }

  /**
   * Removes a row. A material without node is deleted from Courses, so it always asks first. A node
   * nothing depends on leaves the roadmap at once; one other nodes require opens the dialog that
   * names them, to edit their rules first or remove it anyway.
   */
  removeRow(row: NodeRow): void {
    if (row.kind === 'node') {
      const unit = this.unit();
      if (!unit) return;
      if (this.dependentsOf(row.node.id).length === 0 && !this.shouldDeleteAttachedResource(row)) {
        this.store.removeActivity(unit.id, row.node.id);
        return;
      }
    }
    this.pendingRemoval.set(row);
  }

  /** Nodes whose rule requires `nodeId`, in course order: what blocks a clean removal. */
  dependentsOf(nodeId: string): { id: string; name: string }[] {
    const dependents = new Set(
      connectionsWithoutBoundary(this.store.sections(), this.store.connections())
        .filter(connection => connection.nodeOriginId === nodeId)
        .map(connection => connection.nodeDestinationId),
    );
    return activitiesOf(this.store.sections())
      .filter(activity => dependents.has(activity.id))
      .map(activity => ({ id: activity.id, name: activity.name }));
  }

  /**
   * «Editar dependientes»: the requirements picker of each node that requires the one to remove,
   * one after the other (each returns to the next), and finally back to this page.
   */
  editDependents(row: NodeRow): void {
    if (row.kind !== 'node') return;
    const dependents = this.dependentsOf(row.node.id);
    const course = this.store.courseCohortId();
    this.pendingRemoval.set(null);
    if (!course || dependents.length === 0) return;
    const first = dependents.reduceRight<string>(
      (next, dependent) =>
        this.router.serializeUrl(
          this.router.createUrlTree(['/roadmap/teacher/course', course, 'requirements'], {
            queryParams: {
              owner: 'node',
              id: dependent.id,
              roadmap: this.store.roadmapId(),
              returnUrl: next,
            },
          }),
        ),
      this.router.url,
    );
    void this.router.navigateByUrl(first);
  }

  /** Texts of the confirmation: a node only leaves the map, a material is deleted from Courses. */
  removalTexts(row: NodeRow): { title: string; lead: string; aria: string; confirm: string } {
    return row.kind === 'node'
      ? {
          title: 'roadmapNodes.removeConfirmTitle',
          lead: this.shouldDeleteAttachedResource(row)
            ? 'roadmapNodes.removeNodeWithResourceConfirmLead'
            : 'roadmapNodes.removeConfirmLead',
          aria: this.shouldDeleteAttachedResource(row)
            ? 'roadmapNodes.removeNodeWithResourceConfirmAria'
            : 'roadmapNodes.removeConfirmAria',
          confirm: this.shouldDeleteAttachedResource(row)
            ? 'roadmapNodes.removeNodeWithResourceConfirm'
            : 'roadmapNodes.removeConfirm',
        }
      : {
          title: 'roadmapNodes.removeResourceConfirmTitle',
          lead: 'roadmapNodes.removeResourceConfirmLead',
          aria: 'roadmapNodes.removeResourceConfirmAria',
          confirm: 'roadmapNodes.removeResourceConfirm',
        };
  }

  /** Closes the removal confirmation without touching anything. */
  cancelRemoval(): void {
    this.pendingRemoval.set(null);
  }

  /** Removes the node or deletes the material the confirmation was about. */
  confirmRemoval(): void {
    const row = this.pendingRemoval();
    this.pendingRemoval.set(null);
    if (!row) return;
    if (row.kind === 'resource') {
      this.removeResource.emit(row.resource.id);
      return;
    }
    const unit = this.unit();
    if (!unit) return;
    const resourceId = this.shouldDeleteAttachedResource(row) ? row.resource?.id : undefined;
    this.store.removeActivity(unit.id, row.node.id, () => {
      if (resourceId) this.removeResource.emit(resourceId);
    });
  }

  /** Deletes the material with its node only when no other roadmap node uses it. */
  private shouldDeleteAttachedResource(row: Extract<NodeRow, { kind: 'node' }>): boolean {
    const resourceId = row.resource?.id;
    if (!resourceId) return false;
    return !this.rows().some(
      candidate =>
        candidate.kind === 'node' &&
        candidate.node.id !== row.node.id &&
        candidate.resource?.id === resourceId,
    );
  }

  edit(row: NodeRow): void {
    const unit = this.unit();
    if (!unit) return;
    if (row.kind === 'node') {
      this.editNode(unit.id, row.node);
      return;
    }
    this.resetRetries();
    const resource = row.resource;
    this.editing.set({
      isNew: true,
      sectionId: unit.id,
      heading: 'courseBuilder.newNodeHeading',
      title: resource.title,
      description: '',
      biome: 'meadow',
      nodeType: 'theory',
      url: resource.url ?? '',
      isMandatory: true,
      contentId: resource.id,
      resourceType:
        resource.kind === 'VIDEO'
          ? 'VIDEO_EXTERNAL'
          : resource.kind === 'LINK'
            ? 'LINK'
            : resource.repository
              ? 'GITHUB_REPO'
              : 'FILE',
      resourceUrl: resource.url,
      resourceFormat: resource.richContentFormat,
      repositoryContentId: resource.repository ? resource.id : undefined,
    });
  }

  /** Opens a saved HTML or Markdown resource straight in the inline source workspace. */
  editRichContent(row: NodeRow, format: 'html' | 'markdown'): void {
    this.edit(row);
    this.editing.update(editing =>
      editing ? { ...editing, richContentFormat: format, resourceFormat: format } : null,
    );
  }

  /** Rules of the node of the row; a resource without node becomes its reading node first. */
  rules(row: NodeRow): void {
    const unit = this.unit();
    if (!unit) return;
    if (row.kind === 'node') {
      this.openRules(row.node.id);
      return;
    }
    const resource = row.resource;
    this.store.addActivityAfterPrevious(unit.id, readingNodeOf(resource), () => {
      const created = this.store
        .sectionById(unit.id)
        ?.activities.find(node => readsResource(node, resource));
      if (created) this.openRules(created.id);
    });
  }

  /** A click is waiting for the Courses sync: further clicks are dropped instead of queued. */
  private readonly ensuringUnit = signal(false);

  /**
   * Runs `onReady` with the unit of the section. A section that is not a unit yet waits for the
   * Courses sync to mirror it: units only come from Courses, never from here, so a subsection or a
   * name shared by two units never gets a unit of its own. Still missing after the sync, an error.
   */
  private ensureUnit(onReady: (unit: Section) => void): void {
    const unit = this.unit();
    if (unit) {
      onReady(unit);
      return;
    }
    if (this.ensuringUnit()) return;
    this.ensuringUnit.set(true);
    this.store.syncSections({ quiet: true });
    // The sync is one HTTP call: it always settles, so the flag is always released.
    toObservable(this.store.sectionSync, { injector: this.injector })
      .pipe(
        filter(s => s.status !== 'syncing'),
        take(1),
      )
      .subscribe(sync => {
        this.ensuringUnit.set(false);
        const synced = this.unit();
        if (synced) onReady(synced);
        // A failed sync says why; a sync that went through just has no unit with this name.
        else
          this.feedback.error(
            sync.status === 'error' ? sync.message : this.i18n.t('roadmapNodes.unitMissing'),
          );
      });
  }

  /**
   * «Añadir contenido → Desafío» of the section: the page that sets the challenge and its node once
   * and leaves the content for last. It comes back here with the node already created.
   */
  addChallenge(): void {
    this.ensureUnit(unit => this.openCreationPage('challenge', unit.id));
  }

  /**
   * Leaves for the creation page of a node (challenge or content): the same page shell for both,
   * with the unit and the way back in the query. It comes back here with the node created.
   */
  private openCreationPage(kind: 'challenge' | 'content', unitId: string): void {
    const cohortId = this.store.courseCohortId();
    if (!cohortId) {
      this.feedback.error(this.i18n.t('roadmapNodes.courseNotLoaded'));
      return;
    }
    const courseSectionId = this.roadmapOnly() ? '' : this.courseSectionId();
    void this.router.navigate(
      [
        '/courses',
        cohortId,
        'general',
        ...(courseSectionId ? ['sections', courseSectionId] : []),
        kind,
        'new',
      ],
      {
        queryParams: {
          nodeUnitId: unitId,
          // Back to the section the teacher was in, not to the top of the course.
          returnUrl: withFragment(this.router.url, `section-${courseSectionId || unitId}`),
        },
      },
    );
  }

  /**
   * Opens the challenge creation form filled with what the node editor holds. The dialog state is
   * kept in a draft, so the form comes back to this page with it and the created challenge
   * selected; the node is only created when the teacher saves.
   */
  onCreateChallenge(sectionId: string, r: EditorResult): void {
    const e = this.editing();
    if (e?.sectionId !== sectionId) return;
    this.openChallengeAuthoring(this.challengeDraftOf(sectionId, e, r));
  }

  /**
   * Opens the editor of the challenge chosen on the node, from the dialog. The way back is the one
   * of creating it: the dialog comes back as the teacher left it, with that challenge on it.
   */
  onEditChallenge(sectionId: string, request: EditChallengeRequest): void {
    const e = this.editing();
    const challengeId = request.result.challengeId;
    if (e?.sectionId !== sectionId || !challengeId) return;
    this.openChallengeAuthoring(
      this.challengeDraftOf(sectionId, e, request.result, request.challengeTitle),
      { challengeId, type: request.challengeType },
    );
  }

  /** What the dialog holds while the teacher is away at the Motor, to give it back on return. */
  private challengeDraftOf(
    sectionId: string,
    e: Editing,
    r: EditorResult,
    challengeTitle?: string,
  ): NodeDraft {
    const resolvedTitle = challengeTitle ?? e.challengeTitle ?? undefined;
    return {
      unitId: sectionId,
      nodeId: e.nodeId,
      courseSectionId: this.courseSectionId(),
      intent: 'challenge',
      knownIds: [],
      savedAt: Date.now(),
      form: {
        heading: e.heading,
        title: r.title,
        description: r.description,
        url: r.url ?? '',
        isMandatory: r.isMandatory ?? true,
        nodeType: r.nodeType ?? e.nodeType,
        challengeId: r.challengeId,
        ...(resolvedTitle ? { challengeTitle: resolvedTitle } : {}),
        difficulty: r.difficulty ?? undefined,
        livesPolicy: r.livesPolicy,
        available: r.available,
        iconKey: r.iconKey,
        usesAi: r.usesAi,
        aiRoles: r.aiRoles,
        availableFrom: r.availableFrom,
        availableUntil: r.availableUntil,
        alwaysAvailable: r.alwaysAvailable,
        allowedRetries: r.allowedRetries,
        timeLimitMinutes: r.timeLimitMinutes,
        allowedItemEffects: r.allowedItemEffects,
        ruleIds: r.ruleIds,
        ruleMode: r.ruleMode,
      },
    };
  }

  /** Leaves the assistant for Motor without converting its draft into a saved node. */
  onWizardCreateChallenge(wizard: NodeWizardDraft): void {
    const anchor = this.wizardSectionId();
    if (!anchor || this.wizardSaving()) return;
    this.openChallengeAuthoring({
      unitId: anchor,
      courseSectionId: this.courseSectionId(),
      intent: 'challenge',
      knownIds: [],
      savedAt: Date.now(),
      wizard,
      form: {
        heading: 'roadmapNodes.newChallengeHeading',
        title: wizard.name,
        description: wizard.description,
        url: '',
        isMandatory: wizard.isMandatory,
        nodeType: wizard.nodeType,
        challengeId: wizard.challengeId,
        difficulty: wizard.difficulty,
        livesPolicy: wizard.livesPolicy,
        usesAi: wizard.usesAi,
        available: wizard.available,
      },
    });
  }

  private openChallengeAuthoring(
    draft: NodeDraft,
    edit?: { challengeId: string; type: 'PRACTICAL' | 'THEORETICAL' },
  ): void {
    if (!this.canAuthorChallenges() || this.challengeAuthoring()) return;
    if (!this.drafts.save(draft)) {
      this.feedback.error(this.i18n.t('roadmapNodes.challengeDraftNotSaved'));
      return;
    }
    this.challengeAuthoring.set(true);
    // The current model has no Courses identity on a Roadmap section. Only the
    // host's explicit Courses input is trustworthy; another target stays course-wide.
    const courseSectionId =
      !draft.wizard || draft.wizard.sectionId === draft.unitId ? draft.courseSectionId : undefined;
    const failed = (): void => {
      this.drafts.clear();
      this.feedback.error(this.i18n.t('roadmapNodes.challengeAuthoringFailed'));
    };
    // Keep the mounted form until navigation succeeds: a rejected/cancelled navigation loses nothing.
    // The way back is the same for creating and for editing: the course, the unit and this page.
    const context = {
      origin: 'course',
      ...(this.store.courseCohortId() ? { courseCohortId: this.store.courseCohortId() } : {}),
      ...(courseSectionId ? { sectionId: courseSectionId } : {}),
      nodeUnitId: draft.unitId,
      returnUrl: this.router.url,
    };
    const destination = !edit
      ? {
          commands: ['/challenges', 'new'],
          queryParams: {
            // E-13: a non-empty node name becomes the new challenge title, unless it matches an existing challenge.
            ...(this.shouldForwardTitleToAuthoring(draft)
              ? { title: draft.form.title.trim().slice(0, 100) }
              : {}),
            description: draft.form.description || null,
            difficulty: this.motorDifficultyOf(draft.form.difficulty) ?? null,
            // The node's own "uses AI" switch decides which AI options the next screens offer; an
            // untouched switch (`null`) sends no value and the challenge keeps deciding.
            ...(typeof draft.form.usesAi === 'boolean'
              ? { usesAi: String(draft.form.usesAi) }
              : {}),
            ...context,
            ...(draft.nodeId && draft.form.nodeType !== 'boss'
              ? {
                  type: draft.form.nodeType === 'practical-challenge' ? 'PRACTICAL' : 'THEORETICAL',
                }
              : {}),
          },
        }
      : edit.type === 'PRACTICAL'
        ? {
            // The challenge data first; from there the professor continues to its content.
            commands: ['/challenges', edit.challengeId, 'edit'],
            queryParams: {
              ...(typeof draft.form.usesAi === 'boolean'
                ? { usesAi: String(draft.form.usesAi) }
                : {}),
              ...context,
            },
          }
        : {
            commands: ['/challenges', 'theoretical', 'authoring', edit.challengeId],
            queryParams: { ...context, edit: 1 },
          };
    void this.router
      .navigate(destination.commands, { queryParams: destination.queryParams })
      .then(navigated => {
        if (!navigated) failed();
      })
      .catch(failed)
      .finally(() => this.challengeAuthoring.set(false));
  }

  /**
   * Challenge authoring starts with an empty title when the node name mirrors an existing challenge
   * from the catalog or the one selected on the node, to prevent duplicate challenge creation.
   */
  private shouldForwardTitleToAuthoring(draft: NodeDraft): boolean {
    const raw = draft.form.title.trim();
    if (!raw) return false;
    const lower = raw.toLowerCase();
    const catalog = this.challengePoolStore.catalog();
    const catalogChallenges = [...catalog.PRACTICAL.challenges, ...catalog.THEORETICAL.challenges];
    if (catalogChallenges.some(c => c.title.trim().toLowerCase() === lower)) {
      return false;
    }
    if (draft.form.challengeTitle?.trim().toLowerCase() === lower) {
      return false;
    }
    return this.editing()?.challengeTitle?.trim().toLowerCase() !== lower;
  }

  /** The dialog picked another challenge: its Motor retries are what an empty field inherits. */
  onChallengeSelected(challengeId: string): void {
    this.loadRetriesFromMotor(challengeId || undefined);
  }

  /**
   * «Añadir contenido → Actividad o recurso» opens the content creation page for this section or
   * subsection.
   * A missing roadmap zone is created or synchronized first, so the page never falls back to the
   * separate resources screen.
   */
  addContent(): boolean {
    this.ensureUnit(unit => this.openCreationPage('content', unit.id));
    return true;
  }

  /**
   * «Añadir contenido → Repositorio de GitHub» in a unit of its own roadmap: the repository is
   * published for the course and comes back linked to a new reading, as a file does.
   */
  addRepository(): void {
    this.ensureUnit(unit => {
      this.newNode(unit.id, 'theory', 'roadmapNodes.newContentHeading');
      this.leaveToAddResource({ title: '', description: '' }, 'repository');
    });
  }

  /**
   * The dialog sends the teacher to upload the resource of a new reading: keep what was typed,
   * with the files listed now so the uploaded one can be told apart, and let the page go.
   */
  leaveToAddResource(r: EditorResult, target: ResourceTarget = 'file'): void {
    const e = this.editing();
    if (!e?.isNew) return;
    this.drafts.save({
      unitId: e.sectionId,
      courseSectionId: this.courseSectionId(),
      intent: 'resource',
      knownIds: this.store.materialChoicesOf(e.sectionId).materials.map(m => m.contentId),
      savedAt: Date.now(),
      form: {
        heading: e.heading,
        title: r.title,
        description: r.description,
        url: r.url ?? '',
        isMandatory: r.isMandatory ?? true,
        nodeType: e.nodeType,
        usesAi: r.usesAi,
        aiRoles: r.aiRoles,
      },
    });
    this.cancelEditing();
    this.addResource.emit(target);
  }

  /**
   * Back from adding the resource of a new reading in a side sheet, without leaving the page: the
   * dialog opens again with its draft, as it does when the page is entered again.
   */
  resumeAfterResource(): void {
    const unit = this.unit();
    if (unit) this.resumeDraft(unit.id);
  }

  /** The resource uploaded meanwhile got linked: a short floating confirmation, like the errors. */
  confirmMaterialLinked(): void {
    this.toast.show('success', this.i18n.t('entityEditor.linkedResourceToast'), undefined, 3000);
  }

  /** Refreshes the unit's resource cache after an inline upload in the node drawer. */
  onResourceUploaded(): void {
    this.store.loadMaterials();
    this.resourceUploaded.emit();
  }

  /**
   * Opens the dialog again on the reading waiting for this unit, if any, and reads the unit's files
   * again so the resource uploaded meanwhile shows up and gets linked.
   */
  private resumeDraft(unitId: string): void {
    // A refresh may recreate a section while the returned editor is still open.
    // Do not consume the only copy, or reset an already mounted form on a store update.
    if (this.editing() || this.wizardSectionId()) return;
    const waiting = this.drafts.peek(unitId);
    const draft = waiting?.intent === 'challenge' ? waiting : this.drafts.take(unitId);
    if (!draft) return;
    if (draft.wizard) {
      this.wizardDraft.set(draft.wizard);
      this.wizardSectionId.set(unitId);
      return;
    }
    if (draft.intent === 'resource') this.store.loadMaterials();
    this.resetRetries();
    this.editing.set({
      isNew: !draft.nodeId,
      nodeId: draft.nodeId,
      sectionId: unitId,
      heading: draft.form.heading,
      title: draft.form.title,
      description: draft.form.description,
      biome: 'meadow',
      nodeType: draft.form.nodeType,
      url: draft.form.url,
      isMandatory: draft.form.isMandatory,
      challengeId: draft.form.challengeId,
      challengeTitle: draft.form.challengeTitle,
      difficulty: draft.form.difficulty,
      livesPolicy: draft.form.livesPolicy,
      available: draft.form.available,
      iconKey: draft.form.iconKey,
      usesAi: draft.form.usesAi,
      availableFrom: draft.form.availableFrom,
      availableUntil: draft.form.availableUntil,
      alwaysAvailable: draft.form.alwaysAvailable,
      allowedRetries: draft.form.allowedRetries ?? undefined,
      timeLimitMinutes: draft.form.timeLimitMinutes ?? undefined,
      allowedItemEffects: draft.form.allowedItemEffects,
      ruleIds: draft.form.ruleIds,
      ruleMode: draft.form.ruleMode,
      pendingLink: draft.intent === 'resource' ? { knownIds: draft.knownIds } : undefined,
    });
  }

  newNode(
    sectionId: string,
    nodeType: NodeType = 'theory',
    heading = 'courseBuilder.newNodeHeading',
  ): void {
    this.resetRetries();
    this.editing.set({
      isNew: true,
      sectionId,
      heading,
      title: '',
      description: '',
      biome: 'meadow',
      nodeType,
      url: '',
    });
  }

  editNode(sectionId: string, node: Activity): void {
    // A start/end boundary has no editable type and the backend refuses its edit (HU-64).
    if (!isEditableActivity(node)) return;
    const linkedResource = this.resources().find(resource => resource.id === node.contentId);
    this.editing.set({
      isNew: false,
      sectionId,
      nodeId: node.id,
      heading: 'courseBuilder.editNodeHeading',
      title: node.name,
      description: node.description ?? '',
      biome: 'meadow',
      nodeType: node.type,
      url: node.resourceUrl ?? linkedResource?.url ?? '',
      challengeId: node.challengeId,
      isMandatory: node.isMandatory,
      livesPolicy: node.livesPolicy,
      available: node.available,
      challengeUnavailable: node.challengeUnavailable,
      iconKey: node.iconKey,
      contentId: node.contentId,
      resourceType: linkedResource
        ? linkedResource.kind === 'VIDEO'
          ? 'VIDEO_EXTERNAL'
          : linkedResource.kind === 'LINK'
            ? 'LINK'
            : linkedResource.repository
              ? 'GITHUB_REPO'
              : 'FILE'
        : undefined,
      resourceUrl: linkedResource?.url,
      resourceFormat: linkedResource?.richContentFormat,
      repositoryContentId: this.resources().find(resource => resource.id === node.contentId)
        ?.repository
        ? node.contentId
        : undefined,
      difficulty: node.difficulty,
      availableFrom: node.availableFrom,
      availableUntil: node.availableUntil,
      allowedRetries: node.allowedRetries,
      timeLimitMinutes: node.timeLimitMinutes ?? undefined,
      allowedItemEffects: node.allowedItemEffects,
      usesAi: node.usesAi ?? null,
      aiRoles: node.aiRoles,
    });
    // Remember what the dialog shows, so a reload can tell a change made from another screen.
    this.editingNodeSnapshot = nodeFingerprint(node);
    this.loadRetriesFromMotor(node.challengeId);
  }

  /**
   * Another professor saved the challenge while the dialog was open: reads its defaults again so
   * the inherited values the dialog shows are the new ones.
   * @param challengeId challenge of the node being edited
   */
  protected refreshChallengeDefaults(challengeId: string | undefined): void {
    this.loadRetriesFromMotor(challengeId);
  }

  /** Starts the read of the Motor defaults for a challenge; `undefined` clears the preview. */
  private loadRetriesFromMotor(challengeId: string | undefined): void {
    this.motorDefaultsRequests.next(challengeId);
  }

  /** Clears the defaults preview and cancels a read still in flight. */
  private resetRetries(): void {
    this.motorDefaultsRequests.next(undefined);
  }

  /**
   * Defaults of a challenge: its preview, or the catalogue when even that read fails.
   */
  private defaultsOf(challengeId: string): Observable<MotorChallengeDefaults | null> {
    // Retries and settings live in the academic version, and only its author (or an admin) can
    // read the history, so a professor editing someone else's node used to get a 403 there
    // (issue #302). The preview of teaching staff answers for any challenge, so the refusal
    // never happens; the catalogue keeps covering a preview the Motor still refuses
    // (archived, unpublished).
    return this.challenges
      .getChallengePreview(challengeId, {
        context: skipErrorToast(),
      })
      .pipe(
        map(preview => challengeDefaultsOf(preview)),
        catchError(() => this.catalogDefaultsOf(challengeId)),
      );
  }

  /**
   * Defaults of a foreign challenge, read from the published catalogue instead of its history. A
   * failure only leaves the preview without them, so it raises no toast.
   */
  private catalogDefaultsOf(challengeId: string): Observable<MotorChallengeDefaults | null> {
    return this.challenges
      .getOwnChallenges(
        { status: 'PUBLISHED', size: CATALOG_PAGE_SIZE },
        { context: skipErrorToast() },
      )
      .pipe(
        map(page => challengeDefaultsOf(page.content.find(item => item.id === challengeId))),
        catchError(() => of(null)),
      );
  }

  /**
   * Back from writing the content of a challenge whose node the creation page already made: no
   * dialog waits for it. The node shows the challenge's name and state; a published challenge
   * becomes visible when the teacher asked for it, a draft keeps its node hidden until then.
   */
  private reportLinkedChallenge(
    nodeId: string,
    challengeId: string,
    publishVisible: boolean | undefined,
  ): void {
    // Quiet: a failed lookup is told below, once
    this.challenges.findChallenge(challengeId, { context: skipErrorToast() }).subscribe({
      next: challenge => {
        if (!challenge || challenge.status === 'ARCHIVED') {
          this.feedback.error(this.i18n.t('roadmapNodes.createdChallengeMissing'));
          return;
        }
        const published = challenge.status === 'PUBLISHED';
        this.feedback.ok(
          this.i18n.t(
            published ? 'roadmapNodes.linkedChallengeReady' : 'roadmapNodes.linkedChallengeDraft',
            { name: challenge.title },
          ),
        );
        if (published && publishVisible && this.nodeAvailable(nodeId) !== true) {
          this.store.updateAvailability(nodeId, true);
        } else {
          this.store.reload();
        }
      },
      error: () => {
        this.feedback.error(this.i18n.t('roadmapNodes.createdChallengeLookupFailed'));
        this.store.reload();
      },
    });
  }

  /** Whether the store already reads the node as available; undefined when it does not know it. */
  private nodeAvailable(nodeId: string): boolean | undefined {
    return activitiesOf(this.store.sections()).find(node => node.id === nodeId)?.available;
  }

  private assignCreatedChallenge(unitId: string): void {
    const state = this.location.getState() as Record<string, unknown> | null;
    const created = state?.[CREATED_CHALLENGE_STATE_KEY] as CreatedChallengeForNode | undefined;
    if (!state || created?.nodeUnitId !== unitId) return;
    const { [CREATED_CHALLENGE_STATE_KEY]: _consumed, ...rest } = state;
    this.location.replaceState(this.location.path(true), '', rest);
    if (created.nodeId) {
      this.reportLinkedChallenge(created.nodeId, created.challengeId, created.publishVisible);
      return;
    }
    const missing = (): void =>
      this.feedback.error(this.i18n.t('roadmapNodes.createdChallengeMissing'));
    // Quiet: a challenge that does not exist and a lookup that failed are each told below, once.
    const quiet = { context: skipErrorToast() };
    this.challenges.findChallenge(created.challengeId, quiet).subscribe({
      next: challenge => {
        if (!challenge || challenge.status === 'ARCHIVED') {
          missing();
          return;
        }
        const type =
          challenge.type === 'PRACTICAL' ? 'practical-challenge' : 'theoretical-challenge';
        const waiting = this.drafts.peek(unitId);
        // The confirmation is a toast; the dialog only shows the challenge as chosen. Coming back
        // from editing the challenge the node already had says it was updated, not created.
        const edited = waiting?.form.challengeId === challenge.id;
        this.feedback.ok(
          this.i18n.t(
            edited ? 'roadmapNodes.challengeUpdatedOk' : 'roadmapNodes.challengeCreatedOk',
            {
              name: challenge.title,
            },
          ),
        );
        if (waiting?.intent === 'challenge') {
          this.drafts.save({
            ...waiting,
            form: {
              ...waiting.form,
              challengeId: challenge.id,
              challengeTitle: challenge.title,
              title: edited ? waiting.form.title : challenge.title.trim().slice(0, 80),
              nodeType: type,
              difficulty: challenge.difficulty,
              available:
                challenge.status === 'PUBLISHED' ? (waiting.form.available ?? true) : false,
            },
            ...(waiting.wizard
              ? {
                  wizard: {
                    ...waiting.wizard,
                    challengeId: challenge.id,
                    challengeTitle: challenge.title ?? '',
                    name: edited ? waiting.wizard.name : challenge.title.trim().slice(0, 80),
                    nodeType: type,
                    difficulty: challenge.difficulty ?? waiting.wizard.difficulty,
                    available: challenge.status === 'PUBLISHED' ? waiting.wizard.available : false,
                  },
                }
              : {}),
          });
        }
        const wizard = this.wizardDraft();
        if (wizard && this.wizardSectionId() === unitId) {
          const wizardEdited = waiting ? edited : wizard.challengeId === challenge.id;
          this.wizardDraft.set({
            ...wizard,
            nodeType: type,
            challengeId: challenge.id,
            challengeTitle: challenge.title ?? '',
            name: wizardEdited ? wizard.name : challenge.title.trim().slice(0, 80),
            difficulty: challenge.difficulty ?? wizard.difficulty,
            available: challenge.status === 'PUBLISHED' ? wizard.available : false,
            challengeCreatedNotice: true,
          });
          this.challengePoolStore.reload();
          return;
        }
        if (!this.editing()) this.newNode(unitId, type, 'roadmapNodes.newChallengeHeading');
        const current = this.editing();
        if (!current) return;
        this.challengePoolStore.reload();
        const currentEdited = waiting ? edited : current.challengeId === challenge.id;
        this.editing.set({
          ...current,
          nodeType: type,
          challengeId: challenge.id,
          challengeTitle: challenge.title,
          // Checked above: the created challenge is not archived, whatever the node had before.
          challengeUnavailable: false,
          title: currentEdited ? current.title : challenge.title.trim().slice(0, 80),
          difficulty: challenge.difficulty,
          available: challenge.status === 'PUBLISHED' ? (current.available ?? true) : false,
          challengeCreatedNotice: true,
        });
        // The new challenge decides the retries an empty field inherits.
        this.loadRetriesFromMotor(challenge.id);
      },
      error: () => this.feedback.error(this.i18n.t('roadmapNodes.createdChallengeLookupFailed')),
    });
  }

  /** Closes the editor discarding the Motor retries preview. */
  cancelEditing(): void {
    this.pendingTurnOff.set(null);
    const unitId = this.editing()?.sectionId;
    if (!this.challengeAuthoring() && unitId && this.drafts.peek(unitId)?.intent === 'challenge') {
      this.drafts.clear();
    }
    this.editing.set(null);
    this.editingNodeSnapshot = null;
    this.pendingNodeCheck.set(false);
    this.resetRetries();
  }

  /** Opens the node assistant with the unit preselected. */
  openWizard(sectionId: string): void {
    this.wizardDraft.set(null);
    this.wizardSectionId.set(sectionId);
  }

  /** Closes the assistant without saving. */
  closeWizard(): void {
    const unitId = this.wizardSectionId();
    if (!this.challengeAuthoring() && unitId && this.drafts.peek(unitId)?.intent === 'challenge') {
      this.drafts.clear();
    }
    this.wizardDraft.set(null);
    this.wizardSectionId.set(null);
    this.wizardSaving.set(false);
    this.contentUploadError.set(null);
    this.uploadedContent.set(null);
  }

  /**
   * Publishes the file the assistant asked to upload; once published, the assistant selects it as
   * the node's material. A failure stays in the assistant, which keeps what was chosen.
   */
  onWizardContentUpload(request: SectionContentPublishRequest): void {
    if (this.contentUploading()) return;
    const courseCohortId = this.store.courseCohortId();
    if (!courseCohortId) {
      this.contentUploadError.set(this.i18n.t('courses.sectionSettings.errors.contentGeneric'));
      return;
    }
    this.contentUploading.set(true);
    this.contentUploadError.set(null);
    this.courseContent
      .publish(courseCohortId, request.draft, request.courseSectionId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.contentUploading.set(false)),
      )
      .subscribe({
        next: content => {
          this.uploadedContent.set(content);
          this.store.loadMaterials();
        },
        error: (error: unknown) =>
          this.contentUploadError.set(contentErrorMessage(error, this.i18n)),
      });
  }

  /** Saves the assistant node once, at the chosen position; a second click is ignored. */
  onWizardSave(result: NodeWizardResult): void {
    if (this.wizardSaving()) return;
    this.wizardSaving.set(true);
    this.store.addActivityAt(
      result.sectionId,
      result.node,
      result.position,
      () => this.closeWizard(),
      () => this.wizardSaving.set(false),
      result.rule,
    );
  }

  /** Saves the unit (section) the assistant asked for, then its prerequisites; closes on success. */
  onWizardSectionSave(result: SectionWizardResult): void {
    this.store.addSection(result.section, result.position, created => {
      if (result.ruleIds.length === 0) {
        this.closeWizard();
        return;
      }
      this.store.updateSectionRules(created.id, result.ruleMode, result.ruleIds, () =>
        this.closeWizard(),
      );
    });
  }

  /** Opens the rules assistant with the node preselected. */
  openRules(nodeId: string): void {
    this.rulesNodeId.set(nodeId);
  }

  /** Closes the rules assistant without saving. */
  closeRules(): void {
    this.rulesNodeId.set(null);
  }

  /** Saves the rules of a node; on error the editor stays open with the choice. */
  onRulesSave(nodeId: string, choice: RulesChoice): void {
    this.store.saveRules(nodeId, choice, () => this.closeRules());
  }

  /** Name of a node of the roadmap, for the title of its rules. */
  nodeNameOf(nodeId: string): string {
    return activitiesOf(this.store.sections()).find(node => node.id === nodeId)?.name ?? '';
  }

  /** What the rule of a node can require: the nodes above it in its unit. */
  nodeCandidates(nodeId: string): RuleCandidate[] {
    return nodeRuleCandidates(this.store.sections(), this.store.connections(), nodeId);
  }

  savedPrerequisitesOf(nodeId: string): string[] {
    return prerequisitesOf(this.store.connections(), nodeId);
  }

  /** The saved rule of a node when it has groups; a flat rule is read from the edges instead. */
  savedRuleOf(nodeId: string): RuleGroup | undefined {
    const node = activitiesOf(this.store.sections()).find(candidate => candidate.id === nodeId);
    return node ? combinedRuleOf(node) : undefined;
  }

  savedModeOf(nodeId: string): PrerequisiteMode {
    const node = activitiesOf(this.store.sections()).find(candidate => candidate.id === nodeId);
    return node ? prerequisiteModeOf(node) : 'AND';
  }

  /** Whether the rules of the unit are open. */
  readonly unitRulesOpen = signal(false);

  /** Opens the rules of the unit; a no-op when the section is not a roadmap unit yet. */
  openUnitRules(): void {
    if (!this.unit()) return;
    this.unitRulesOpen.set(true);
  }

  /** What the rule of a unit can require: the units before it in the course. */
  unitCandidates(sectionId: string): RuleCandidate[] {
    return unitRuleCandidates(this.store.sections(), sectionId);
  }

  /** Saves the rules of the unit; on error the editor stays open with the choice. */
  onUnitRulesSave(sectionId: string, choice: RulesChoice): void {
    this.store.saveUnitRules(sectionId, choice, () => this.unitRulesOpen.set(false));
  }

  /** Saves the dialog; it only closes once the store confirms, so an error keeps what was typed. */
  onSave(r: EditorResult, turnOffConfirmed = false): void {
    const e = this.editing();
    if (!e || this.nodeSaving() || this.pendingTurnOff()) return;
    const close = (): void => {
      this.nodeSaving.set(false);
      this.cancelEditing();
    };
    // A failed step keeps the editor open with what was typed, ready to save again.
    const failed = (): void => this.nodeSaving.set(false);
    if (e.isNew) {
      if (!r.title.trim()) return;
      this.nodeSaving.set(true);
      // A rule only comes when the teacher opened the rules tab; without it the node is created
      // without prerequisites and opens as soon as it exists. An empty rule means the same.
      if (r.ruleIds === undefined) {
        this.store.addActivityAfterPrevious(e.sectionId, newNodeFromEditor(r), close, failed);
      } else {
        this.store.addActivityAt(
          e.sectionId,
          newNodeFromEditor(r),
          '__end',
          close,
          failed,
          r.rule ?? flatRule(r.ruleMode ?? 'AND', r.ruleIds),
        );
      }
    } else if (e.nodeId) {
      const nodeId: string = e.nodeId;
      const current = this.store.sectionById(e.sectionId)?.activities.find(a => a.id === nodeId);
      // A boundary has no editable type and the backend refuses its edit (HU-64).
      if (!current || !isEditableActivity(current)) return;
      // Availability travels on its own endpoint (T-41.3, PATCH /nodes/{id}/availability),
      // chained after the edit: if the edit fails, availability stays untouched.
      const availabilityChanged =
        r.available !== undefined && r.available !== (current.available ?? true);
      if (availabilityChanged && r.available === false && !turnOffConfirmed) {
        const requirers = this.store.requirersOf(nodeId);
        if (requirers.length > 0) {
          this.pendingTurnOff.set({
            nodeId,
            name: current.name,
            requirerNames: requirers.map(requirer => requirer.name),
            result: r,
          });
          return;
        }
      }
      this.nodeSaving.set(true);
      const dto = editedNodeFromEditor(r, current);
      // The rule (edited in the same dialog) travels on its own endpoint; the AI flag last.
      const saveAi = (): void => {
        // `null` is a value of its own here: the node gives the decision back to the challenge.
        const usesAi = r.usesAi === undefined ? (current.usesAi ?? null) : r.usesAi;
        if (usesAi === (current.usesAi ?? null)) {
          close();
          return;
        }
        this.store.updateAiUsage(nodeId, usesAi, close, failed);
      };
      const saveRules = (): void => {
        // A recovery node keeps no rules: the store removes its prerequisites (and every reference
        // to it) after the edit, so the rule the dialog still holds must not be written back.
        if (dto.livesPolicy === 'RECOVERY' || r.ruleIds === undefined) {
          saveEffects();
          return;
        }
        // The same write the rules editor and the map use: the tree when the rule has groups, the
        // flat rule otherwise, so a group built in this dialog reaches the backend as a group.
        this.store.saveRules(
          nodeId,
          {
            mode: r.ruleMode ?? 'AND',
            prerequisiteIds: [...r.ruleIds],
            ...(r.rule ? { rule: r.rule } : {}),
          },
          saveEffects,
          failed,
        );
      };
      const saveEffects = (): void => {
        const effects = r.allowedItemEffects;
        // No override allows every item, so only a different list is saved, an empty one included.
        const currentEffects = current.allowedItemEffects ?? ITEM_EFFECTS;
        if (
          effects === undefined ||
          (effects.length === currentEffects.length &&
            effects.every(effect => currentEffects.includes(effect)))
        ) {
          saveAi();
          return;
        }
        this.store.updateItemEffects(nodeId, effects, saveAi, failed);
      };
      const saveAvailability = (): void => {
        if (availabilityChanged && r.available !== undefined) {
          if (r.available === false) this.store.turnOff(nodeId, saveRules, failed);
          else this.store.updateAvailability(nodeId, true, saveRules, failed);
        } else {
          saveRules();
        }
      };
      this.store.editActivity(e.sectionId, nodeId, dto, saveAvailability, failed);
    }
  }

  cancelTurnOff(): void {
    this.pendingTurnOff.set(null);
  }

  confirmTurnOff(): void {
    const pending = this.pendingTurnOff();
    this.pendingTurnOff.set(null);
    if (pending && this.editing()?.nodeId === pending.nodeId) this.onSave(pending.result, true);
  }
}

/** Whether a node is the reading node of a resource: by its content id, or a link by its URL. */
function readsResource(node: Activity, resource: SectionResource): boolean {
  if (node.type !== 'theory') return false;
  // A node linked to a Courses content points at its id, whatever the kind of resource is.
  if (node.contentId === resource.id) return true;
  if (resource.kind === 'FILE') return false;
  return !!resource.url && node.resourceUrl === resource.url;
}

/** Mandatory reading node of a resource, named after it. */
function readingNodeOf(resource: SectionResource): NewActivity {
  return {
    name: resource.title,
    type: 'theory',
    isMandatory: true,
    resourceUrl: resource.kind === 'FILE' ? undefined : (resource.url ?? undefined),
    contentId: resource.id,
  };
}

/** Mode of the group each node of a rule tree sits in, the innermost one when it is nested. */
function leafModes(rule: RuleGroup): [string, PrerequisiteMode][] {
  const found = new Map<string, PrerequisiteMode>();
  const visit = (node: RuleNode, op: PrerequisiteMode): void => {
    if (isRuleGroup(node)) node.operands.forEach(operand => visit(operand, node.op));
    else if (!found.has(node.elementId)) found.set(node.elementId, op);
  };
  visit(rule, rule.op);
  return [...found];
}

/**
 * What the node dialog shows of a node, as one comparable string. A reload of the roadmap keeps the
 * same value unless another professor changed something the dialog would show.
 * @param node the node to fingerprint
 */
function nodeFingerprint(node: Activity): string {
  return JSON.stringify([
    node.name,
    node.type,
    node.description ?? '',
    node.challengeId ?? '',
    node.difficulty ?? '',
    node.allowedRetries ?? '',
    node.timeLimitMinutes ?? '',
    node.livesPolicy ?? '',
    node.isMandatory,
    node.available ?? true,
    node.availableFrom ?? '',
    node.availableUntil ?? '',
    node.usesAi ?? '',
    (node.aiRoles ?? []).join(','),
    (node.allowedItemEffects ?? []).join(','),
    node.iconKey ?? '',
    node.contentId ?? '',
    node.resourceUrl ?? '',
  ]);
}
