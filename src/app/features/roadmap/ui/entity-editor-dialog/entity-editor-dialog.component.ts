import { HttpContext } from '@angular/common/http';
import {
  Component,
  type OnInit,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, map, type Subscription } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericCheckbox,
  GenericConfirmModal,
  GenericDateTimeField,
  GenericDrawer,
  GenericDropdown,
  GenericIcon,
  GenericInput,
  GenericImportButton,
  GenericModal,
  GenericOptionCards,
  type GenericOptionCard,
  GenericSearchField,
  GenericSegmented,
  type GenericSegmentedOption,
  type GenericMenuItem,
  GenericSelect,
  type GenericSelectOption,
  GenericSpinner,
  GenericStatusIcon,
  GenericSwitch,
  type GenericTabItem,
  GenericTabs,
  GenericTextarea,
  GenericToast,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { SKIP_ERROR_TOAST } from '../../../../core/http/http-context-tokens';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import type { ChallengePreview } from '../../../challenges/types/challenge-preview';
import {
  CONTENT_FILE_ACCEPT,
  MAX_CONTENT_FILE_BYTES,
  validateContentFile,
} from '../../../courses/data-access/course-content.models';
import { CourseContentService } from '../../../courses/data-access/course-content.service';
import { CourseHtmlPageService } from '../../../courses/data-access/course-html-page.service';
import {
  HTML_PAGE_MAX_BYTES,
  htmlPageBytes,
  htmlPageFragment,
  renderHtmlPage,
  sanitizeHtmlPage,
} from '../../../courses/data-access/html-page';
import type { ContentPreview } from '../../../courses/data-access/content-preview';
import { ContentPreviewComponent } from '../../../courses/ui/content-preview/content-preview.component';
import { HtmlPageFrameComponent } from '../../../courses/ui/html-page-frame/html-page-frame.component';
import type { CourseCatalogManageOffer } from '../../../marketplace/data-access/catalog-manage.models';
import type { Biome, AttachmentType } from '../../domain/world-gen/world-types';
import { ROADMAP_HELP_TOPICS } from '../../help-topics';
import {
  challengePoolTypeOf,
  emptyChallengePoolCatalog,
  type ChallengePoolCatalog,
  type ChallengePoolChoices,
  type ChallengePoolItem,
  type ChallengePoolType,
} from '../../data-access/challenge-pool/challenge-pool.models';
import {
  ICON_KEYS,
  XP_BY_DIFFICULTY,
  type Difficulty,
  type IconKey,
  type ItemEffect,
  ITEM_EFFECTS,
  type LivesPolicy,
  type MaterialChoices,
  type NodeType,
  type PrerequisiteMode,
  type RuleGroup,
  type RuleNode,
} from '../../data-access/roadmap/roadmap.models';
import {
  addDraftLeaf,
  draftFromRule,
  draftLeafIds,
  draftToRule,
  dissolveDraftGroup,
  groupMarkedOperands,
  lastGroupId,
  removeDraftLeaf,
  requirementLeaf,
  requirementSummary,
  setDraftOp,
  type RequirementDraft,
  type RequirementGroupDraft,
  type RequirementRef,
} from '../../domain/requirement-picker';
import { isRuleGroup, needsRuleTree, ruleLeaves } from '../../domain/rule-tree';
import {
  NO_PREREQUISITE_OPTIONS,
  optionIdsOf,
  ruleNamesSection,
  type PrerequisiteOption,
  type PrerequisiteOptions,
  type PrerequisiteSection,
} from '../../domain/prerequisite-options';
import { AllowedItemsPickerComponent } from '../allowed-items-picker/allowed-items-picker.component';
import { PrerequisitePickerComponent } from '../prerequisite-picker/prerequisite-picker.component';
import {
  RequirementsRulePanelComponent,
  requirementOperandRows,
  ruleOperandRowId,
  type RequirementsRuleOperand,
} from '../requirements-rule-panel/requirements-rule-panel.component';
import type { RuleCandidate } from '../../domain/unlock-rules';
import { Icon3dComponent } from '../icon-3d/icon-3d.component';
import { MonacoEditorComponent } from '../../../challenges/practical-challenges/ui/monaco/monaco-editor.component';
import { ATTACHMENT_TYPE_LABEL, ICON_KEY_LABEL, NODE_TYPE_LABEL } from '../labels';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { QuizEditActionComponent } from '../../../challenges/ui/quiz-edit-action/quiz-edit-action.component';
import {
  QuizEditAvailability,
  offersQuizEdit,
  quizEditAvailability,
} from '../../../challenges/utils/quiz-edit-availability.util';
import {
  countIsInvalid,
  countOf,
  dateTimeFieldValue,
  isChallengeType,
  isoToLocalDateTime,
  localDateTimeToIso,
  windowClosesBeforeItOpens,
} from './editor-mappers';

/** Value of the "no material" option of the selector (HU-04). */
const NO_MATERIAL = '';

/** Length a unit or node name must have, as the backend validates it (`GraphValidation`). */
const NAME_MIN_LENGTH = 3;
const NAME_MAX_LENGTH = 80;
/** A node name can be shorter than a unit's (`GraphValidation.NODE_NAME_MIN_LENGTH`). */
const NODE_NAME_MIN_LENGTH = 2;

/** Biomes a section can be set to, in the editor's order (T-41.2). */
const BIOME_VALUES: readonly Biome[] = [
  'meadow',
  'desert',
  'snow',
  'lava',
  'space',
  'japan',
  'zombie',
  'cyberpunk',
  'cemetery',
  'pirate',
];

/** Unknown biome value -> meadow, so an unrecognized option never leaks into the model. */
function normalizeBiome(value: string): Biome {
  return (BIOME_VALUES as readonly string[]).includes(value) ? (value as Biome) : 'meadow';
}

/** Course-level publications must omit an empty Courses section id. */
function normalizeCourseSectionId(value: string | undefined): string | undefined {
  return value === '' ? undefined : value;
}

export type EditorKind = 'section' | 'module' | 'attachment' | 'node';

/** Tabs the node editor shows: identity, availability, rules (when it has any) and appearance. */
export type NodeEditorTab = 'identity' | 'availability' | 'rules';

/**
 * Prefix of the tab and panel ids the dialog renders. It must match what `GenericTabs`
 * generates from `idPrefix` (`<prefix>-tab-<id>` and `<prefix>-panel-<id>`).
 */
const TAB_PREFIX = 'node-editor';

type ChallengeTypeFilter = 'ALL' | ChallengePoolType;

export interface EditorResult {
  /** Roadmap node name; challenge nodes use the Motor challenge title. */
  title: string;
  description: string;
  color?: string;
  biome?: Biome;
  type?: AttachmentType;
  url?: string;
  nodeType?: NodeType;
  challengeId?: string;
  isMandatory?: boolean;
  // Lives policy for challenge nodes (T-41.3). Absent means keep the current one.
  livesPolicy?: LivesPolicy;
  // Visible but not startable when false (T-41.3). Absent means keep the current one.
  available?: boolean;
  // Icon chosen for a challenge node (HU-43, T-43.3). Absent means keep the current one.
  iconKey?: IconKey;
  // Courses material chosen for a reading node (HU-04, T-04.3): null unlinks it. Absent means
  // keep the current one — the materials could not be listed, so nothing was chosen.
  contentId?: string | null;
  // Rule of the node, edited inside this dialog: what has to be completed before it. Absent means
  // keep the current rule.
  ruleIds?: string[];
  ruleMode?: PrerequisiteMode;
  /** Full rule when it says more than the flat fields (groups or a minimum XP). */
  rule?: RuleGroup;
  // Difficulty of a challenge node, saved by the backend (XP by difficulty). Absent for the rest.
  difficulty?: Difficulty;
  /** Effects of the items the node allows; absent means no override, [] means none. */
  allowedItemEffects?: ItemEffect[];
  /**
   * Availability window of the node, as ISO-8601 instants. Absent means no bound: the node is
   * always open on that side.
   */
  availableFrom?: string;
  availableUntil?: string;
  /**
   * Attempts a challenge node allows, overriding the Motor's own (P-23). Absent is not zero: it
   * leaves the Motor deciding.
   */
  allowedRetries?: number | null;
  /** Time limit of a challenge node in minutes. Absent means the challenge has no time limit. */
  timeLimitMinutes?: number | null;
  /**
   * Whether the node uses the platform AI. Saved by its own endpoint, not by the node body, so the
   * host writes it once the rest of the node is stored.
   */
  usesAi?: boolean;
}

/** Edit the challenge of the node at the Motor: the form to give back, and which challenge. */
export interface EditChallengeRequest {
  readonly result: EditorResult;
  readonly challengeTitle: string;
  readonly challengeType: 'PRACTICAL' | 'THEORETICAL';
}

/**
 * A new reading coming back from uploading its resource: the dialog links it on its own once the
 * unit's files show one that was not there when the teacher left (`knownIds`).
 */
export interface PendingLink {
  readonly knownIds: readonly string[];
}

/**
 * Where the content of a new reading comes from: the unit's files, a file uploaded now, or an HTML
 * page written now.
 */
type MaterialSource = 'new' | 'link' | 'video' | 'html';
type ExternalResourceType = 'LINK' | 'VIDEO_EXTERNAL';
type RichContentFormat = 'html' | 'markdown';
type RichContentEditorTab = 'edit' | 'preview';
type RichContentExit = 'editor' | 'dialog';

interface PublishedResource {
  readonly id: string;
  readonly title: string;
}

/** One clearly explained source from which a new reading can get its content. */
@Component({
  selector: 'app-entity-editor-dialog',
  standalone: true,
  imports: [
    AllowedItemsPickerComponent,
    QuizEditActionComponent,
    OverlayFocusDirective,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericCheckbox,
    GenericConfirmModal,
    GenericDateTimeField,
    GenericDrawer,
    GenericDropdown,
    GenericIcon,
    GenericInput,
    GenericImportButton,
    GenericModal,
    GenericOptionCards,
    GenericSearchField,
    GenericSegmented,
    GenericSelect,
    GenericSpinner,
    GenericStatusIcon,
    GenericSwitch,
    GenericTabs,
    GenericTextarea,
    GenericToast,
    GenericTooltip,
    HelpHintComponent,
    MonacoEditorComponent,
    ContentPreviewComponent,
    HtmlPageFrameComponent,
    Icon3dComponent,
    PrerequisitePickerComponent,
    RequirementsRulePanelComponent,
    TPipe,
  ],
  templateUrl: './entity-editor-dialog.component.html',
  styleUrls: ['./entity-editor-dialog.component.css', './entity-editor-dialog.fields.css'],
})
export class EntityEditorDialogComponent implements OnInit {
  protected readonly help = ROADMAP_HELP_TOPICS;
  readonly kind = input<EditorKind>('section');
  readonly heading = input('');
  readonly initialTitle = input('');
  readonly initialDescription = input('');
  readonly initialColor = input('#6366f1');
  readonly initialBiome = input<Biome>('meadow');
  readonly initialType = input<AttachmentType>('document');
  readonly initialUrl = input('');
  readonly initialNodeType = input<NodeType>('theory');
  readonly initialChallengeId = input('');
  /** Title the Motor answered for a challenge that may not be in the pool yet (hand-back). */
  readonly initialChallengeTitle = input('');
  /** Whether the challenge was just created and returned to this drawer (announcement). */
  readonly initialChallengeCreatedNotice = input(false);
  readonly initialIsMandatory = input(true);
  readonly initialLivesPolicy = input<LivesPolicy>('STANDARD');
  readonly initialAvailable = input(true);
  /** The Motor archived the saved challenge (T-32.1): the dialog explains how to fix the node. */
  readonly challengeUnavailable = input(false);
  /** Who is editing the node: the quiz questions of a challenge are offered only to its author. */
  readonly currentUserId = input<string | null>(null);
  /** An administrator manages every challenge, as in the catalog. */
  readonly isAdmin = input(false);
  readonly initialIconKey = input<IconKey | undefined>(undefined);
  /** Courses material the reading node is linked to (HU-04); undefined when none. */
  readonly initialContentId = input<string | undefined>(undefined);
  /** A saved HTML or Markdown resource opens directly in its source workspace. */
  readonly openRichContentFormat = input<RichContentFormat | null>(null);
  /** Files of the unit the reading node can be linked to, as read from Courses (T-04.3). */
  readonly materials = input<MaterialChoices>({ status: 'unmatched', materials: [] });
  /** Motor challenges of both modalities a challenge node can link to (HU-47). */
  readonly challengePool = input<ChallengePoolCatalog>(emptyChallengePoolCatalog());
  /** Retries reported by the Motor (P-23): shown read-only, never edited here. */
  readonly retriesFromMotor = input<number | null>(null);
  /** Whether the course has the platform AI on. A course with it off turns the node's AI off. */
  readonly aiEnabled = input(true);
  /** Whether the saved node already uses the AI (backend `uses_ai`); absent means off. */
  readonly initialUsesAi = input(false);
  /** Availability window of the node, as ISO-8601 instants; absent means no bound. */
  readonly initialAvailableFrom = input<string | undefined>(undefined);
  readonly initialAvailableUntil = input<string | undefined>(undefined);
  /** Attempts override and time limit of a challenge node; absent leaves them unset. */
  readonly initialAllowedRetries = input<number | undefined>(undefined);
  readonly initialTimeLimitMinutes = input<number | undefined>(undefined);
  readonly initialItemEffects = input<readonly ItemEffect[] | undefined>(undefined);
  /** New nodes are always created available (backend default); the flag is edited afterwards. */
  readonly isNew = input(false);
  /** Whether the current role can complete the authoring flow this button starts. */
  readonly canCreateChallenge = input(false);
  readonly challengeAuthoring = input(false);
  /** Hides the node type: a challenge node takes it from the challenge chosen in the list. */
  readonly hideNodeType = input(false);

  /**
   * Saved difficulty of a challenge node. Only the difficulty is offered: the backend does not
   * store other per-course parameters yet, and the retries belong to the Motor (P-23).
   */
  readonly initialDifficulty = input<Difficulty | undefined>(undefined);

  /** What the rule of the node can require: the nodes above it in its unit (HU-06). */
  readonly ruleCandidates = input<readonly RuleCandidate[]>([]);
  /** Saved prerequisites of the node, the starting point of the rule section. */
  readonly initialRuleIds = input<readonly string[]>([]);
  /** Saved mode of the rule, the starting point of the rule section. */
  readonly initialRuleMode = input<PrerequisiteMode>('AND');
  /**
   * The node has a rule with groups (HU-59): the checkboxes here cannot say it, so the rule is
   * left alone and the teacher is sent to the rules editor.
   */
  readonly rulesCombined = input(false);
  /** Full tree the host offers to the picker; the map builds it from every mandatory node. */
  readonly ruleOptions = input<PrerequisiteOptions>(NO_PREREQUISITE_OPTIONS);
  /** Saved rule when it has groups (HU-59); absent leaves the flat fields as the whole rule. */
  readonly initialRule = input<RuleGroup | undefined>(undefined);

  /** A new reading can send the teacher to upload its resource (the host handles it). */
  readonly canAddResource = input(false);
  /** The Courses section for publications; absent for course-level OWN-unit content. */
  readonly allowHtmlPage = input(true);
  /** Destination for an inline upload started from this drawer. */
  readonly courseCohortId = input<string | null>(null);
  readonly courseSectionId = input<string>();
  /** The reading comes back from uploading its resource: link it once it is listed. */
  readonly pendingLink = input<PendingLink | null>(null);

  readonly saveResult = output<EditorResult>();
  /** The teacher leaves to upload the resource: carries what was typed, to come back to it. */
  readonly addResource = output<EditorResult>();
  /** The teacher leaves to write an HTML page for the reading, carrying what was typed. */
  readonly addHtmlPage = output<EditorResult>();
  /** The resource uploaded meanwhile got linked on its own: the host confirms it (a toast). */
  readonly materialLinked = output<string>();
  /** Emitted after an inline upload so the host refreshes its material cache. */
  readonly resourceUploaded = output<string>();
  readonly cancelled = output<void>();
  /** The teacher asks to read the materials again after Courses failed. */
  readonly retryMaterials = output<void>();
  /** The teacher asks to read the Motor challenge pool again after it failed (HU-47). */
  readonly retryChallengePool = output<void>();
  /**
   * The teacher asks to author a new challenge for this node, starting from what the dialog
   * already holds (node name, description and node type); the entry URL locks that modality.
   * A non-empty node name becomes the Motor challenge title.
   */
  readonly createChallenge = output<EditorResult>();
  /** The teacher asks to edit the challenge chosen on the node, at the Motor. */
  readonly editChallenge = output<EditChallengeRequest>();
  /** Another challenge was picked (or the type cleared it): the host reads its Motor retries. */
  readonly challengeSelected = output<string>();

  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);
  private readonly challenges = inject(ChallengesService);
  private readonly courseContentService = inject(CourseContentService, { optional: true });
  private readonly courseHtmlPageService = inject(CourseHtmlPageService, { optional: true });

  /** Name students see on the roadmap node. */
  readonly title = signal('');
  private lastInitialTitle = '';
  private lastHandledChallengeId = '';
  private userEditedTitle = false;
  readonly description = signal('');
  readonly color = signal('#6366f1');
  readonly biome = signal<Biome>('meadow');
  readonly type = signal<AttachmentType>('document');
  readonly url = signal('');
  readonly nodeType = signal<NodeType>('theory');
  readonly challengeId = signal('');
  /**
   * Title the Motor answered for the linked challenge, used when neither the pool nor the parent
   * sent one (T-51): the selector labelled such a challenge "not in the catalog" although it only
   * meant nobody had its title at hand.
   */
  readonly resolvedChallengeTitle = signal('');
  /** What the Motor answers for the linked challenge (T-37): retries, level and time limit. */
  readonly previewedChallenge = signal<ChallengePreview | null>(null);
  /** Challenge the preview belongs to, so another id resolves again. */
  private previewedFor = '';
  /** Read in flight, dropped when the linked challenge changes. */
  private previewRequest?: Subscription;
  /** Name help under the title field: which name the field shows for each kind of node. */
  readonly titleHint = computed(() => {
    this.i18n.lang();
    if (this.kind() !== 'node') return '';
    if (this.isChallengeType() && !!this.challengeId().trim()) {
      return this.i18n.t('entityEditor.linkedChallengeNameHint');
    }
    return this.i18n.t('entityEditor.nodeNameHint');
  });
  readonly isMandatory = signal(true);
  readonly livesPolicy = signal<LivesPolicy>('STANDARD');
  /** Whether the node uses the platform AI; forced off while the course has the AI disabled. */
  readonly usesAi = signal(false);
  readonly available = signal(true);
  readonly iconKey = signal<IconKey | undefined>(undefined);
  readonly contentId = signal(NO_MATERIAL);
  /** Whether the material field was left once: only then does a missing material show as an error. */
  readonly materialTouched = signal(false);
  /** Rule of the node: what has to be completed before it (edited in this same dialog). */
  readonly ruleIds = signal<string[]>([]);
  readonly ruleMode = signal<PrerequisiteMode>('AND');
  readonly selecting = signal(false);
  private readonly ruleDraft = signal<RequirementDraft | null>(null);
  readonly ruleMarked = signal<readonly string[]>([]);
  readonly ruleAnnouncement = signal('');

  readonly difficulty = signal<Difficulty>('MEDIUM');

  // Window and challenge limits: the fields keep the `datetime-local` text the teacher types, and
  // the counters their raw text, so an empty field stays empty instead of turning into a zero.
  readonly availableFromField = signal('');
  readonly availableUntilField = signal('');
  readonly allowedRetriesField = signal('');
  readonly timeLimitField = signal('');
  /** Effects of the items the node allows, as the editor keeps them. */
  readonly itemEffects = signal<ItemEffect[]>([]);
  readonly itemOffers = input<readonly CourseCatalogManageOffer[]>([]);

  /** Open tab of the node editor; the other kinds show their whole form at once. */
  readonly activeTab = signal<NodeEditorTab>('identity');
  /** Prefix `GenericTabs` derives the tab and panel ids from; the panels below repeat them. */
  protected readonly tabPrefix = TAB_PREFIX;

  // Filters of the challenge list: name, modality and difficulty.
  readonly challengeSearch = signal('');
  readonly challengeTypeFilter = signal<ChallengeTypeFilter>('ALL');
  readonly challengeDifficultyFilter = signal<'ALL' | Difficulty>('ALL');
  readonly challengeCreatedNotice = signal(false);
  /** The handed-back challenge whose "created" notice was already raised. */
  private noticedChallengeId: string | null = null;

  /** New readings wait for the teacher to explicitly choose their content source. */
  readonly materialSource = signal<MaterialSource | undefined>(undefined);
  readonly uploadModalOpen = signal(false);
  readonly isUploadDragging = signal(false);
  readonly selectedUploadFiles = signal<File[]>([]);
  readonly uploadingResource = signal(false);
  readonly uploadError = signal('');
  readonly resourceLimitError = signal('');
  readonly publishedResources = signal<readonly PublishedResource[]>([]);
  readonly resourcePublishedNotice = signal(false);
  readonly resourceRemovalOpen = signal(false);
  readonly resourceToRemove = signal<PublishedResource | null>(null);
  readonly removingResourceId = signal<string | null>(null);
  readonly resourceRemovalError = signal('');
  private resourcePublishedNoticeTimer: ReturnType<typeof setTimeout> | null = null;
  readonly fileAccept = CONTENT_FILE_ACCEPT;
  readonly externalModalOpen = signal(false);
  readonly externalResourceType = signal<ExternalResourceType>('LINK');
  readonly externalUrl = signal('');
  readonly externalError = signal('');
  readonly htmlEditorOpen = signal(false);
  readonly richContentFormat = signal<RichContentFormat>('html');
  readonly richContentEditorTab = signal<RichContentEditorTab>('edit');
  /** Each format owns a distinct draft; switching syntax never converts or overwrites it. */
  readonly richContentSources = signal<Record<RichContentFormat, string>>({
    html: '',
    markdown: '',
  });
  private readonly richContentBaseline = signal<Record<RichContentFormat, string>>({
    html: '',
    markdown: '',
  });
  readonly richContentSource = computed(() => this.richContentSources()[this.richContentFormat()]);
  readonly hasUnsavedRichContent = computed(() => {
    const sources = this.richContentSources();
    const baseline = this.richContentBaseline();
    return sources.html !== baseline.html || sources.markdown !== baseline.markdown;
  });
  readonly richContentLeaveConfirmationOpen = signal(false);
  private pendingRichContentExit: RichContentExit | null = null;
  readonly htmlLoading = signal(false);
  readonly htmlSaving = signal(false);
  readonly htmlSaveError = signal('');
  readonly htmlFileError = signal('');
  readonly htmlFileAccept = '.html,.htm,.md,.markdown,text/html,text/markdown';
  readonly htmlTooLarge = computed(
    () =>
      htmlPageBytes(
        this.richContentFormat() === 'markdown'
          ? this.richContentSource()
          : sanitizeHtmlPage(this.richContentSource()).html,
      ) > HTML_PAGE_MAX_BYTES,
  );
  readonly htmlIsEmpty = computed(() =>
    this.richContentFormat() === 'markdown'
      ? !this.richContentSource().trim()
      : !sanitizeHtmlPage(this.richContentSource()).html.replace(/<[^>]*>|&nbsp;|\s/g, ''),
  );
  readonly htmlCanSave = computed(
    () =>
      !!this.courseCohortId() &&
      !!this.title().trim() &&
      !this.htmlLoading() &&
      !this.htmlSaving() &&
      !this.htmlIsEmpty() &&
      !this.htmlTooLarge(),
  );
  /** The author can switch between writing source and checking the student-facing result. */
  readonly richContentEditorTabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'edit', label: this.i18n.t('entityEditor.richContentEditTab') },
      { id: 'preview', label: this.i18n.t('entityEditor.richContentPreviewTab') },
    ];
  });
  /** The same sanitized and sandboxed HTML document that students receive. */
  readonly htmlPreviewDocument = computed(() =>
    renderHtmlPage(
      this.richContentSource(),
      this.title().trim() || this.i18n.t('entityEditor.richContentPreviewFallbackTitle'),
      this.i18n.lang(),
    ),
  );
  /** The exact Markdown viewer students use, with the editor source as its input. */
  readonly markdownPreview = computed<ContentPreview>(() => ({
    kind: 'markdown',
    text: this.richContentSource(),
    truncated: false,
  }));
  /** Resource currently linked to an existing reading; fall back to its node name while loading. */
  readonly currentLinkedResource = computed<PublishedResource | null>(() => {
    if (this.isNew() || this.contentId() === NO_MATERIAL) return null;
    const material = this.materials().materials.find(entry => entry.contentId === this.contentId());
    return {
      id: this.contentId(),
      title: material?.title ?? this.title().trim(),
    };
  });

  readonly visibleResources = computed<readonly PublishedResource[]>(() => {
    this.i18n.lang();
    const resources = this.publishedResources();
    const current = this.currentLinkedResource();
    return current && !resources.some(resource => resource.id === current.id)
      ? [current, ...resources]
      : resources;
  });

  /** A theoretical node can be associated with exactly one file or external resource. */
  readonly hasAssociatedResource = computed(
    () => this.contentId() !== NO_MATERIAL || this.publishedResources().length > 0,
  );
  /** Title of the resource linked on the way back, for the notice. */
  readonly linkedName = signal('');
  /** File linked on its own on the way back: marked as linked while it stays the chosen one. */
  readonly linkedContentId = signal('');
  readonly showLinkedMark = computed(
    () => !!this.linkedContentId() && this.contentId() === this.linkedContentId(),
  );
  /** Set once the initial values are applied, so linking on the way back is not overwritten. */
  private readonly initialized = signal(false);

  /**
   * A new reading opened from «Añadir contenido → Actividad o recurso»: the menu already chose
   * the type, so the dialog does not offer changing it.
   */
  readonly contentFromMenu = computed(
    () =>
      this.kind() === 'node' &&
      this.isNew() &&
      this.canAddResource() &&
      this.initialNodeType() === 'theory',
  );

  /** Offers every resource source when the hosting Courses section can publish it. */
  readonly offerResourceChoice = computed(
    () =>
      this.kind() === 'node' &&
      this.canAddResource() &&
      (this.isNew() || this.contentId() === NO_MATERIAL),
  );

  /** Existing readings keep their chosen file visible; new ones reveal it after the source choice. */
  readonly materialSourceOptions = computed<GenericOptionCard[]>(() => {
    this.i18n.lang();
    const options: GenericOptionCard[] = [
      {
        value: 'new',
        icon: 'upload',
        title: this.i18n.t('entityEditor.materialSourceNew'),
        description: this.i18n.t('entityEditor.materialSourceNewHint'),
      },
      {
        value: 'link',
        icon: 'link',
        title: this.i18n.t('entityEditor.materialSourceLink'),
        description: this.i18n.t('entityEditor.materialSourceLinkHint'),
      },
      {
        value: 'video',
        icon: 'video',
        title: this.i18n.t('entityEditor.materialSourceVideo'),
        description: this.i18n.t('entityEditor.materialSourceVideoHint'),
      },
      ...(this.allowHtmlPage()
        ? [
            {
              value: 'html' as const,
              icon: 'edit' as const,
              title: this.i18n.t('entityEditor.materialSourceRichContentMarkdown'),
              description: this.i18n.t('entityEditor.materialSourceRichContentMarkdownHint'),
            },
          ]
        : []),
    ];

    const titleMissing = !this.title().trim();
    const resourceAlreadyAssociated = this.hasAssociatedResource();
    if (!titleMissing && !resourceAlreadyAssociated) return options;

    return options.map(option => ({
      ...option,
      disabled: true,
      ...(resourceAlreadyAssociated
        ? { disabledReason: this.i18n.t('entityEditor.singleResourceLimit') }
        : {}),
    }));
  });

  /**
   * Options of the material selector: the files of the unit and, when the linked material is no
   * longer listed by Courses, an entry for it so opening the dialog does not unlink it. There is
   * no "no material" option: a reading node always has its content.
   */
  readonly materialOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const options: GenericSelectOption[] = this.materials().materials.map(m => ({
      value: m.contentId,
      label: m.title,
    }));
    const current = this.contentId();
    if (current !== NO_MATERIAL && !options.some(option => option.value === current)) {
      options.push({ value: current, label: this.i18n.t('entityEditor.materialMissing') });
    }
    return options;
  });

  /** The archived challenge is still the chosen one: the teacher has to pick another (T-32.2). */
  readonly archivedChallengeChosen = computed(
    () =>
      this.challengeUnavailable() &&
      !!this.initialChallengeId() &&
      this.challengeId() === this.initialChallengeId(),
  );

  /**
   * Another challenge was picked for an archived one but the node is still off: the backend does
   * not turn it on by itself, so the dialog reminds it (T-32.2).
   */
  readonly reenableHint = computed(
    () => this.challengeUnavailable() && !this.archivedChallengeChosen() && !this.available(),
  );

  /** Explains where the options come from, or why there are none. */
  readonly materialHint = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      this.materials().materials.length > 0
        ? 'entityEditor.materialHintFiles'
        : 'entityEditor.materialHintNone',
    );
  });

  /** Modality of the Motor catalog the current node type reads (HU-47). */
  readonly challengePoolType = computed<ChallengePoolType | undefined>(() =>
    challengePoolTypeOf(this.nodeType()),
  );

  /** Loading/empty/error/ready state of the pool for the current node type (HU-47). */
  readonly challengePoolChoices = computed<ChallengePoolChoices>(() => {
    const type = this.challengePoolType();
    return type ? this.challengePool()[type] : { status: 'empty', challenges: [] };
  });

  /**
   * Both modalities of the catalog together: the list filters by type itself, and choosing a
   * challenge sets the node type. It waits while either modality loads, and a failed modality is
   * reported unless the other one still has challenges to offer.
   */
  readonly challengeCatalog = computed<ChallengePoolChoices>(() => {
    const { PRACTICAL, THEORETICAL } = this.challengePool();
    if (PRACTICAL.status === 'loading' || THEORETICAL.status === 'loading') {
      return { status: 'loading', challenges: [] };
    }
    const pooled = [...THEORETICAL.challenges, ...PRACTICAL.challenges];
    const linked = this.linkedOutOfPool();
    const challenges =
      linked && !pooled.some(c => c.challengeId === linked.challengeId)
        ? [linked, ...pooled]
        : pooled;
    if (challenges.length) return { status: 'ready', challenges };
    const failed = PRACTICAL.status === 'error' || THEORETICAL.status === 'error';
    return { status: failed ? 'error' : 'empty', challenges };
  });

  /**
   * The challenge the node arrives linked to when the pool cannot list it: the pool only holds
   * published challenges, so one just authored from this node (still a draft) is listed from what
   * the node knows, and shows selected instead of an empty catalog. Null without a known title,
   * type and difficulty, or when the challenge is archived (its own notice covers it).
   */
  private readonly linkedOutOfPool = computed<ChallengePoolItem | null>(() => {
    const challengeId = this.initialChallengeId();
    const title = this.initialChallengeTitle().trim();
    const type = challengePoolTypeOf(this.initialNodeType());
    const difficulty = this.initialDifficulty();
    if (!challengeId || !title || !type || !difficulty || this.challengeUnavailable()) return null;
    return { challengeId, type, title, difficulty, authorId: '' };
  });

  /**
   * What the hidden live line reads when a notice appears (missing material, catalog failed or
   * empty). The line is always in the dialog, so the change is announced; the callouts are not
   * live regions themselves (RM-07), since they are created already filled.
   */
  readonly liveNotice = computed(() => {
    this.i18n.lang();
    const read = (title: string, body: string): string =>
      `${this.i18n.t(title)} ${this.i18n.t(body)}`;
    if (this.kind() !== 'node') return '';
    if (!this.isChallengeType()) return '';
    if (this.challengeCreatedNotice()) {
      return read('entityEditor.challengeCreatedTitle', 'entityEditor.challengeCreatedBody');
    }
    switch (this.challengeCatalog().status) {
      case 'error':
        return read('challengePool.errorTitle', 'challengePool.errorKeep');
      case 'empty':
        return read('challengePool.emptyTitle', 'entityEditor.challengeList.emptyBody');
      default:
        return '';
    }
  });

  /** Whether the list can be searched and filtered: not while loading, failed or empty. */
  readonly challengeListShown = computed(() => {
    const status = this.challengeCatalog().status;
    return status !== 'loading' && status !== 'error' && status !== 'empty';
  });

  /** Challenges that pass the filters, ordered by type and then by name. */
  readonly filteredChallenges = computed(() => {
    const query = this.challengeSearch().trim().toLowerCase();
    const type = this.challengeTypeFilter();
    const difficulty = this.challengeDifficultyFilter();
    return this.challengeCatalog()
      .challenges.filter(
        c =>
          (type === 'ALL' || c.type === type) &&
          (difficulty === 'ALL' || c.difficulty === difficulty) &&
          (!query || c.title.toLowerCase().includes(query)),
      )
      .sort((a, b) => a.type.localeCompare(b.type) || a.title.localeCompare(b.title));
  });

  readonly challengeTypeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (['ALL', 'THEORETICAL', 'PRACTICAL'] as const).map(value => ({
      value,
      label: this.i18n.t(`entityEditor.challengeList.types.${value}`),
    }));
  });

  readonly challengeDifficultyOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'ALL', label: this.i18n.t('entityEditor.challengeList.allDifficulties') },
      ...(['BASIC', 'MEDIUM', 'ADVANCED'] as const).map(value => ({
        value,
        label: this.i18n.t(`entityEditor.difficulties.${value}`),
      })),
    ];
  });

  /** Entries of the menu of a column title: the options of its filter, the first one clears it. */
  private filterItems(options: readonly GenericSelectOption[]): GenericMenuItem[] {
    return options.map(option => ({ id: option.value, label: option.label }));
  }

  /** Title of a column that filters: its name, or just the option chosen once the filter is on. */
  private columnLabel(
    column: string,
    options: readonly GenericSelectOption[],
    current: string,
  ): string {
    this.i18n.lang();
    if (current === 'ALL') return column;
    return options.find(option => option.value === current)?.label ?? current;
  }

  readonly challengeTypeItems = computed(() => this.filterItems(this.challengeTypeOptions()));
  readonly challengeDifficultyItems = computed(() =>
    this.filterItems(this.challengeDifficultyOptions()),
  );
  readonly typeColumnLabel = computed(() =>
    this.columnLabel(
      this.i18n.t('entityEditor.challengeList.columns.type'),
      this.challengeTypeOptions(),
      this.challengeTypeFilter(),
    ),
  );
  readonly difficultyColumnLabel = computed(() =>
    this.columnLabel(
      this.i18n.t('entityEditor.challengeList.columns.difficulty'),
      this.challengeDifficultyOptions(),
      this.challengeDifficultyFilter(),
    ),
  );

  setChallengeDifficultyFilter(value: string): void {
    if (value === 'ALL' || value === 'BASIC' || value === 'MEDIUM' || value === 'ADVANCED') {
      this.challengeDifficultyFilter.set(value);
    }
  }

  setChallengeTypeFilter(value: string): void {
    if (value === 'ALL' || value === 'THEORETICAL' || value === 'PRACTICAL') {
      this.challengeTypeFilter.set(value);
    }
  }

  /** Motor title remains authoritative while a newly authored challenge is absent from the pool. */
  readonly selectedChallengeTitle = computed(() => {
    const id = this.challengeId();
    const match = this.challengeCatalog().challenges.find(c => c.challengeId === id);
    if (match?.title?.trim()) return match.title;
    if (id && id === this.initialChallengeId() && this.initialChallengeTitle().trim()) {
      return this.initialChallengeTitle().trim();
    }
    // T-51: the Motor answered the title of a challenge the pool does not list yet.
    return this.resolvedChallengeTitle().trim();
  });

  /** The teacher asked to pick another challenge instead of the one chosen. */
  private readonly choosingAnotherChallenge = signal(false);

  /**
   * The chosen challenge as a summary instead of the whole list, whichever it is: just created in
   * the Motor, picked from the list, or already on a saved node. "Cambiar" brings the list back.
   * An archived one keeps the list on screen, so another can be picked.
   */
  readonly showChallengeSummary = computed(
    () =>
      !!this.challengeId() && !this.archivedChallengeChosen() && !this.choosingAnotherChallenge(),
  );

  readonly createdChallengeType = computed(() =>
    this.nodeType() === 'practical-challenge' ? 'PRACTICAL' : 'THEORETICAL',
  );

  /**
   * The "Editar preguntas" action of the chosen theoretical challenge, with the same rule as the
   * catalog panel: only its author or an administrator gets it, and an archived one shows it closed
   * while it is still the chosen one; a replacement picked for it is judged on its own.
   * Null when the action is not offered, so the generic "Editar" stays for practical challenges.
   */
  readonly chosenQuizEdit = computed<QuizEditAvailability | null>(() => {
    if (!this.canAuthorChallenge() || this.createdChallengeType() !== 'THEORETICAL') return null;
    const id = this.challengeId();
    const item = this.challengeCatalog().challenges.find(c => c.challengeId === id);
    const canManage = this.isAdmin() || (!!item && item.authorId === this.currentUserId());
    if (!offersQuizEdit({ type: 'THEORETICAL' }, canManage)) return null;
    return quizEditAvailability({
      status: this.archivedChallengeChosen() ? 'ARCHIVED' : 'PUBLISHED',
    });
  });

  /** A theoretical challenge someone else authored: neither its data nor its questions are ours. */
  readonly chosenChallengeLocked = computed(
    () =>
      this.canAuthorChallenge() &&
      this.createdChallengeType() === 'THEORETICAL' &&
      this.chosenQuizEdit() === null,
  );

  chooseAnotherChallenge(): void {
    this.choosingAnotherChallenge.set(true);
  }

  /** Name of the chosen challenge, or what is known of it when it is not in the catalog. */
  readonly selectedChallengeLabel = computed(() => {
    const selectedTitle = this.selectedChallengeTitle();
    this.i18n.lang();
    const id = this.challengeId();
    if (selectedTitle) return selectedTitle;
    const label = this.challengeOptions().find(o => o.value === id)?.label;
    return label !== undefined && label !== ''
      ? label
      : this.i18n.t('entityEditor.challengeList.untitled');
  });

  /**
   * Options of the challenge selector: the challenges of the current modality and, when the linked
   * challenge is no longer in the catalog, an entry for it so opening the dialog does not unlink it.
   */
  readonly challengeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const options: GenericSelectOption[] = this.challengePoolChoices().challenges.map(
      challenge => ({
        value: challenge.challengeId,
        label: challenge.title || this.i18n.t('entityEditor.challengeList.untitled'),
      }),
    );
    // Only the challenge the node was saved with: a choice of the other modality is cleared by
    // changeNodeType, so it can never come back here.
    const current = this.challengeId();
    if (
      current &&
      current === this.initialChallengeId() &&
      !options.some(option => option.value === current)
    ) {
      options.unshift({
        value: current,
        label: this.challengeUnavailable()
          ? this.i18n.t('challengePool.currentArchived')
          : this.initialChallengeTitle().trim() ||
            this.resolvedChallengeTitle().trim() ||
            this.i18n.t('challengePool.currentMissing'),
      });
    }
    return options;
  });

  typeLabel = ATTACHMENT_TYPE_LABEL;
  types: AttachmentType[] = ['document', 'video', 'link', 'image', 'exercise'];
  nodeTypeLabel = NODE_TYPE_LABEL;
  nodeTypes: NodeType[] = ['theory', 'theoretical-challenge', 'practical-challenge', 'boss'];
  iconKeys = ICON_KEYS;
  iconKeyLabel = ICON_KEY_LABEL;

  /** The node editor is split in tabs; the other kinds keep their short form in one column. */
  readonly showTabs = computed(() => this.kind() === 'node');

  /**
   * Tabs of the node editor. Rules only exist once the node has something it can require; the
   * icon, the lives policy and the difficulty live with the rest of the node configuration.
   */
  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    const tabs: GenericTabItem[] = [
      { id: 'identity', label: this.i18n.t('entityEditor.tabs.identity') },
      { id: 'availability', label: this.i18n.t('entityEditor.tabs.availability') },
    ];
    if (this.showRules()) tabs.push({ id: 'rules', label: this.i18n.t('entityEditor.tabs.rules') });
    return tabs;
  });

  /** `id` of the panel a tab controls; `GenericTabs` derives the tab's own id the same way. */
  tabPanelId(tab: NodeEditorTab): string {
    return `${TAB_PREFIX}-panel-${tab}`;
  }

  /** `id` of the tab controlling a panel, for the panel's `aria-labelledby`. */
  tabTabId(tab: NodeEditorTab): string {
    return `${TAB_PREFIX}-tab-${tab}`;
  }

  /** Portal creation may precede input binding; initialize only once Angular bound the inputs. */
  ngOnInit(): void {
    this.title.set(this.initialTitle());
    this.lastInitialTitle = this.initialTitle();
    this.description.set(this.initialDescription());
    this.color.set(this.initialColor());
    this.biome.set(this.initialBiome());
    this.type.set(this.initialType());
    this.url.set(this.initialUrl());
    this.nodeType.set(this.initialNodeType());
    this.challengeId.set(this.initialChallengeId());
    this.lastHandledChallengeId = this.initialChallengeId();
    this.userEditedTitle = !this.isNew();
    this.isMandatory.set(this.initialIsMandatory());
    // The editor never shows nor saves the LLM policy: a node saved with it falls back to
    // consuming a life, which is the explicit choice the teacher sees here.
    this.livesPolicy.set(this.initialLivesPolicy() === 'RECOVERY' ? 'RECOVERY' : 'STANDARD');
    this.usesAi.set(this.aiEnabled() && this.initialUsesAi());
    this.available.set(this.initialAvailable());
    this.iconKey.set(this.initialIconKey());
    this.contentId.set(this.initialContentId() ?? NO_MATERIAL);
    this.materialTouched.set(false);
    this.ruleIds.set([...this.initialRuleIds()]);
    this.ruleMode.set(this.initialRuleMode());

    this.difficulty.set(this.initialDifficulty() ?? 'MEDIUM');
    if (this.isNew()) {
      // Every new node opens now and closes a week later; each bound is editable and a value
      // already provided by the host wins.
      const now = new Date();
      this.availableFromField.set(
        this.initialAvailableFrom()
          ? isoToLocalDateTime(this.initialAvailableFrom())
          : dateTimeFieldValue(now),
      );
      this.availableUntilField.set(
        this.initialAvailableUntil()
          ? isoToLocalDateTime(this.initialAvailableUntil())
          : dateTimeFieldValue(now, 7),
      );
    } else {
      this.availableFromField.set(isoToLocalDateTime(this.initialAvailableFrom()));
      this.availableUntilField.set(isoToLocalDateTime(this.initialAvailableUntil()));
    }
    this.allowedRetriesField.set(this.textOfCount(this.initialAllowedRetries()));
    this.timeLimitField.set(this.textOfCount(this.initialTimeLimitMinutes()));
    // No list means no override, which the Motor reads as every item allowed: a new challenge
    // and a node saved without one open with everything ticked. A saved or restored list (even an
    // empty one) is kept as it is.
    const initialEffects = this.initialItemEffects();
    this.itemEffects.set([...(initialEffects ?? ITEM_EFFECTS)]);
    this.initialized.set(true);
    const richContentFormat = this.openRichContentFormat();
    if (richContentFormat) this.openHtmlEditor(richContentFormat);
  }

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.resourcePublishedNoticeTimer) clearTimeout(this.resourcePublishedNoticeTimer);
    });
    effect(() => {
      if (!this.initialized() || this.kind() !== 'node' || !this.isChallengeType()) return;
      const id = this.challengeId().trim();
      if (!id) {
        this.lastHandledChallengeId = '';
        this.userEditedTitle = false;
        return;
      }
      const selectedTitle = this.selectedChallengeTitle();
      const normalizedTitle = selectedTitle ? selectedTitle.trim().slice(0, NAME_MAX_LENGTH) : '';

      if (id !== this.lastHandledChallengeId) {
        this.lastHandledChallengeId = id;
        this.userEditedTitle = false;
        if (normalizedTitle) {
          untracked(() => this.title.set(normalizedTitle));
        }
      } else if (!this.userEditedTitle && !this.title().trim() && normalizedTitle) {
        untracked(() => this.title.set(normalizedTitle));
      }
    });
    // The parent can change the title while the dialog stays open after challenge authoring.
    effect(() => {
      const title = this.initialTitle();
      if (!this.initialized() || title === this.lastInitialTitle) return;
      this.lastInitialTitle = title;
      untracked(() => {
        if (this.title() !== title) this.title.set(title);
      });
    });
    // The parent can select a challenge authored elsewhere on a dialog that is already open
    // (hand-back from the authoring flow). The initial inputs are copied only once above, so
    // mirror the fields that may change while the dialog stays open.
    effect(() => {
      const challengeId = this.initialChallengeId();
      const nodeType = this.initialNodeType();
      const available = this.initialAvailable();
      const difficulty = this.initialDifficulty();
      const aiEnabled = this.aiEnabled();
      const initialUsesAi = this.initialUsesAi();
      const challengeCreatedNotice = this.initialChallengeCreatedNotice();
      const initialChallengeTitle = this.initialChallengeTitle().trim();
      if (!this.initialized()) return;
      untracked(() => {
        // Once per challenge handed back: a later change of any other input must not bring the
        // notice back after the user picked another challenge or dismissed it.
        if (challengeCreatedNotice && challengeId !== this.noticedChallengeId) {
          this.noticedChallengeId = challengeId;
          this.challengeCreatedNotice.set(true);
        }
        if (this.challengeId() !== challengeId) this.challengeId.set(challengeId);
        if (this.nodeType() !== nodeType) this.nodeType.set(nodeType);
        if (this.available() !== available) this.available.set(available);
        if (difficulty !== undefined && this.difficulty() !== difficulty) {
          this.difficulty.set(difficulty);
        }
        if (initialChallengeTitle && this.isNew() && !this.userEditedTitle) {
          this.title.set(initialChallengeTitle.slice(0, NAME_MAX_LENGTH));
        }
        // A course that turns the AI off turns it off on the node too: it can never be saved on.
        const allowed = aiEnabled ? initialUsesAi : false;
        if (this.usesAi() !== allowed) this.usesAi.set(allowed);
      });
    });
    // Coming back from uploading the resource: link it as soon as the unit's files show it. Only
    // when exactly one is new (two would be a guess) and the teacher chose nothing yet.
    effect(() => {
      const pending = this.pendingLink();
      if (!pending || !this.initialized()) return;
      const materials = this.materials();
      if (materials.status !== 'ready' || this.contentId() !== NO_MATERIAL) return;
      const known = new Set(pending.knownIds);
      const fresh = materials.materials.filter(m => !known.has(m.contentId));
      if (fresh.length !== 1) return;
      untracked(() => {
        this.pickMaterial(fresh[0].contentId);
        this.linkedName.set(fresh[0].title);
        this.linkedContentId.set(fresh[0].contentId);
        this.materialLinked.emit(fresh[0].title);
      });
    });
    // The linked challenge answers its own name and its own limits: teaching staff may read the
    // preview of any challenge (issue #302), so the dialog stops asking the pool or the parent for
    // what only the Motor knows (T-37), and keeps the label it had when the Motor refuses the read.
    effect(() => {
      const challengeId = this.challengeId();
      if (!challengeId || challengeId === this.previewedFor) return;
      this.previewedFor = challengeId;
      this.previewedChallenge.set(null);
      this.resolvedChallengeTitle.set('');
      this.previewRequest?.unsubscribe();
      this.previewRequest = this.challenges
        .getChallengePreview(challengeId, {
          context: new HttpContext().set(SKIP_ERROR_TOAST, true),
        })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: preview => {
            this.previewedChallenge.set(preview);
            this.resolvedChallengeTitle.set(preview.title ?? '');
          },
          error: () => {
            this.previewedChallenge.set(null);
            this.resolvedChallengeTitle.set('');
          },
        });
    });
  }

  /** Starts the selected inline resource flow without leaving the node drawer. */
  setMaterialSource(value: string | undefined): void {
    if (value !== 'new' && value !== 'link' && value !== 'video' && value !== 'html') return;
    if (this.hasAssociatedResource()) {
      this.materialSource.set(undefined);
      this.resourceLimitError.set(this.i18n.t('entityEditor.singleResourceLimit'));
      return;
    }
    if (!this.title().trim()) return;
    this.resourceLimitError.set('');
    // Keep the card selection in sync with the kit while its flow is open.
    // The close/cancel handlers clear it, which lets the same card emit again.
    this.materialSource.set(value);
    if (value === 'new') {
      this.openUploadModal();
      return;
    }
    if (value === 'html') {
      this.openHtmlEditor('html');
      return;
    }
    if (value === 'link' || value === 'video') {
      this.externalResourceType.set(value === 'link' ? 'LINK' : 'VIDEO_EXTERNAL');
      this.externalUrl.set('');
      this.externalError.set('');
      this.externalModalOpen.set(true);
    }
  }

  /** Replaces the drawer body with the HTML authoring workspace, preserving the node draft. */
  openHtmlEditor(format: RichContentFormat): void {
    this.htmlSaveError.set('');
    this.htmlFileError.set('');
    this.richContentBaseline.set({ ...this.richContentSources() });
    this.richContentFormat.set(format);
    this.richContentEditorTab.set('edit');
    this.htmlEditorOpen.set(true);
    const contentId = this.contentId();
    const service = this.courseHtmlPageService;
    if (!contentId || !service) return;
    this.htmlLoading.set(true);
    service
      .source(contentId)
      .pipe(finalize(() => this.htmlLoading.set(false)))
      .subscribe({
        next: source => this.loadRichContentSource(source, format),
        error: () => this.htmlSaveError.set(this.i18n.t('courses.htmlPage.loadPageErrorBody')),
      });
  }

  /** Sets the syntax and publication format chosen explicitly by the teacher. */
  setRichContentFormat(format: string): void {
    if (this.htmlSaving()) return;
    if (format !== 'html' && format !== 'markdown') return;
    this.richContentFormat.set(format);
  }

  /** Writes only the draft of the selected format, preserving the other syntax untouched. */
  setRichContentSource(source: string, format = this.richContentFormat()): void {
    this.richContentSources.update(sources => ({ ...sources, [format]: source }));
  }

  /** Keeps the editor open until the teacher confirms discarding written code. */
  requestCloseHtmlEditor(): void {
    if (this.htmlSaving()) return;
    if (this.requestRichContentExit('editor')) return;
    this.closeHtmlEditor();
  }

  /** Handles the drawer close button, backdrop, Escape and the regular cancel action. */
  requestCancel(): void {
    if (this.htmlSaving()) return;
    if (this.htmlEditorOpen() && this.requestRichContentExit('dialog')) return;
    this.cancelled.emit();
  }

  confirmDiscardRichContent(): void {
    const exit = this.pendingRichContentExit;
    this.pendingRichContentExit = null;
    this.richContentLeaveConfirmationOpen.set(false);
    this.richContentSources.set({ ...this.richContentBaseline() });
    if (exit === 'dialog') {
      this.cancelled.emit();
      return;
    }
    if (exit === 'editor') this.closeHtmlEditor();
  }

  keepEditingRichContent(): void {
    this.pendingRichContentExit = null;
    this.richContentLeaveConfirmationOpen.set(false);
  }

  private requestRichContentExit(exit: RichContentExit): boolean {
    if (!this.hasUnsavedRichContent()) return false;
    this.pendingRichContentExit = exit;
    this.richContentLeaveConfirmationOpen.set(true);
    return true;
  }

  private loadRichContentSource(source: string, format: RichContentFormat): void {
    this.setRichContentSource(source, format);
    this.richContentBaseline.update(baseline => ({ ...baseline, [format]: source }));
  }

  private closeHtmlEditor(): void {
    this.htmlEditorOpen.set(false);
    this.clearMaterialSourceSelection();
  }

  /** Loads a local HTML file into the inline editor without leaving the node drawer. */
  async selectHtmlFile(files: File[]): Promise<void> {
    const file = files[0];
    this.htmlFileError.set('');
    if (!file) return;
    const markdown = /\.(md|markdown)$/i.test(file.name) || file.type === 'text/markdown';
    const html = /\.html?$/i.test(file.name) || file.type === 'text/html';
    if (!markdown && !html) {
      this.htmlFileError.set(this.i18n.t('courses.htmlPage.fileType'));
      return;
    }
    if (file.size > HTML_PAGE_MAX_BYTES * 2) {
      this.htmlFileError.set(
        this.i18n.t('courses.htmlPage.tooLarge', {
          max: Math.round(HTML_PAGE_MAX_BYTES / 1024),
        }),
      );
      return;
    }
    const source = await file.text();
    const format: RichContentFormat = markdown ? 'markdown' : 'html';
    this.richContentFormat.set(format);
    this.setRichContentSource(markdown ? source : htmlPageFragment(source), format);
    this.adoptTitleFromFile(file);
  }

  saveHtmlEditor(): void {
    const cohortId = this.courseCohortId();
    const sectionId = normalizeCourseSectionId(this.courseSectionId());
    const htmlService = this.courseHtmlPageService;
    const contentService = this.courseContentService;
    if (
      !cohortId ||
      !this.htmlCanSave() ||
      (this.richContentFormat() === 'html' && !htmlService) ||
      (this.richContentFormat() === 'markdown' && !contentService)
    )
      return;
    this.htmlSaving.set(true);
    this.htmlSaveError.set('');
    const title = this.title().trim();
    const source = this.richContentSource();
    const previousContentId = this.contentId();
    const publication =
      this.richContentFormat() === 'markdown'
        ? previousContentId
          ? contentService!.replaceFile(cohortId, sectionId, previousContentId, {
              type: 'FILE',
              title,
              file: new File([source], `${title}.md`, { type: 'text/markdown' }),
            })
          : contentService!.publish(
              cohortId,
              {
                type: 'FILE',
                title,
                file: new File([source], `${title}.md`, { type: 'text/markdown' }),
              },
              sectionId,
            )
        : previousContentId
          ? htmlService!
              .replace(cohortId, sectionId, previousContentId, title, source)
              .pipe(map(replacement => replacement.content))
          : htmlService!.publish(cohortId, sectionId, title, source);
    publication.pipe(finalize(() => this.htmlSaving.set(false))).subscribe({
      next: content => {
        this.contentId.set(content.id);
        this.recordPublishedResource(content.id, content.title);
        this.richContentBaseline.set({ ...this.richContentSources() });
        this.closeHtmlEditor();
      },
      error: () => this.htmlSaveError.set(this.i18n.t('courses.htmlPage.errors.generic')),
    });
  }

  openUploadModal(): void {
    this.uploadError.set('');
    this.selectedUploadFiles.set([]);
    this.uploadModalOpen.set(true);
  }

  closeUploadModal(): void {
    if (this.uploadingResource()) return;
    this.uploadModalOpen.set(false);
    this.isUploadDragging.set(false);
    this.selectedUploadFiles.set([]);
    this.uploadError.set('');
    this.clearMaterialSourceSelection();
  }

  onUploadModalOpenChange(open: boolean): void {
    if (open) this.uploadModalOpen.set(true);
    else this.closeUploadModal();
  }

  onUploadDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (!this.uploadingResource()) {
      this.isUploadDragging.set(true);
    }
  }

  onUploadDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    const currentTarget = event.currentTarget as HTMLElement | null;
    const relatedTarget = event.relatedTarget as Node | null;
    if (currentTarget && relatedTarget && currentTarget.contains(relatedTarget)) {
      return;
    }
    this.isUploadDragging.set(false);
  }

  onUploadDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isUploadDragging.set(false);
    if (this.uploadingResource()) return;

    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      this.selectUploadFiles(Array.from(files));
    }
  }

  closeExternalModal(): void {
    if (this.uploadingResource()) return;
    this.externalModalOpen.set(false);
    this.clearMaterialSourceSelection();
  }

  onExternalModalOpenChange(open: boolean): void {
    if (open) this.externalModalOpen.set(true);
    else this.closeExternalModal();
  }

  submitExternalResource(): void {
    const cohortId = this.courseCohortId();
    const sectionId = normalizeCourseSectionId(this.courseSectionId());
    const title = this.title().trim();
    const url = this.externalUrl().trim();
    const service = this.courseContentService;
    if (!cohortId || !service || this.uploadingResource()) return;
    if (!this.isValidExternalUrl(url)) {
      this.externalError.set(this.i18n.t('entityEditor.externalResourceError'));
      return;
    }

    this.uploadingResource.set(true);
    this.externalError.set('');
    service
      .publish(cohortId, { type: this.externalResourceType(), title, url }, sectionId)
      .pipe(finalize(() => this.uploadingResource.set(false)))
      .subscribe({
        next: content => {
          this.contentId.set(content.id);
          // The published Courses resource is the node's single source of truth. Keeping the raw
          // URL here as well would make the roadmap save two representations of the same resource.
          this.url.set('');
          this.recordPublishedResource(content.id, content.title);
          this.externalModalOpen.set(false);
          this.clearMaterialSourceSelection();
        },
        error: () => this.externalError.set(this.i18n.t('entityEditor.uploadError')),
      });
  }

  private isValidExternalUrl(value: string): boolean {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  selectUploadFiles(files: File[]): void {
    const selected = files.slice(0, 1);
    const [file] = selected;
    if (file) {
      const fileErrorKey = validateContentFile(file);
      if (fileErrorKey) {
        this.uploadError.set(
          this.i18n.t(fileErrorKey, { maxMb: MAX_CONTENT_FILE_BYTES / (1024 * 1024) }),
        );
        this.selectedUploadFiles.set([]);
        return;
      }
    }
    this.selectedUploadFiles.set(selected);
    if (selected[0]) this.adoptTitleFromFile(selected[0]);
    this.uploadError.set('');
  }

  submitUpload(): void {
    const [file] = this.selectedUploadFiles();
    const cohortId = this.courseCohortId();
    const sectionId = normalizeCourseSectionId(this.courseSectionId());
    const service = this.courseContentService;
    if (!file || !cohortId || !service || this.uploadingResource()) return;

    const fileErrorKey = validateContentFile(file);
    if (fileErrorKey) {
      this.uploadError.set(
        this.i18n.t(fileErrorKey, { maxMb: MAX_CONTENT_FILE_BYTES / (1024 * 1024) }),
      );
      return;
    }

    this.uploadingResource.set(true);
    this.uploadError.set('');
    service
      .publish(cohortId, { type: 'FILE', title: this.title().trim() || file.name, file }, sectionId)
      .pipe(finalize(() => this.uploadingResource.set(false)))
      .subscribe({
        next: content => {
          this.contentId.set(content.id);
          this.recordPublishedResource(content.id, content.title);
          // The success callback runs before `finalize` clears the busy flag, so close directly.
          this.uploadModalOpen.set(false);
          this.selectedUploadFiles.set([]);
          this.clearMaterialSourceSelection();
        },
        error: () => this.uploadError.set(this.i18n.t('entityEditor.uploadError')),
      });
  }

  /** A typed node title wins; otherwise the chosen file gives the reading a useful default name. */
  private adoptTitleFromFile(file: File): void {
    if (!this.title().trim()) this.title.set(file.name.slice(0, NAME_MAX_LENGTH));
  }

  /** A source card is a launcher, not a persistent selection: clear it when its flow ends. */
  private clearMaterialSourceSelection(): void {
    this.materialSource.set(undefined);
  }

  /** Keeps newly published resources visible and manageable until the drawer is saved or closed. */
  private recordPublishedResource(id: string, title: string): void {
    this.publishedResources.update(resources => [
      ...resources.filter(resource => resource.id !== id),
      { id, title },
    ]);
    this.resourcePublishedNotice.set(true);
    if (this.resourcePublishedNoticeTimer) clearTimeout(this.resourcePublishedNoticeTimer);
    this.resourcePublishedNoticeTimer = setTimeout(() => {
      this.resourcePublishedNotice.set(false);
      this.resourcePublishedNoticeTimer = null;
    }, 3000);
    this.resourceUploaded.emit(title);
  }

  askRemovePublishedResource(resource: PublishedResource): void {
    this.resourceRemovalError.set('');
    this.resourceToRemove.set(resource);
    this.resourceRemovalOpen.set(true);
  }

  cancelRemovePublishedResource(): void {
    if (this.removingResourceId()) return;
    this.resourceRemovalOpen.set(false);
    this.resourceToRemove.set(null);
  }

  confirmRemovePublishedResource(): void {
    const resource = this.resourceToRemove();
    const service = this.courseContentService;
    if (!resource || !service || this.removingResourceId()) return;
    this.removingResourceId.set(resource.id);
    this.resourceRemovalError.set('');
    service
      .deleteContent(resource.id)
      .pipe(finalize(() => this.removingResourceId.set(null)))
      .subscribe({
        next: () => {
          const remaining = this.visibleResources().filter(item => item.id !== resource.id);
          this.publishedResources.update(resources =>
            resources.filter(item => item.id !== resource.id),
          );
          if (this.contentId() === resource.id) {
            this.contentId.set(remaining[0]?.id ?? NO_MATERIAL);
            if (remaining.length === 0) this.url.set('');
          }
          this.resourceRemovalOpen.set(false);
          this.resourceToRemove.set(null);
          this.resourceUploaded.emit('');
        },
        error: () =>
          this.resourceRemovalError.set(this.i18n.t('entityEditor.resourceRemovalError')),
      });
  }

  /** Leaves to upload the resource, handing over what was typed so it comes back. */
  goAddResource(): void {
    this.addResource.emit(this.snapshot());
  }

  /**
   * A file of the unit was picked. A reading still without a name takes the file's, so the
   * teacher does not type it twice; a name already typed is kept.
   */
  pickMaterial(contentId: string): void {
    this.contentId.set(contentId);
    if (this.title().trim()) return;
    const material = this.materials().materials.find(m => m.contentId === contentId);
    if (material) this.title.set(material.title.slice(0, NAME_MAX_LENGTH));
  }

  /** Theoretical/practical challenges need a challengeId; the backend validates it (Motor). */
  isChallengeType(): boolean {
    return isChallengeType(this.nodeType());
  }

  /** Picks a challenge of the list; its modality becomes the node type. */
  selectChallenge(challenge: { challengeId: string; type: ChallengePoolType }): void {
    if (this.challengeId() !== challenge.challengeId) {
      this.challengeCreatedNotice.set(false);
    }
    this.nodeType.set(
      challenge.type === 'PRACTICAL' ? 'practical-challenge' : 'theoretical-challenge',
    );
    this.challengeId.set(challenge.challengeId);
    // A pick from the list closes it: the choice shows as the summary row.
    this.choosingAnotherChallenge.set(false);
    // The chosen challenge proposes its difficulty; the teacher can change it in the dialog.
    const match = this.challengeCatalog().challenges.find(
      entry => entry.challengeId === challenge.challengeId,
    );
    if (match) {
      this.difficulty.set(match.difficulty);
      const slicedTitle = match.title ? match.title.trim().slice(0, NAME_MAX_LENGTH) : '';
      if (slicedTitle) this.title.set(slicedTitle);
      this.lastHandledChallengeId = challenge.challengeId;
      this.userEditedTitle = false;
    }
    // Its own attempts are what an empty field inherits: the host reads them from the Motor.
    this.challengeSelected.emit(challenge.challengeId);
  }

  onTitleInput(value: string): void {
    this.userEditedTitle = true;
    this.title.set(value);
  }

  /**
   * Whether the form can be saved: it needs a title and, for a challenge node, a challenge of the
   * Motor. Without one the backend rejects the node (400), so saving is not offered; the pool
   * callout already says why (no challenges of that type, or the catalog did not load). A reading
   * node needs its material too: there are no nodes without content.
   */
  readonly canSave = computed(() => {
    if (this.challengeAuthoring() || this.uploadingResource()) return false;
    if (!this.title().trim() || this.titleError()) return false;
    if (this.windowError() || this.retriesError() || this.timeLimitError()) return false;
    if (this.kind() !== 'node') return true;
    if (this.isChallengeType()) return !!this.challengeId();
    return this.nodeType() !== 'theory' || this.hasMaterial();
  });

  /**
   * Whether the reading node has its content: a link of the course (its URL) or a file of the
   * unit. A file has to be picked once the files are listed. While they cannot be (Courses down,
   * or the unit has no section there) a new node cannot get one, and an existing node keeps what
   * it had, since nothing was chosen.
   */
  readonly hasMaterial = computed(() => {
    if (this.url().trim()) return true;
    if (this.contentId() !== NO_MATERIAL) return true;
    // The unit files are listed and none is linked: the reading has no content yet.
    if (this.materials().status === 'ready') return false;
    return !this.isNew();
  });

  /**
   * Says the material is missing once the unit's files are listed, the teacher left the field and
   * the node still has none. A dialog just opened is not red: saving is just not offered yet.
   */
  readonly materialError = computed(() => {
    this.i18n.lang();
    if (!this.materialTouched()) return '';
    if (this.materials().materials.length === 0 || this.hasMaterial()) return '';
    return this.i18n.t('entityEditor.materialRequired');
  });

  /**
   * Native `maxlength` of the kit input for unit and node names, so the field never takes more
   * than the backend accepts; other kinds keep no limit.
   */
  readonly nameMaxLength = computed(() =>
    this.kind() === 'section' || this.kind() === 'node' ? NAME_MAX_LENGTH : undefined,
  );

  /**
   * The backend accepts unit names of 3 to 80 characters and node names of 2 to 80
   * (`GraphValidation`); the field says so before saving instead of letting the request fail with
   * a 400. The kit input has no `minlength` (ui-kit#161), so the minimum is checked here and shown
   * through its `error` (the maximum is already enforced by its `maxlength`). Empty is not
   * flagged: saving is just not offered yet.
   */
  readonly titleError = computed(() => {
    const kind = this.kind();
    const length = this.title().trim().length;
    if ((kind !== 'section' && kind !== 'node') || length === 0) return '';
    const min = kind === 'node' ? NODE_NAME_MIN_LENGTH : NAME_MIN_LENGTH;
    return length < min || length > NAME_MAX_LENGTH
      ? this.i18n.t('entityEditor.titleLength', { min, max: NAME_MAX_LENGTH })
      : '';
  });

  /** Availability window as ISO-8601 instants, ready to save; absent when the field is empty. */
  readonly availableFromIso = computed(() => localDateTimeToIso(this.availableFromField()));
  readonly availableUntilIso = computed(() => localDateTimeToIso(this.availableUntilField()));

  /** The node cannot open after it closes: said next to the field, never saved (T-01.1). */
  readonly windowError = computed(() => {
    if (!windowClosesBeforeItOpens(this.availableFromIso(), this.availableUntilIso())) return '';
    this.i18n.lang();
    return this.i18n.t('entityEditor.windowOrder');
  });

  /** Attempts override typed by the teacher: a whole number of 0 or more, or nothing. */
  readonly retriesError = computed(() => this.countError(this.allowedRetriesField()));

  /** Time limit typed by the teacher: a whole number of 0 or more, or nothing. */
  readonly timeLimitError = computed(() => this.countError(this.timeLimitField()));

  /**
   * Why the form still cannot be saved, for the footer: a field of any tab says it right next to
   * itself, but the teacher may be looking at another tab when saving.
   */
  readonly blockingError = computed(() => {
    this.i18n.lang();
    if (!this.title().trim()) return this.i18n.t('entityEditor.titleRequired');
    if (this.titleError()) return this.titleError();
    if (this.kind() !== 'node') return '';
    if (this.materialError()) return this.materialError();
    if (this.windowError()) return this.windowError();
    if (this.retriesError()) return this.retriesError();
    if (this.timeLimitError()) return this.timeLimitError();
    if (this.isChallengeType() && !this.challengeId()) {
      return this.i18n.t('challengePool.required');
    }
    return '';
  });

  /**
   * Switches the node type. A challenge belongs to one modality, so changing it drops the chosen
   * challenge; going back to the saved type restores the saved one.
   */
  changeNodeType(type: NodeType): void {
    this.nodeType.set(type);
    const restoredId = type === this.initialNodeType() ? this.initialChallengeId() : '';
    this.challengeId.set(restoredId);
    // Another challenge (or none) now decides the retries the node can inherit.
    this.challengeSelected.emit(restoredId);
  }

  /** Only theoretical/practical challenges accept a non-STANDARD lives policy (backend rule). */
  isPolicyType(): boolean {
    return this.isChallengeType();
  }

  /** Biomes a section can choose, in the editor's order (T-41.2). */
  readonly biomeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return BIOME_VALUES.map(biome => ({
      value: biome,
      label: this.i18n.t(`entityEditor.biomes.${biome}`),
    }));
  });

  /** Attachment types of a document/module/attachment. */
  readonly typeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return this.types.map(type => ({
      value: type,
      label: `${this.iconOf(type)} ${this.i18n.t(this.typeLabel[type])}`,
    }));
  });

  /** Node types the dialog can set. */
  readonly nodeTypeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return this.nodeTypes.map(type => ({
      value: type,
      label: this.i18n.t(this.nodeTypeLabel[type]),
    }));
  });

  /** Lives of a challenge node: consuming one per attempt, or recovering one. Never the LLM. */
  readonly livesOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'STANDARD', label: this.i18n.t('entityEditor.lives.consume') },
      { value: 'RECOVERY', label: this.i18n.t('entityEditor.lives.recovery') },
    ];
  });

  /** HTML and Markdown are deliberately explicit: pasted source has no reliable file extension. */
  readonly richContentFormatOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'html', label: this.i18n.t('courses.sectionEditor.formatOptions.HTML') },
      { value: 'markdown', label: this.i18n.t('courses.sectionEditor.formatOptions.MARKDOWN') },
    ];
  });

  /** Whether the course allows the AI on this node: the switch is off and locked when it does not. */
  readonly aiAllowed = computed(() => this.aiEnabled());

  /** Why the AI switch is where it is: the course forbids it, or what it does for the node. */
  readonly usesAiHint = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      this.aiAllowed() ? 'entityEditor.usesAiHint' : 'entityEditor.usesAiDisabledHint',
    );
  });

  /** Retries the challenge itself allows: the host's read when it made one, else the preview's. */
  private motorRetries(): number | null {
    return this.retriesFromMotor() ?? this.previewedChallenge()?.retries ?? null;
  }

  /** Level the challenge carries: the pool answers it, the preview covers what the pool omits. */
  readonly challengeDifficulty = computed<Difficulty | null>(() => {
    const id = this.challengeId();
    if (!id) return null;
    const fromPool = this.challengeCatalog().challenges.find(entry => entry.challengeId === id);
    const difficulty = fromPool?.difficulty ?? this.previewedChallenge()?.difficulty;
    return difficulty ?? null;
  });

  /**
   * Retries of the challenge the node has chosen right now, with the precedence the teacher needs:
   * leaving the node's attempts empty uses the challenge's own, and a filled field that differs
   * says it is overriding the challenge (T-37). Hidden without a challenge.
   */
  readonly retriesHint = computed(() => {
    this.i18n.lang();
    if (!this.isChallengeType() || !this.challengeId()) return '';
    const challenge = this.motorRetries();
    if (challenge === null) return '';
    const typed = this.allowedRetriesField().trim();
    return typed && Number(typed) !== challenge
      ? this.i18n.t('entityEditor.challengeValueOverride', { value: String(challenge) })
      : this.i18n.t('entityEditor.retries', { n: challenge });
  });

  /** Time limit of the challenge (T-37): what an empty field uses, or the override in force. */
  readonly timeLimitHint = computed(() => {
    this.i18n.lang();
    if (!this.isChallengeType() || !this.challengeId()) return '';
    const challenge = this.previewedChallenge()?.settings?.timeLimitMinutes;
    if (challenge === null || challenge === undefined) return '';
    const typed = this.timeLimitField().trim();
    return typed && Number(typed) !== challenge
      ? this.i18n.t('entityEditor.challengeValueOverride', {
          value: this.i18n.t('entityEditor.minutesValue', { n: challenge }),
        })
      : this.i18n.t('entityEditor.timeLimitInherited', { n: challenge });
  });

  /** XP the difficulty awards, plus the challenge's level when the node departs from it (T-37). */
  readonly difficultyHint = computed(() => {
    this.i18n.lang();
    const xp = this.i18n.t('entityEditor.difficultyXp', { xp: this.difficultyXp() });
    const challenge = this.challengeDifficulty();
    if (!challenge || challenge === this.difficulty()) return xp;
    const level = this.i18n.t('entityEditor.difficulties.' + challenge);
    return `${xp} · ${this.i18n.t('entityEditor.challengeValueOverride', { value: level })}`;
  });

  setLivesPolicy(policy: string): void {
    // LLM is not a choice here: lives are consumed or recovered, never decided by the AI.
    if (policy !== 'STANDARD' && policy !== 'RECOVERY') return;
    this.livesPolicy.set(policy);
  }

  /** Difficulty the teacher can change: it decides the XP the node awards. */
  readonly difficultyOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (['BASIC', 'MEDIUM', 'ADVANCED'] as const).map(value => ({
      value,
      label: this.i18n.t(`entityEditor.difficulties.${value}`),
    }));
  });

  get difficultyValue(): string {
    return this.difficulty();
  }
  set difficultyValue(value: string) {
    if (value === 'BASIC' || value === 'MEDIUM' || value === 'ADVANCED') this.difficulty.set(value);
  }

  // `GenericSelect` binds a string; these bridges keep the unions in the signals and validate.
  get biomeValue(): string {
    return this.biome();
  }
  set biomeValue(value: string) {
    this.biome.set(normalizeBiome(value));
  }

  get typeValue(): string {
    return this.type();
  }
  set typeValue(value: string) {
    this.type.set(
      this.types.includes(value as AttachmentType) ? (value as AttachmentType) : 'document',
    );
  }

  get nodeTypeValue(): string {
    return this.nodeType();
  }
  set nodeTypeValue(value: string) {
    const type = this.nodeTypes.includes(value as NodeType) ? (value as NodeType) : 'theory';
    if (type !== this.nodeType()) this.changeNodeType(type);
  }

  /** Value of the native color input (no `Generic*` colour picker exists yet). */
  inputValue(e: Event): string {
    return (e.target as HTMLInputElement | null)?.value ?? '';
  }

  iconOf(t: AttachmentType): string {
    switch (t) {
      case 'document':
        return '📄';
      case 'video':
        return '🎬';
      case 'link':
        return '🔗';
      case 'image':
        return '🖼️';
      case 'exercise':
        return '✏️';
      default:
        return '📦';
    }
  }

  /**
   * Whether the rule section applies: a node with something it can require. A node that does not
   * exist yet has no id to take candidates from, so the host offers it the full picker options.
   */
  readonly showRules = computed(() => {
    if (this.kind() !== 'node') return false;
    return this.isNew() ? this.ruleOptions().elements.length > 0 : this.ruleCandidates().length > 0;
  });

  /**
   * Whether the rule travels in the result. A saved node always sends it; a new one only once the
   * teacher touched the rules tab (or came back from the Motor with rules already chosen), so an
   * untouched tab leaves the default (unlock after the previous node of the unit) as it was.
   */
  private readonly sendsRule = computed(
    () =>
      this.showsRulePicker() &&
      (!this.isNew() || this.ruleDraft() !== null || this.initialRuleIds().length > 0),
  );

  /** The full picker options, or a flat list built from the host's candidates. */
  readonly rulePickerOptions = computed<PrerequisiteOptions>(() => {
    const provided = this.ruleOptions();
    if (provided.elements.length > 0) return provided;
    const elements: PrerequisiteOption[] = this.ruleCandidates().map(candidate => ({
      id: candidate.id,
      kind: 'node',
      name: candidate.name,
      path: candidate.detail ?? '',
      blocked: candidate.blocked,
    }));
    const sections: PrerequisiteSection[] = elements.map(element => ({
      element,
      nodes: [],
      sections: [],
    }));
    return { sections, elements };
  });

  /** The picker can edit the rule unless a saved tree arrived without its options. */
  readonly showsRulePicker = computed(
    () => this.showRules() && (!this.rulesCombined() || this.initialRule() !== undefined),
  );

  private readonly ruleNames = computed(
    () => new Map(this.rulePickerOptions().elements.map(element => [element.id, element.name])),
  );

  private readonly rulePositions = computed(
    () => new Map(this.rulePickerOptions().elements.map((element, index) => [element.id, index])),
  );

  private readonly ruleKinds = computed(
    () =>
      new Map(
        this.rulePickerOptions().elements.map(element => [
          element.id,
          element.kind === 'section' ? ('unit' as const) : ('node' as const),
        ]),
      ),
  );

  private readonly ruleKnownIds = computed(() => optionIdsOf(this.rulePickerOptions()));

  private readonly savedRuleDraft = computed<RequirementDraft>(() => {
    const tree = this.initialRule();
    if (tree) return draftFromRule(tree, this.ruleKnownIds()).draft;
    return {
      op: this.initialRuleMode(),
      minXpText: '',
      operands: [...new Set(this.initialRuleIds())].map(id => requirementLeaf(id)),
    };
  });

  private readonly currentRuleDraft = computed(() => this.ruleDraft() ?? this.savedRuleDraft());

  readonly ruleLeafIds = computed(() => draftLeafIds(this.currentRuleDraft()));

  readonly ruleRows = computed<RequirementsRuleOperand[]>(() => {
    this.i18n.lang();
    return requirementOperandRows(
      this.currentRuleDraft(),
      id => this.ruleNameOf(id),
      n => this.i18n.t('requirementsPicker.groupLabel', { n }),
      id => this.ruleKindOf(id),
    );
  });

  readonly draftRuleMode = computed(() => this.currentRuleDraft().op);

  readonly ruleSummary = computed(() => {
    this.i18n.lang();
    return requirementSummary(this.currentRuleDraft(), id => this.ruleNameOf(id), {
      and: this.i18n.t('rulesWizard.group.and'),
      or: this.i18n.t('rulesWizard.group.or'),
      xp: minXp => this.i18n.t('requirementsPicker.xpValue', { xp: minXp }),
    });
  });

  private ruleNameOf(id: string): string {
    return this.ruleNames().get(id) ?? id;
  }

  private ruleKindOf(id: string): 'node' | 'unit' {
    return this.ruleKinds().get(id) ?? 'node';
  }

  startRuleSelection(): void {
    this.startRulePicking();
    this.selecting.set(true);
    this.ruleAnnouncement.set(this.i18n.t('entityEditor.rulesPicker.selectionMode'));
  }

  toggleRuleSelection(): void {
    if (this.selecting()) this.finishRuleSelection();
    else this.startRuleSelection();
  }

  finishRuleSelection(): void {
    if (!this.selecting()) return;
    this.selecting.set(false);
    this.ruleMarked.set([]);
    this.ruleAnnouncement.set(this.i18n.t('entityEditor.rulesPicker.selectionKept'));
  }

  toggleRuleLeaf(id: string): void {
    this.startRulePicking();
    const draft = this.currentRuleDraft();
    const wasRequired = draftLeafIds(draft).includes(id);
    this.writeRuleDraft(wasRequired ? removeDraftLeaf(draft, id) : addDraftLeaf(draft, id));
    this.ruleAnnouncement.set(
      this.i18n.t(
        wasRequired ? 'entityEditor.rulesPicker.removed' : 'entityEditor.rulesPicker.added',
        { name: this.ruleNameOf(id) },
      ),
    );
  }

  markRuleOperand(rowId: string): void {
    const marked = this.ruleMarked();
    this.ruleMarked.set(
      marked.includes(rowId) ? marked.filter(id => id !== rowId) : [...marked, rowId],
    );
  }

  groupRuleOperands(op: PrerequisiteMode): void {
    this.startRulePicking();
    const refs = this.markedRuleRefs();
    if (refs.length === 0) return;
    const draft = this.currentRuleDraft();
    const groupId = lastGroupId(draft) + 1;
    this.writeRuleDraft(groupMarkedOperands(draft, refs, op, groupId));
    this.ruleMarked.set([]);
    this.ruleAnnouncement.set(
      this.i18n.t('requirementsPicker.announce.grouped', { n: groupId, count: refs.length }),
    );
  }

  removeRuleOperand(rowId: string): void {
    this.startRulePicking();
    const draft = this.currentRuleDraft();
    const group = draft.operands.find(
      (operand): operand is RequirementGroupDraft =>
        operand.kind === 'group' && ruleOperandRowId(operand) === rowId,
    );
    this.writeRuleDraft(
      group ? dissolveDraftGroup(draft, group.id) : removeDraftLeaf(draft, rowId),
    );
    this.ruleMarked.set(this.ruleMarked().filter(id => id !== rowId));
    this.ruleAnnouncement.set(
      this.i18n.t('entityEditor.rulesPicker.removed', {
        name: group
          ? this.i18n.t('requirementsPicker.groupLabel', { n: group.id })
          : this.ruleNameOf(rowId),
      }),
    );
  }

  setRuleMode(op: PrerequisiteMode): void {
    this.startRulePicking();
    this.writeRuleDraft(setDraftOp(this.currentRuleDraft(), 0, op));
  }

  cancelRuleSelection(): void {
    const wasSelecting = this.selecting();
    this.ruleDraft.set(null);
    this.selecting.set(false);
    this.ruleMarked.set([]);
    if (wasSelecting) {
      this.ruleAnnouncement.set(this.i18n.t('entityEditor.rulesPicker.selectionCleared'));
    }
  }

  private startRulePicking(): void {
    if (this.ruleDraft() === null) this.ruleDraft.set(this.savedRuleDraft());
    if (!this.selecting()) {
      this.selecting.set(true);
      this.ruleMarked.set([]);
    }
  }

  private writeRuleDraft(draft: RequirementDraft): void {
    this.ruleDraft.set(draft);
    this.ruleIds.set(draftLeafIds(draft));
    this.ruleMode.set(draft.op);
    const rows = new Set(draft.operands.map(ruleOperandRowId));
    this.ruleMarked.set(this.ruleMarked().filter(id => rows.has(id)));
  }

  private markedRuleRefs(): RequirementRef[] {
    const draft = this.currentRuleDraft();
    const marked = this.ruleMarked();
    return draft.operands.flatMap<RequirementRef>(operand => {
      if (!marked.includes(ruleOperandRowId(operand))) return [];
      return operand.kind === 'leaf'
        ? [{ kind: 'leaf', itemId: operand.itemId }]
        : [{ kind: 'group', groupId: operand.id }];
    });
  }

  private ruleTree(): RuleGroup | undefined {
    const positions = this.rulePositions();
    const tree = draftToRule(
      this.currentRuleDraft(),
      id => positions.get(id) ?? Number.MAX_SAFE_INTEGER,
    );
    const typed = this.withSectionTypes(tree);
    const namesSection = ruleNamesSection(this.rulePickerOptions(), ruleLeaves(typed));
    return needsRuleTree(typed) || namesSection ? typed : undefined;
  }

  private withSectionTypes(rule: RuleGroup): RuleGroup {
    const sections = new Set(
      this.rulePickerOptions()
        .elements.filter(element => element.kind === 'section')
        .map(element => element.id),
    );
    const walk = (node: RuleNode): RuleNode =>
      isRuleGroup(node)
        ? { ...node, operands: node.operands.map(walk) }
        : sections.has(node.elementId)
          ? { ...node, elementType: 'SECTION' }
          : node;
    return walk(rule) as RuleGroup;
  }

  private ruleModeOfSave(): PrerequisiteMode {
    return this.ruleRows().length >= 2 ? this.draftRuleMode() : 'AND';
  }

  /** All/any only means something with two or more prerequisites. */
  readonly ruleModeApplies = computed(() => this.ruleIds().length >= 2);

  readonly ruleModeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'AND', label: this.i18n.t('rulesWizard.modeAll') },
      { value: 'OR', label: this.i18n.t('rulesWizard.modeAny') },
    ];
  });

  /** String bridge of the mode selector with the union. */
  get ruleModeValue(): string {
    return this.ruleMode();
  }
  set ruleModeValue(value: string | undefined) {
    if (value === 'AND' || value === 'OR') this.ruleMode.set(value);
  }

  /** Whether a candidate is ticked as a prerequisite of the node. */
  ruleSelected(id: string): boolean {
    return this.ruleIds().includes(id);
  }

  /** Ticks or unticks a prerequisite candidate. */
  toggleRule(id: string, checked: boolean): void {
    const current = this.ruleIds();
    this.ruleIds.set(checked ? [...new Set([...current, id])] : current.filter(x => x !== id));
  }

  /** XP the node gives by the difficulty of its challenge (`XP_BY_DIFFICULTY`). */
  readonly difficultyXp = computed(() => XP_BY_DIFFICULTY[this.difficulty()]);

  /**
   * Hands the current choices to challenge creation without saving the node. A blank node name
   * leaves the challenge title blank even when the same-name option is checked.
   */
  readonly canAuthorChallenge = computed(
    () => this.kind() === 'node' && this.isChallengeType() && this.canCreateChallenge(),
  );

  requestNewChallenge(): void {
    if (!this.canAuthorChallenge() || this.challengeAuthoring()) return;
    this.createChallenge.emit(this.snapshot());
  }

  /** Leaves to the Motor to edit the chosen challenge; the form is handed over as it is. */
  requestEditChallenge(): void {
    if (!this.canAuthorChallenge() || this.challengeAuthoring() || !this.challengeId()) return;
    this.editChallenge.emit({
      result: this.snapshot(),
      challengeTitle: this.selectedChallengeLabel(),
      challengeType: this.createdChallengeType(),
    });
  }

  /**
   * Saving is offered from the start: a first attempt with something missing shows what, next to
   * each field, instead of leaving the button dead and the reason in the footer from the opening.
   */
  readonly submitted = signal(false);

  /** A request is in flight (a new challenge in the Motor, an upload): saving waits for it. */
  readonly saveBlocked = computed(() => this.challengeAuthoring() || this.uploadingResource());

  /**
   * What the title field says after a first attempt to save: that it is missing (every form needs
   * one, and an empty field is not an error until then), or why the one typed is not valid.
   */
  readonly titleFieldError = computed(() => {
    this.i18n.lang();
    if (!this.submitted()) return '';
    return this.title().trim() ? this.titleError() : this.i18n.t('entityEditor.titleRequired');
  });

  save(): void {
    if (this.saveBlocked()) return;
    if (!this.canSave()) {
      this.submitted.set(true);
      // A reading without material only says so once its field was left: leaving is trying.
      this.materialTouched.set(true);
      return;
    }
    this.saveResult.emit(this.snapshot());
  }

  /** What a count field says of a saved value: the number as text, or nothing when unset. */
  private textOfCount(value: number | undefined): string {
    return typeof value === 'number' ? String(value) : '';
  }

  /** Error of a count field that holds something other than a whole number of 0 or more. */
  private countError(value: string): string {
    if (!countIsInvalid(value)) return '';
    this.i18n.lang();
    return this.i18n.t('entityEditor.countInvalid');
  }

  /** What the form holds right now, as the host saves it. */
  private snapshot(): EditorResult {
    return {
      title: this.title().trim(),
      description: this.description(),
      color: this.color(),
      biome: this.biome(),
      type: this.type(),
      url: this.url(),
      nodeType: this.nodeType(),
      challengeId: this.challengeId(),
      isMandatory: this.isMandatory(),
      livesPolicy: this.livesPolicy(),
      available: this.available(),
      iconKey: this.iconKey(),
      // Keep a resource published from this drawer even while the materials query refreshes,
      // otherwise the node would be saved without a clickable content association.
      contentId:
        this.contentId() !== NO_MATERIAL
          ? this.contentId()
          : this.materials().status === 'ready'
            ? null
            : undefined,
      ruleIds: this.sendsRule() ? this.ruleLeafIds() : undefined,
      ruleMode: this.sendsRule() ? this.ruleModeOfSave() : undefined,
      rule: this.sendsRule() ? this.ruleTree() : undefined,
      difficulty: this.isChallengeType() ? this.difficulty() : undefined,
      availableFrom: this.availableFromIso(),
      availableUntil: this.availableUntilIso(),
      allowedRetries: this.isChallengeType() ? countOf(this.allowedRetriesField()) : undefined,
      timeLimitMinutes: this.isChallengeType() ? countOf(this.timeLimitField()) : undefined,
      allowedItemEffects: this.isChallengeType() ? [...this.itemEffects()] : undefined,
      // A course with the AI off never gets it on: the switch is locked off in that case.
      usesAi: this.aiAllowed() ? this.usesAi() : false,
    };
  }
}
