import { Component, computed, inject, input, output, signal } from '@angular/core';

import {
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
import type {
  IconKey,
  LivesPolicy,
  MaterialChoices,
  NodeType,
  PrerequisiteMode,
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

/** Length a unit or node name must have, as the backend validates it (`GraphValidation`). */
const NAME_MIN_LENGTH = 3;
const NAME_MAX_LENGTH = 80;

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
}

@Component({
  selector: 'app-entity-editor-dialog',
  standalone: true,
  imports: [
    OverlayFocusDirective,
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
    });
  }

  /** Theoretical/practical challenges need a challengeId; the backend validates it (Motor). */
  isChallengeType(): boolean {
    return this.nodeType() === 'theoretical-challenge' || this.nodeType() === 'practical-challenge';
  }

  /**
   * Whether the form can be saved: it needs a title and, for a challenge node, a challenge of the
   * Motor. Without one the backend rejects the node (400), so saving is not offered; the pool
   * callout already says why (no challenges of that type, or the catalog did not load).
   */
  readonly canSave = computed(() => {
    if (!this.title().trim() || this.titleError()) return false;
    return this.kind() !== 'node' || !this.isChallengeType() || !!this.challengeId();
  });

  /**
   * Native `maxlength` of the kit input for unit and node names, so the field never takes more
   * than the backend accepts; other kinds keep no limit.
   */
  readonly nameMaxLength = computed(() =>
    this.kind() === 'section' || this.kind() === 'node' ? NAME_MAX_LENGTH : undefined,
  );

  /**
   * The backend accepts unit and node names of 3 to 80 characters (`GraphValidation`); the field
   * says so before saving instead of letting the request fail with a 400. The kit input has no
   * `minlength` (ui-kit#161), so the minimum is checked here and shown through its `error` (the
   * maximum is already enforced by its `maxlength`). Empty is not flagged: saving is just not
   * offered yet.
   */
  readonly titleError = computed(() => {
    const kind = this.kind();
    const length = this.title().trim().length;
    if ((kind !== 'section' && kind !== 'node') || length === 0) return '';
    return length < NAME_MIN_LENGTH || length > NAME_MAX_LENGTH
      ? this.i18n.t('entityEditor.titleLength', { min: NAME_MIN_LENGTH, max: NAME_MAX_LENGTH })
      : '';
  });

  /**
   * Switches the node type. A challenge belongs to one modality, so changing it drops the chosen
   * challenge; going back to the saved type restores the saved one.
   */
  changeNodeType(type: NodeType): void {
    this.nodeType.set(type);
    this.challengeId.set(type === this.initialNodeType() ? this.initialChallengeId() : '');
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

  save(): void {
    if (!this.canSave()) return;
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
    });
  }
}
