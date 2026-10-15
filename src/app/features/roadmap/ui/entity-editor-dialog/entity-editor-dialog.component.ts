import { Component, computed, inject, input, output, signal } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericDrawer,
  GenericSelect,
  type GenericSelectOption,
  GenericSpinner,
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
} from '../../data-access/roadmap/roadmap.models';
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
    GenericSelect,
    GenericSpinner,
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
    });
  }

  /** Theoretical/practical challenges need a challengeId; the backend validates it (Motor). */
  isChallengeType(): boolean {
    return this.nodeType() === 'theoretical-challenge' || this.nodeType() === 'practical-challenge';
  }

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

  inputValue(e: Event): string {
    return (
      (e.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null)?.value ?? ''
    );
  }

  inputType(e: Event): AttachmentType {
    const val = (e.target as HTMLSelectElement | null)?.value;
    return (this.types.includes(val as AttachmentType) ? val : 'document') as AttachmentType;
  }
  inputBiome(e: Event): Biome {
    const val = (e.target as HTMLSelectElement | null)?.value;
    if (val === 'desert') return 'desert';
    if (val === 'snow') return 'snow';
    if (val === 'lava') return 'lava';
    if (val === 'space') return 'space';
    if (val === 'japan') return 'japan';
    if (val === 'zombie') return 'zombie';
    if (val === 'cyberpunk') return 'cyberpunk';
    if (val === 'cemetery') return 'cemetery';
    if (val === 'pirate') return 'pirate';
    return 'meadow';
  }

  inputNodeType(e: Event): NodeType {
    const val = (e.target as HTMLSelectElement | null)?.value;
    return (this.nodeTypes.includes(val as NodeType) ? val : 'theory') as NodeType;
  }

  inputLivesPolicy(e: Event): LivesPolicy {
    const val = (e.target as HTMLSelectElement | null)?.value;
    return (this.livesPolicies.includes(val as LivesPolicy) ? val : 'STANDARD') as LivesPolicy;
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
    });
  }
}
