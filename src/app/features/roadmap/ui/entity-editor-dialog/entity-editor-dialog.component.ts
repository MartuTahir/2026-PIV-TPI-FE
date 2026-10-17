import { Component, computed, inject, input, output, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericDrawer,
  GenericInput,
  GenericSelect,
  type GenericSelectOption,
  GenericSpinner,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type { Biome, AttachmentType } from '../../domain/world-gen/world-types';
import {
  challengePoolTypeOf,
  emptyChallengePoolCatalog,
  type ChallengePoolCatalog,
  type ChallengePoolChoices,
  type ChallengePoolType,
} from '../../data-access/challenge-pool/challenge-pool.models';
import {
  XP_BY_DIFFICULTY,
  type Difficulty,
  type IconKey,
  type LivesPolicy,
  type MaterialChoices,
  type NodeType,
  type PrerequisiteMode,
} from '../../data-access/roadmap/roadmap.models';
import type { RuleCandidate } from '../../domain/unlock-rules';
import { Icon3dComponent } from '../icon-3d/icon-3d.component';
import {
  ATTACHMENT_TYPE_LABEL,
  ICON_KEY_LABEL,
  LIVES_POLICY_LABEL,
  NODE_TYPE_LABEL,
} from '../labels';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

/** Catalog of challenge icons (HU-43, P-15) — same keys IconKey allows. */
const ICON_KEYS: readonly IconKey[] = [
  'generic_star',
  'generic_gem',
  'generic_sword',
  'generic_book',
  'generic_lightning',
  'generic_medal',
  'generic_key',
  'generic_skull',
];

/** Value of the "no material" option of the selector (HU-04). */
const NO_MATERIAL = '';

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

export type EditorKind = 'section' | 'module' | 'attachment' | 'node';

export const ALL_CHALLENGE_ITEMS = ['SHIELD', 'LIFE', 'BOOST_XP', 'BOOST_COINS'] as const;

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
  difficulty?: Difficulty;
  baseXp?: number;
  allowedRetries?: number;
  rewardCoins?: number;
  allowedItems?: readonly string[];
  startDate?: string;
  endDate?: string;
  timeLimitMinutes?: number;
  isExam?: boolean;
}

@Component({
  selector: 'app-entity-editor-dialog',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericDrawer,
    GenericInput,
    GenericSelect,
    GenericSpinner,
    GenericTextarea,
    Icon3dComponent,
    TPipe,
  ],
  templateUrl: './entity-editor-dialog.component.html',
  styleUrl: './entity-editor-dialog.component.css',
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
  readonly initialIsMandatory = input(true);
  readonly initialLivesPolicy = input<LivesPolicy>('STANDARD');
  readonly initialAvailable = input(true);
  readonly initialIconKey = input<IconKey | undefined>(undefined);
  /** Courses material the reading node is linked to (HU-04); undefined when none. */
  readonly initialContentId = input<string | undefined>(undefined);
  /** Files of the unit the reading node can be linked to, as read from Courses (T-04.3). */
  readonly materials = input<MaterialChoices>({ status: 'unmatched', materials: [] });
  /** Motor challenges of both modalities a challenge node can link to (HU-47). */
  readonly challengePool = input<ChallengePoolCatalog>(emptyChallengePoolCatalog());
  /** Retries reported by the Motor (P-23): shown read-only, never edited here. */
  readonly retriesFromMotor = input<number | null>(null);
  /** New nodes are always created available (backend default); the flag is edited afterwards. */
  readonly isNew = input(false);

  // Custom challenge parameters per course
  readonly initialDifficulty = input<Difficulty | undefined>(undefined);
  readonly initialBaseXp = input<number | undefined>(undefined);
  readonly initialAllowedRetries = input<number | undefined>(undefined);
  readonly initialRewardCoins = input<number | undefined>(undefined);
  readonly initialAllowedItems = input<readonly string[] | undefined>(undefined);
  readonly initialStartDate = input<string | undefined>(undefined);
  readonly initialEndDate = input<string | undefined>(undefined);
  readonly initialTimeLimitMinutes = input<number | undefined>(undefined);
  readonly initialIsExam = input<boolean | undefined>(undefined);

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

  readonly saveResult = output<EditorResult>();
  readonly cancelled = output<void>();
  /** The teacher asks to read the materials again after Courses failed. */
  readonly retryMaterials = output<void>();
  /** The teacher asks to read the Motor challenge pool again after it failed (HU-47). */
  readonly retryChallengePool = output<void>();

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
  readonly available = signal(true);
  readonly iconKey = signal<IconKey | undefined>(undefined);
  readonly contentId = signal(NO_MATERIAL);
  /** Rule of the node: what has to be completed before it (edited in this same dialog). */
  readonly ruleIds = signal<string[]>([]);
  readonly ruleMode = signal<PrerequisiteMode>('AND');

  // Custom challenge parameter signals
  readonly difficulty = signal<Difficulty>('MEDIUM');
  readonly baseXp = signal<number>(250);
  readonly allowedRetries = signal<number>(1);
  readonly rewardCoins = signal<number>(50);
  readonly allowedItems = signal<string[]>([...ALL_CHALLENGE_ITEMS]);
  readonly startDate = signal<string>('');
  readonly endDate = signal<string>('');
  readonly timeLimitMinutes = signal<number>(0);
  readonly isExam = signal<boolean>(false);

  // Searchable combobox for challenge selection
  readonly challengeSearch = signal('');
  readonly isChallengeDropdownOpen = signal(false);

  /**
   * Options of the material selector: none, the files of the unit and, when the linked material
   * is no longer listed by Courses, an entry for it so opening the dialog does not unlink it.
   */
  readonly materialOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const options: GenericSelectOption[] = [
      { value: NO_MATERIAL, label: this.i18n.t('entityEditor.noMaterial') },
      ...this.materials().materials.map(m => ({ value: m.contentId, label: m.title })),
    ];
    const current = this.contentId();
    if (current !== NO_MATERIAL && !options.some(option => option.value === current)) {
      options.push({ value: current, label: this.i18n.t('entityEditor.materialMissing') });
    }
    return options;
  });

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

  /** Filtered challenges for the searchable combobox */
  readonly filteredChallenges = computed(() => {
    const query = this.challengeSearch().trim().toLowerCase();
    const list = this.challengePoolChoices().challenges;
    if (!query) return list;
    return list.filter(
      c =>
        c.title?.toLowerCase().includes(query) ||
        c.challengeId.toLowerCase().includes(query) ||
        c.difficulty?.toLowerCase().includes(query),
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
        label: challenge.title || challenge.challengeId,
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
      options.unshift({ value: current, label: this.i18n.t('challengePool.currentMissing') });
    }
    return options;
  });

  typeLabel = ATTACHMENT_TYPE_LABEL;
  types: AttachmentType[] = ['document', 'video', 'link', 'image', 'exercise'];
  nodeTypeLabel = NODE_TYPE_LABEL;
  nodeTypes: NodeType[] = ['theory', 'theoretical-challenge', 'practical-challenge', 'boss'];
  livesPolicyLabel = LIVES_POLICY_LABEL;
  livesPolicies: LivesPolicy[] = ['STANDARD', 'RECOVERY', 'LLM'];
  iconKeys = ICON_KEYS;
  iconKeyLabel = ICON_KEY_LABEL;
  allItemsList = ALL_CHALLENGE_ITEMS;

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
      this.livesPolicy.set(this.initialLivesPolicy());
      this.available.set(this.initialAvailable());
      this.iconKey.set(this.initialIconKey());
      this.contentId.set(this.initialContentId() ?? NO_MATERIAL);
      this.ruleIds.set([...this.initialRuleIds()]);
      this.ruleMode.set(this.initialRuleMode());

      const diff = this.initialDifficulty() ?? 'MEDIUM';
      this.difficulty.set(diff);
      this.baseXp.set(this.initialBaseXp() ?? XP_BY_DIFFICULTY[diff]);
      this.allowedRetries.set(this.initialAllowedRetries() ?? 1);
      this.rewardCoins.set(this.initialRewardCoins() ?? 50);
      this.allowedItems.set(
        this.initialAllowedItems() ? [...this.initialAllowedItems()!] : [...ALL_CHALLENGE_ITEMS],
      );
      this.startDate.set(this.initialStartDate() ?? '');
      this.endDate.set(this.initialEndDate() ?? '');
      this.timeLimitMinutes.set(this.initialTimeLimitMinutes() ?? 0);
      this.isExam.set(this.initialIsExam() ?? false);

      const initId = this.initialChallengeId();
      if (initId) {
        const match = this.challengePoolChoices().challenges.find(c => c.challengeId === initId);
        this.challengeSearch.set(match?.title ?? initId);
      }
    });
  }

  /** Theoretical/practical challenges need a challengeId; the backend validates it (Motor). */
  isChallengeType(): boolean {
    return this.nodeType() === 'theoretical-challenge' || this.nodeType() === 'practical-challenge';
  }

  onChallengeSearchInput(e: Event): void {
    const val = (e.target as HTMLInputElement | null)?.value ?? '';
    this.challengeSearch.set(val);
    this.isChallengeDropdownOpen.set(true);
  }

  toggleChallengeDropdown(): void {
    this.isChallengeDropdownOpen.update(v => !v);
  }

  selectChallenge(challenge: { challengeId: string; title?: string; difficulty?: string }): void {
    this.challengeId.set(challenge.challengeId);
    this.challengeSearch.set(challenge.title ?? challenge.challengeId);
    this.isChallengeDropdownOpen.set(false);
    if (
      challenge.difficulty === 'BASIC' ||
      challenge.difficulty === 'MEDIUM' ||
      challenge.difficulty === 'ADVANCED'
    ) {
      this.difficulty.set(challenge.difficulty);
      this.baseXp.set(XP_BY_DIFFICULTY[challenge.difficulty]);
    }
  }

  /**
   * Switches the node type. A challenge belongs to one modality, so changing it drops the chosen
   * challenge; going back to the saved type restores the saved one.
   */
  changeNodeType(type: NodeType): void {
    this.nodeType.set(type);
    const restoredId = type === this.initialNodeType() ? this.initialChallengeId() : '';
    this.challengeId.set(restoredId);
    const match = this.challengePoolChoices().challenges.find(c => c.challengeId === restoredId);
    this.challengeSearch.set(match?.title ?? restoredId);
    this.isChallengeDropdownOpen.set(false);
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

  /** Lives policies of a challenge node. */
  readonly livesPolicyOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return this.livesPolicies.map(policy => ({
      value: policy,
      label: this.i18n.t(this.livesPolicyLabel[policy]),
    }));
  });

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

  get livesPolicyValue(): string {
    return this.livesPolicy();
  }
  set livesPolicyValue(value: string) {
    this.livesPolicy.set(
      this.livesPolicies.includes(value as LivesPolicy) ? (value as LivesPolicy) : 'STANDARD',
    );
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

  /** Whether the rule section applies: an existing node with something it can require. */
  readonly showRules = computed(
    () => this.kind() === 'node' && !this.isNew() && this.ruleCandidates().length > 0,
  );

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

  readonly difficultyOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'BASIC', label: this.i18n.t('entityEditor.difficulties.BASIC') },
      { value: 'MEDIUM', label: this.i18n.t('entityEditor.difficulties.MEDIUM') },
      { value: 'ADVANCED', label: this.i18n.t('entityEditor.difficulties.ADVANCED') },
    ];
  });

  get difficultyValue(): string {
    return this.difficulty();
  }
  set difficultyValue(value: string) {
    if (value === 'BASIC' || value === 'MEDIUM' || value === 'ADVANCED') {
      this.difficulty.set(value);
      this.baseXp.set(XP_BY_DIFFICULTY[value]);
    }
  }

  isItemAllowed(item: string): boolean {
    return this.allowedItems().includes(item);
  }

  toggleItem(item: string, checked: boolean): void {
    const current = this.allowedItems();
    if (checked) {
      if (!current.includes(item)) this.allowedItems.set([...current, item]);
    } else {
      this.allowedItems.set(current.filter(i => i !== item));
    }
  }

  selectAllItems(): void {
    this.allowedItems.set([...ALL_CHALLENGE_ITEMS]);
  }

  clearAllItems(): void {
    this.allowedItems.set([]);
  }

  get baseXpStr(): string {
    return String(this.baseXp());
  }
  set baseXpStr(val: string) {
    const n = parseInt(val, 10);
    this.baseXp.set(isNaN(n) ? 0 : n);
  }

  get allowedRetriesStr(): string {
    return String(this.allowedRetries());
  }
  set allowedRetriesStr(val: string) {
    const n = parseInt(val, 10);
    this.allowedRetries.set(isNaN(n) ? 0 : Math.max(0, n));
  }

  get rewardCoinsStr(): string {
    return String(this.rewardCoins());
  }
  set rewardCoinsStr(val: string) {
    const n = parseInt(val, 10);
    this.rewardCoins.set(isNaN(n) ? 0 : Math.max(0, n));
  }

  get timeLimitMinutesStr(): string {
    return String(this.timeLimitMinutes());
  }
  set timeLimitMinutesStr(val: string) {
    const n = parseInt(val, 10);
    this.timeLimitMinutes.set(isNaN(n) ? 0 : Math.max(0, n));
  }

  save(): void {
    this.saveResult.emit({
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
      ruleIds: this.showRules() && !this.rulesCombined() ? this.ruleIds() : undefined,
      ruleMode:
        this.showRules() && !this.rulesCombined()
          ? this.ruleModeApplies()
            ? this.ruleMode()
            : 'AND'
          : undefined,
      difficulty: this.isChallengeType() ? this.difficulty() : undefined,
      baseXp: this.isChallengeType() ? this.baseXp() : undefined,
      allowedRetries: this.isChallengeType() ? this.allowedRetries() : undefined,
      rewardCoins: this.isChallengeType() ? this.rewardCoins() : undefined,
      allowedItems: this.isChallengeType() ? this.allowedItems() : undefined,
      startDate: this.startDate() || undefined,
      endDate: this.endDate() || undefined,
      timeLimitMinutes: this.isChallengeType() ? this.timeLimitMinutes() : undefined,
      isExam: this.isChallengeType() ? this.isExam() : undefined,
    });
  }
}
