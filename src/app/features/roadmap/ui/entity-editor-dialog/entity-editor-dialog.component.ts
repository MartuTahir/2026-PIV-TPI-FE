import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCheckbox,
  GenericDateTimeField,
  GenericDrawer,
  GenericIcon,
  GenericInput,
  type GenericIconName,
  GenericItemIcon,
  type ItemKind,
  GenericSearchField,
  GenericSegmented,
  type GenericSegmentedOption,
  GenericSelect,
  type GenericSelectOption,
  GenericSpinner,
  GenericStatusIcon,
  GenericSwitch,
  type GenericTabItem,
  GenericTabs,
  GenericTextarea,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type {
  CourseCatalogManageOffer,
  ItemType,
} from '../../../marketplace/data-access/catalog-manage.models';
import type { Biome, AttachmentType } from '../../domain/world-gen/world-types';
import {
  challengePoolTypeOf,
  emptyChallengePoolCatalog,
  type ChallengePoolCatalog,
  type ChallengePoolChoices,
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
  type PrerequisiteOptions,
} from '../../domain/prerequisite-options';
import { Icon3dComponent } from '../icon-3d/icon-3d.component';
import { ATTACHMENT_TYPE_LABEL, ICON_KEY_LABEL, NODE_TYPE_LABEL } from '../labels';
import { PrerequisitePickerComponent } from '../prerequisite-picker/prerequisite-picker.component';
import {
  RequirementsRulePanelComponent,
  requirementOperandRows,
  ruleOperandRowId,
  type RequirementsRuleOperand,
} from '../requirements-rule-panel/requirements-rule-panel.component';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import {
  countIsInvalid,
  countOf,
  isChallengeType,
  isoToLocalDateTime,
  localDateTimeToIso,
  todayFieldValue,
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

/** Market item type -> the kit's pixel-art item kind (the market list is not all text). */
function itemKindOfOffer(itemType: ItemType): ItemKind | undefined {
  switch (itemType) {
    case 'SHIELD':
      return 'shield';
    case 'BOOST_XP':
      return 'xp-boost';
    case 'BOOST_COINS':
      return 'coins-boost';
    case 'LIFE':
      return 'heart';
    default:
      return undefined;
  }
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
  // The same rule as a tree, only when a flat list cannot say it (groups). The host saves it with
  // the tree endpoint; absent means the flat fields are all there is.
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
type MaterialSource = 'unit' | 'new' | 'html';

/** One way to give a new reading its content: a small button with a tooltip that explains it. */
interface MaterialSourceOption {
  readonly value: MaterialSource;
  readonly icon: GenericIconName;
  readonly title: string;
  readonly description: string;
}

@Component({
  selector: 'app-entity-editor-dialog',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCheckbox,
    GenericDateTimeField,
    GenericDrawer,
    GenericIcon,
    GenericInput,
    GenericItemIcon,
    GenericSearchField,
    GenericSegmented,
    GenericSelect,
    GenericSpinner,
    GenericStatusIcon,
    GenericSwitch,
    GenericTabs,
    GenericTextarea,
    GenericTooltip,
    Icon3dComponent,
    PrerequisitePickerComponent,
    RequirementsRulePanelComponent,
    TPipe,
  ],
  templateUrl: './entity-editor-dialog.component.html',
  styleUrl: './entity-editor-dialog.component.css',
  host: {
    // The drawer refuses to close while selecting, so Esc is answered here: it leaves the mode and
    // keeps what was chosen instead of dying on a listener that returns early.
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class EntityEditorDialogComponent {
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
  readonly initialIsMandatory = input(true);
  readonly initialLivesPolicy = input<LivesPolicy>('STANDARD');
  readonly initialAvailable = input(true);
  /** The Motor archived the saved challenge (T-32.1): the dialog explains how to fix the node. */
  readonly challengeUnavailable = input(false);
  readonly initialIconKey = input<IconKey | undefined>(undefined);
  /** Courses material the reading node is linked to (HU-04); undefined when none. */
  readonly initialContentId = input<string | undefined>(undefined);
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
  /** Hides the node type: a challenge node takes it from the challenge chosen in the list. */
  readonly hideNodeType = input(false);

  /**
   * Saved difficulty of a challenge node. Only the difficulty is offered: the backend does not
   * store other per-course parameters yet, and the retries belong to the Motor (P-23).
   */
  readonly initialDifficulty = input<Difficulty | undefined>(undefined);

  /**
   * What the rule of the node can require: every mandatory node of the course whatever its unit or
   * its order, plus every unit and subsection as an element of its own (HU-06, PR #1424).
   */
  readonly ruleOptions = input<PrerequisiteOptions>(NO_PREREQUISITE_OPTIONS);
  /** Saved prerequisites of the node, the starting point of the rule section. */
  readonly initialRuleIds = input<readonly string[]>([]);
  /** Saved mode of the rule, the starting point of the rule section. */
  readonly initialRuleMode = input<PrerequisiteMode>('AND');
  /**
   * The node has a rule with groups (HU-59). With `initialRule` the picker edits it; without it
   * the rule is left alone and the teacher is sent to the rules editor.
   */
  readonly rulesCombined = input(false);
  /**
   * Saved rule as a tree, so a rule with groups can be edited here too. Absent means the flat
   * fields (`initialRuleIds` / `initialRuleMode`) are the whole rule.
   */
  readonly initialRule = input<RuleGroup | undefined>(undefined);

  /** A new reading can send the teacher to upload its resource (the host handles it). */
  readonly canAddResource = input(false);
  /** The reading comes back from uploading its resource: link it once it is listed. */
  readonly pendingLink = input<PendingLink | null>(null);

  readonly saveResult = output<EditorResult>();
  /** The teacher leaves to upload the resource: carries what was typed, to come back to it. */
  readonly addResource = output<EditorResult>();
  /** The teacher leaves to write an HTML page for the reading, carrying what was typed. */
  readonly addHtmlPage = output<EditorResult>();
  /** The resource uploaded meanwhile got linked on its own: the host confirms it (a toast). */
  readonly materialLinked = output<string>();
  readonly cancelled = output<void>();
  /** The teacher asks to read the materials again after Courses failed. */
  readonly retryMaterials = output<void>();
  /** The teacher asks to read the Motor challenge pool again after it failed (HU-47). */
  readonly retryChallengePool = output<void>();
  /**
   * The teacher asks to author a new challenge for this node, starting from what the dialog
   * already holds (title, description and node type); the entry URL locks that modality. The node
   * name is not required here: it is only asked for when the node is saved.
   */
  readonly createChallenge = output<EditorResult>();
  /** Another challenge was picked (or the type cleared it): the host reads its Motor retries. */
  readonly challengeSelected = output<string>();

  private readonly i18n = inject(I18nPort);

  readonly title = signal('');
  readonly description = signal('');
  readonly color = signal('#6366f1');
  readonly biome = signal<Biome>('meadow');
  readonly type = signal<AttachmentType>('document');
  readonly url = signal('');
  readonly nodeType = signal<NodeType>('theory');
  readonly challengeId = signal('');
  readonly isMandatory = signal(true);
  readonly livesPolicy = signal<LivesPolicy>('STANDARD');
  /** Whether the node uses the platform AI; forced off while the course has the AI disabled. */
  readonly usesAi = signal(false);
  readonly available = signal(true);
  readonly iconKey = signal<IconKey | undefined>(undefined);
  readonly contentId = signal(NO_MATERIAL);
  /** Whether the material field was left once: only then does a missing material show as an error. */
  readonly materialTouched = signal(false);
  /**
   * Rule of the node being built (what has to be completed before it), `null` while the saved one
   * is still untouched. The picker and the panel read it; only this dialog writes it.
   */
  /**
   * Whether the teacher is in selection mode. Only then the list picks, the rule carries its
   * outline and the drawer refuses to close on a click outside; «Terminar selección» leaves the
   * mode and keeps what was chosen, and dropping the pick ends it too.
   */
  readonly selecting = signal(false);
  /** The rule being edited: `null` while the saved one is untouched. */
  private readonly ruleDraft = signal<RequirementDraft | null>(null);
  /** First-level operands marked to be wrapped in a new group; never removes anything. */
  readonly ruleMarked = signal<readonly string[]>([]);
  /** Last change to the rule, read by the dialog's live line. */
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

  readonly materialSource = signal<MaterialSource>('unit');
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

  /**
   * Offers uploading the resource of a new reading, besides picking a file of the unit. Not while
   * the unit has no Courses section: an upload would have nowhere to go.
   */
  readonly offerResourceChoice = computed(
    () =>
      this.kind() === 'node' &&
      this.isNew() &&
      this.canAddResource() &&
      this.materials().status !== 'unmatched',
  );

  readonly materialSourceOptions = computed<MaterialSourceOption[]>(() => {
    this.i18n.lang();
    return [
      {
        value: 'unit',
        icon: 'folder',
        title: this.i18n.t('entityEditor.materialSourceUnit'),
        description: this.i18n.t('entityEditor.materialSourceUnitHint'),
      },
      {
        value: 'new',
        icon: 'upload',
        title: this.i18n.t('entityEditor.materialSourceNew'),
        description: this.i18n.t('entityEditor.materialSourceNewHint'),
      },
      {
        value: 'html',
        icon: 'edit',
        title: this.i18n.t('entityEditor.materialSourceHtml'),
        description: this.i18n.t('entityEditor.materialSourceHtmlHint'),
      },
    ];
  });

  /**
   * Notice of a reading coming back from uploading its resource: what was linked or, once the
   * files are listed without it, why it is not there.
   */
  readonly linkNotice = computed<'linked' | 'missing' | null>(() => {
    if (!this.pendingLink()) return null;
    if (this.linkedName()) return 'linked';
    return this.materials().status === 'loading' ? null : 'missing';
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
    const challenges = [...THEORETICAL.challenges, ...PRACTICAL.challenges];
    if (challenges.length) return { status: 'ready', challenges };
    const failed = PRACTICAL.status === 'error' || THEORETICAL.status === 'error';
    return { status: failed ? 'error' : 'empty', challenges };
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
    if (this.nodeType() === 'theory' && this.linkNotice() === 'missing') {
      return read('entityEditor.missingResourceTitle', 'entityEditor.missingResourceBody');
    }
    if (!this.isChallengeType()) return '';
    switch (this.challengeCatalog().status) {
      case 'error':
        return read('challengePool.errorTitle', 'challengePool.errorKeep');
      case 'empty':
        return read('challengePool.emptyTitle', 'entityEditor.challengeList.emptyBody');
      default:
        return '';
    }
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

  /** Name of the chosen challenge, or what is known of it when it is not in the catalog. */
  readonly selectedChallengeLabel = computed(() => {
    this.i18n.lang();
    const id = this.challengeId();
    const match = this.challengeCatalog().challenges.find(c => c.challengeId === id);
    if (match?.title) return match.title;
    return (
      this.challengeOptions().find(o => o.value === id)?.label ??
      this.i18n.t('entityEditor.challengeList.untitled')
    );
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
          : this.initialChallengeTitle().trim() || this.i18n.t('challengePool.currentMissing'),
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

  constructor() {
    queueMicrotask(() => {
      this.title.set(this.initialTitle());
      this.description.set(this.initialDescription());
      this.color.set(this.initialColor());
      this.biome.set(this.initialBiome());
      this.type.set(this.initialType());
      this.url.set(this.initialUrl());
      this.nodeType.set(this.initialNodeType());
      this.challengeId.set(this.initialChallengeId());
      this.isMandatory.set(this.initialIsMandatory());
      // The editor never shows nor saves the LLM policy: a node saved with it falls back to
      // consuming a life, which is the explicit choice the teacher sees here.
      this.livesPolicy.set(this.initialLivesPolicy() === 'RECOVERY' ? 'RECOVERY' : 'STANDARD');
      this.usesAi.set(this.aiEnabled() && this.initialUsesAi());
      this.available.set(this.initialAvailable());
      this.iconKey.set(this.initialIconKey());
      this.contentId.set(this.initialContentId() ?? NO_MATERIAL);
      this.materialTouched.set(false);
      this.ruleDraft.set(null);
      this.selecting.set(false);
      this.ruleMarked.set([]);

      this.difficulty.set(this.initialDifficulty() ?? 'MEDIUM');
      // A new node is available from today; an existing one keeps the window it was saved with.
      const savedFrom = isoToLocalDateTime(this.initialAvailableFrom());
      this.availableFromField.set(
        savedFrom || (this.isNew() && this.kind() === 'node' ? todayFieldValue() : ''),
      );
      this.availableUntilField.set(isoToLocalDateTime(this.initialAvailableUntil()));
      this.allowedRetriesField.set(this.textOfCount(this.initialAllowedRetries()));
      this.timeLimitField.set(this.textOfCount(this.initialTimeLimitMinutes()));
      this.itemEffects.set([...(this.initialItemEffects() ?? [])]);
      this.initialized.set(true);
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
      if (!this.initialized()) return;
      untracked(() => {
        if (this.challengeId() !== challengeId) this.challengeId.set(challengeId);
        if (this.nodeType() !== nodeType) this.nodeType.set(nodeType);
        if (this.available() !== available) this.available.set(available);
        if (difficulty !== undefined && this.difficulty() !== difficulty) {
          this.difficulty.set(difficulty);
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
  }

  /** Switches between picking a file of the unit and uploading a new resource. */
  setMaterialSource(value: string | undefined): void {
    // Uploading takes the teacher straight to the section resources; what was typed waits.
    if (value === 'new') {
      this.goAddResource();
      return;
    }
    if (value === 'html') {
      this.addHtmlPage.emit(this.snapshot());
      return;
    }
    this.materialSource.set('unit');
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
    this.nodeType.set(
      challenge.type === 'PRACTICAL' ? 'practical-challenge' : 'theoretical-challenge',
    );
    this.challengeId.set(challenge.challengeId);
    // The chosen challenge proposes its difficulty; the teacher can change it in the dialog.
    const match = this.challengeCatalog().challenges.find(
      entry => entry.challengeId === challenge.challengeId,
    );
    if (match) this.difficulty.set(match.difficulty);
    // Its own attempts are what an empty field inherits: the host reads them from the Motor.
    this.challengeSelected.emit(challenge.challengeId);
  }

  /**
   * Whether the form can be saved: it needs a title and, for a challenge node, a challenge of the
   * Motor. Without one the backend rejects the node (400), so saving is not offered; the pool
   * callout already says why (no challenges of that type, or the catalog did not load). A reading
   * node needs its material too: there are no nodes without content.
   */
  readonly canSave = computed(() => {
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
    if (this.materials().status === 'ready') return this.contentId() !== NO_MATERIAL;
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

  /** Whether the course allows the AI on this node: the switch is off and locked when it does not. */
  readonly aiAllowed = computed(() => this.aiEnabled());

  /** Why the AI switch is where it is: the course forbids it, or what it does for the node. */
  readonly usesAiHint = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      this.aiAllowed() ? 'entityEditor.usesAiHint' : 'entityEditor.usesAiDisabledHint',
    );
  });

  /**
   * Retries the chosen challenge allows, shown as the placeholder of the field: what an empty
   * field inherits. Never a zero invented by the dialog, and never a value typed by it.
   */
  readonly retriesPlaceholder = computed(() => {
    const retries = this.retriesFromMotor();
    if (!this.isChallengeType() || !this.challengeId() || retries === null) return '';
    return String(retries);
  });

  /** Explanation of the challenge limits section: what an empty field inherits, and the time limit. */
  readonly limitsHelp = computed(() => {
    this.i18n.lang();
    const retries = this.i18n.t('entityEditor.allowedRetriesHint');
    const timeLimit = this.i18n.t('entityEditor.timeLimitHint');
    return `${retries} ${timeLimit}`;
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

  /**
   * Motor effect an offer enables. A life item has none: it is a consumable the student uses at
   * any moment, so it is not offered as an item the challenge allows.
   */
  itemEffectOf(offer: CourseCatalogManageOffer): ItemEffect | undefined {
    if (offer.itemType === 'SHIELD') return 'ABSORB_FAILURE';
    if (offer.itemType === 'BOOST_XP') return 'XP_MULTIPLIER';
    if (offer.itemType === 'BOOST_COINS') return 'COIN_MULTIPLIER';
    return undefined;
  }

  /** Market item art of an offer (`GenericItemIcon`), so the list is not all text. */
  itemIconKind(offer: CourseCatalogManageOffer): ItemKind | undefined {
    return itemKindOfOffer(offer.itemType);
  }

  /** Art of an effect, for the fallback list shown when the course has no offers yet. */
  itemEffectIconKind(effect: ItemEffect): ItemKind | undefined {
    switch (effect) {
      case 'ABSORB_FAILURE':
        return 'shield';
      case 'XP_MULTIPLIER':
        return 'xp-boost';
      case 'COIN_MULTIPLIER':
        return 'coins-boost';
      default:
        return undefined;
    }
  }

  hasItemOfferEffect(offer: CourseCatalogManageOffer): boolean {
    const effect = this.itemEffectOf(offer);
    return effect !== undefined && this.itemEffects().includes(effect);
  }

  toggleItemOffer(offer: CourseCatalogManageOffer): void {
    const effect = this.itemEffectOf(offer);
    if (effect) this.toggleItemEffect(effect);
  }

  hasItemEffect(effect: ItemEffect): boolean {
    return this.itemEffects().includes(effect);
  }

  toggleItemEffect(effect: ItemEffect): void {
    this.itemEffects.update(current =>
      current.includes(effect) ? current.filter(item => item !== effect) : [...current, effect],
    );
  }

  /** Catalog shown when the course has no offers yet: the effects the Motor understands. */
  readonly itemEffectOptions = computed<{ effect: ItemEffect; labelKey: string }[]>(() =>
    ITEM_EFFECTS.map(effect => ({ effect, labelKey: `entityEditor.itemEffects.${effect}` })),
  );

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

  /** Whether the rule section applies: an existing node with something it can require. */
  readonly showRules = computed(
    () => this.kind() === 'node' && !this.isNew() && this.ruleOptions().elements.length > 0,
  );

  /**
   * Whether the tab can edit the rule. A rule with groups needs the tree the host passes in
   * `initialRule`; without it the rule is left alone and the tab only points at the rules editor.
   */
  readonly showsRulePicker = computed(
    () => this.showRules() && (!this.rulesCombined() || this.initialRule() !== undefined),
  );

  /** Names of the candidates, so a required element always reads with the name it has today. */
  private readonly ruleNames = computed(
    () => new Map(this.ruleOptions().elements.map(element => [element.id, element.name])),
  );

  /** Where each candidate sits in the course, so the saved rule keeps course order. */
  private readonly rulePositions = computed(
    () => new Map(this.ruleOptions().elements.map((element, index) => [element.id, index])),
  );

  /** Whether each element is a node or a whole section, as the rule panel names its operands. */
  private readonly ruleKinds = computed(
    () =>
      new Map(
        this.ruleOptions().elements.map(element => [
          element.id,
          element.kind === 'section' ? ('unit' as const) : ('node' as const),
        ]),
      ),
  );

  /** Elements the rule may name: every offered one, sections and subsections included. */
  private readonly ruleKnownIds = computed(() => optionIdsOf(this.ruleOptions()));

  /**
   * The rule the picker starts from: the saved tree when the host sends one, the flat fields
   * otherwise. Nothing is written here, so opening the tab never changes the node.
   */
  private readonly savedRuleDraft = computed<RequirementDraft>(() => {
    const tree = this.initialRule();
    if (tree) return draftFromRule(tree, this.ruleKnownIds()).draft;
    return {
      op: this.initialRuleMode(),
      minXpText: '',
      operands: [...new Set(this.initialRuleIds())].map(id => requirementLeaf(id)),
    };
  });

  /** The rule as it is now: what the teacher built, or the saved one while nothing changed. */
  private readonly currentRuleDraft = computed(() => this.ruleDraft() ?? this.savedRuleDraft());

  /** Elements the rule requires, in the order they will be saved: the list shows their place. */
  readonly ruleLeafIds = computed(() => draftLeafIds(this.currentRuleDraft()));

  /** First-level operands of the rule as the panel lists them, numbered as they will be saved. */
  readonly ruleRows = computed<RequirementsRuleOperand[]>(() => {
    this.i18n.lang();
    return requirementOperandRows(
      this.currentRuleDraft(),
      id => this.ruleNameOf(id),
      n => this.i18n.t('requirementsPicker.groupLabel', { n }),
      id => this.ruleKindOf(id),
    );
  });

  /** All / any of the rule: the operator the panel edits and the one the save sends. */
  readonly ruleMode = computed(() => this.currentRuleDraft().op);

  /** The rule in words (`A y (B o C)`), so the panel answers what will be saved. */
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

  /** A section reads as a unit in the panel; anything else, as a node. */
  private ruleKindOf(id: string): 'node' | 'unit' {
    return this.ruleKinds().get(id) ?? 'node';
  }

  /** Starts the selection mode: the list picks from now on and the drawer refuses to close outside. */
  startRuleSelection(): void {
    this.startRulePicking();
    this.selecting.set(true);
    this.ruleAnnouncement.set(this.i18n.t('entityEditor.rulesPicker.selectionMode'));
  }

  /** The button that opens the mode and closes it: both keep what was chosen. */
  toggleRuleSelection(): void {
    if (this.selecting()) this.finishRuleSelection();
    else this.startRuleSelection();
  }

  /** Leaves the selection mode and keeps what was chosen, waiting for «Guardar» like the rest. */
  finishRuleSelection(): void {
    if (!this.selecting()) return;
    this.selecting.set(false);
    this.ruleMarked.set([]);
    this.ruleAnnouncement.set(this.i18n.t('entityEditor.rulesPicker.selectionKept'));
  }

  /**
   * Ctrl / Cmd + click, Enter / Space on the focused row or a click on a node: the element joins
   * the rule or leaves it, as many times as the teacher wants. A section is an element too.
   */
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

  /** Marks a first-level operand to be wrapped with another one; a mark never removes anything. */
  markRuleOperand(rowId: string): void {
    const marked = this.ruleMarked();
    this.ruleMarked.set(
      marked.includes(rowId) ? marked.filter(id => id !== rowId) : [...marked, rowId],
    );
  }

  /** Wraps what is marked in a new group with the given operator: how a group is built here. */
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

  /**
   * Takes an operand out of the rule: an element wherever it sits, or the whole group, whose
   * elements stay in the rule instead of losing what was picked.
   */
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

  /** All / any of the rule; every group keeps its own operator. */
  setRuleMode(op: PrerequisiteMode): void {
    this.startRulePicking();
    this.writeRuleDraft(setDraftOp(this.currentRuleDraft(), 0, op));
  }

  /** Ends the selection mode when it is active: what Esc does while the drawer refuses to close. */
  onEscape(): void {
    this.finishRuleSelection();
  }

  /**
   * Esc, the cancel button or closing the dialog: the pick is dropped and the rule goes back to
   * what the node had, so nothing half-built survives the tab or a reopen.
   */
  cancelRuleSelection(): void {
    const wasSelecting = this.selecting();
    this.ruleDraft.set(null);
    this.selecting.set(false);
    this.ruleMarked.set([]);
    if (wasSelecting) {
      this.ruleAnnouncement.set(this.i18n.t('entityEditor.rulesPicker.selectionCleared'));
    }
  }

  /** The drawer asks to close: the pick is dropped before the host unmounts it. */
  closeDialog(): void {
    this.cancelRuleSelection();
    this.cancelled.emit();
  }

  /**
   * Starts building the rule. Every write enters the selection mode: the list becomes pickable
   * again, since editing the rule is exactly what the mode is for.
   */
  private startRulePicking(): void {
    if (this.ruleDraft() === null) this.ruleDraft.set(this.savedRuleDraft());
    if (!this.selecting()) {
      this.selecting.set(true);
      this.ruleMarked.set([]);
    }
  }

  /** Writes the draft and forgets the marks of the operands it no longer has. */
  private writeRuleDraft(draft: RequirementDraft): void {
    this.ruleDraft.set(draft);
    const rows = new Set(draft.operands.map(ruleOperandRowId));
    this.ruleMarked.set(this.ruleMarked().filter(id => rows.has(id)));
  }

  /** What is marked, as the domain points at it: an element by its id, a group by its number. */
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

  /**
   * The rule the backend takes. The tree is used whenever a flat list cannot say it (groups or a
   * minimum XP) and also when it names a section: the contract's `RuleGroup` carries `{ elementId }`
   * and the backend resolves the type of the element by its id, while the flat fields only speak of
   * nodes.
   */
  private ruleTree(): RuleGroup | undefined {
    const positions = this.rulePositions();
    const tree = draftToRule(
      this.currentRuleDraft(),
      id => positions.get(id) ?? Number.MAX_SAFE_INTEGER,
    );
    const typed = this.withSectionTypes(tree);
    const namesSection = ruleNamesSection(this.ruleOptions(), ruleLeaves(typed));
    return needsRuleTree(typed) || namesSection ? typed : undefined;
  }

  /**
   * Marks the leaves that name a section: the backend inherits the owner's type otherwise, so a
   * section would be stored as a node. Nodes keep the default and stay untyped on the wire.
   */
  private withSectionTypes(rule: RuleGroup): RuleGroup {
    const sections = new Set(
      this.ruleOptions()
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

  /** The all / any the save sends: one operand is always `AND`, there is nothing to combine. */
  private ruleModeOfSave(): PrerequisiteMode {
    return this.ruleRows().length >= 2 ? this.ruleMode() : 'AND';
  }

  /** XP the node gives by the difficulty of its challenge (`XP_BY_DIFFICULTY`). */
  readonly difficultyXp = computed(() => XP_BY_DIFFICULTY[this.difficulty()]);

  /**
   * Hands the current choices to the challenge creation form; nothing is saved here. The node name
   * is deliberately not checked: it is asked for when the node is saved, so a teacher can author
   * the challenge first and name the node afterwards.
   */
  requestNewChallenge(): void {
    if (!this.isChallengeType() || !this.canCreateChallenge()) return;
    this.createChallenge.emit(this.snapshot());
  }

  save(): void {
    if (!this.canSave()) return;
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
      // Without the list nothing was chosen: keep the current material instead of unlinking it.
      contentId: this.materials().status === 'ready' ? this.contentId() || null : undefined,
      ruleIds: this.showsRulePicker() ? this.ruleLeafIds() : undefined,
      ruleMode: this.showsRulePicker() ? this.ruleModeOfSave() : undefined,
      rule: this.showsRulePicker() ? this.ruleTree() : undefined,
      difficulty: this.isChallengeType() ? this.difficulty() : undefined,
      availableFrom: this.availableFromIso(),
      availableUntil: this.availableUntilIso(),
      allowedRetries: this.isChallengeType() ? countOf(this.allowedRetriesField()) : undefined,
      timeLimitMinutes: this.isChallengeType() ? countOf(this.timeLimitField()) : undefined,
      allowedItemEffects: [...this.itemEffects()],
      // A course with the AI off never gets it on: the switch is locked off in that case.
      usesAi: this.aiAllowed() ? this.usesAi() : false,
    };
  }
}
