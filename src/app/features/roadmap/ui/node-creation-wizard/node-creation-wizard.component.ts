import {
  Component,
  ChangeDetectionStrategy,
  computed,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCheckbox,
  GenericInput,
  GenericDrawer,
  GenericRadioGroup,
  GenericSelect,
  type GenericSelectOption,
  GenericSpinner,
  GenericStepper,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  challengePoolTypeOf,
  emptyChallengePoolCatalog,
  type ChallengePoolCatalog,
  type ChallengePoolChoices,
  type ChallengePoolType,
} from '../../data-access/challenge-pool/challenge-pool.models';
import type {
  Difficulty,
  MaterialChoices,
  NewActivity,
  NodeType,
  Section,
} from '../../data-access/roadmap/roadmap.models';
import { XP_BY_DIFFICULTY } from '../../data-access/roadmap/roadmap.models';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

export type NodeWizardStepId = 'section' | 'type' | 'detail' | 'review';

export interface NodeWizardResult {
  sectionId: string;
  node: NewActivity;
  /**
   * Where in the unit the node goes: `__start` (first), `__end` (last) or the id of the node it is
   * inserted after. The parent chains the prerequisites accordingly.
   */
  position: string;
}

interface WizardStep {
  id: NodeWizardStepId;
  label: string;
  locked?: boolean;
}

const STEPS: WizardStep[] = [
  { id: 'section', label: 'nodeWizard.step.section' },
  { id: 'type', label: 'nodeWizard.step.type' },
  { id: 'detail', label: 'nodeWizard.step.detail' },
  { id: 'review', label: 'nodeWizard.step.review' },
];

const SELECTABLE_TYPES: NodeType[] = ['theory', 'theoretical-challenge', 'practical-challenge'];

/** Dictionary keys of the labels of the assistant. */
const TYPE_LABEL: Record<NodeType, string> = {
  theory: 'nodeWizard.type.theory',
  'theoretical-challenge': 'nodeWizard.type.theoretical-challenge',
  'practical-challenge': 'nodeWizard.type.practical-challenge',
  boss: 'nodeWizard.type.boss',
  milestone: 'nodeWizard.type.milestone',
};

const TYPE_DESCRIPTION: Record<NodeType, string> = {
  theory: 'nodeWizard.typeDesc.theory',
  'theoretical-challenge': 'nodeWizard.typeDesc.theoretical-challenge',
  'practical-challenge': 'nodeWizard.typeDesc.practical-challenge',
  boss: 'nodeWizard.typeDesc.boss',
  milestone: 'nodeWizard.typeDesc.milestone',
};

const DIFFICULTIES: Difficulty[] = ['BASIC', 'MEDIUM', 'ADVANCED'];

const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  BASIC: 'nodeWizard.difficulty.BASIC',
  MEDIUM: 'nodeWizard.difficulty.MEDIUM',
  ADVANCED: 'nodeWizard.difficulty.ADVANCED',
};

const NAME_MIN = 3;
const NAME_MAX = 80;

/**
 * Four-step node creation assistant (HU-01, T-01.5): unit, type, detail and
 * review. Only uses UI kit components and emits the `NewActivity` ready for
 * `RoadmapStore.addActivity`; the parent saves and closes on the store `onOk`,
 * like the edit dialog (05 S6: never lose typed data on error).
 */
@Component({
  selector: 'app-node-creation-wizard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCheckbox,
    GenericInput,
    GenericDrawer,
    GenericRadioGroup,
    GenericSelect,
    GenericSpinner,
    GenericStepper,
    GenericTextarea,
    TPipe,
  ],
  template: `
    <generic-drawer
      [open]="true"
      size="lg"
      [title]="'nodeWizard.title' | t"
      [subtitle]="'nodeWizard.subtitle' | t"
      (closed)="cancelled.emit()"
    >
      <generic-stepper
        [steps]="steps()"
        [currentIndex]="activeIndex()"
        (stepClick)="onStepClick($event.index)"
      />

      <!-- Paso 1: unidad destino -->
      @if (activeStepId() === 'section') {
        <div class="pane">
          <h3>{{ 'nodeWizard.sectionQuestion' | t }}</h3>
          @if (sections().length === 0) {
            <generic-callout tone="gold" [title]="'nodeWizard.noSectionsTitle' | t">
              {{ 'nodeWizard.noSectionsBody' | t }}
            </generic-callout>
          } @else {
            <generic-select
              [label]="'nodeWizard.section' | t"
              [placeholder]="'nodeWizard.sectionPlaceholder' | t"
              [options]="sectionOptions()"
              [(value)]="sectionId"
              [error]="sectionError()"
            />
          }
          <div class="actions">
            <span class="spacer"></span>
            <generic-button
              variant="cyan"
              (click)="goToStep('type')"
              [disabled]="!canLeaveSection()"
            >
              {{ 'nodeWizard.nextType' | t }}
            </generic-button>
          </div>
        </div>
      }

      <!-- Paso 2: tipo de nodo -->
      @if (activeStepId() === 'type') {
        <div class="pane">
          <h3>{{ 'nodeWizard.typeQuestion' | t }}</h3>
          <generic-radio-group
            name="node-type"
            [label]="'nodeWizard.typeLabel' | t"
            [options]="typeOptions()"
            [(value)]="nodeTypeValue"
          />
          <generic-callout tone="neutral" [title]="TYPE_LABEL[nodeType()] | t">
            {{ TYPE_DESCRIPTION[nodeType()] | t }}
          </generic-callout>
          <div class="actions">
            <generic-button variant="ghost" (click)="goToStep('section')">
              {{ 'nodeWizard.backSection' | t }}
            </generic-button>
            <span class="spacer"></span>
            <generic-button variant="cyan" (click)="goToStep('detail')">
              {{ 'nodeWizard.nextDetail' | t }}
            </generic-button>
          </div>
        </div>
      }

      <!-- Paso 3: detalle según el tipo -->
      @if (activeStepId() === 'detail') {
        <div class="pane">
          <h3>{{ 'nodeWizard.detailIntro' | t }}</h3>
          <generic-input
            [label]="'nodeWizard.name' | t"
            [placeholder]="'nodeWizard.namePlaceholder' | t"
            [(value)]="name"
            [error]="nameError()"
          />
          <generic-textarea
            [label]="'nodeWizard.description' | t"
            [placeholder]="'nodeWizard.descriptionPlaceholder' | t"
            [rows]="2"
            [(value)]="description"
          />
          @if (isTheory()) {
            @switch (materials().status) {
              @case ('loading') {
                <generic-spinner size="sm" [label]="'entityEditor.materialsLoading' | t" />
              }
              @case ('error') {
                <generic-callout tone="danger" [title]="'entityEditor.materialsErrorTitle' | t">
                  {{ 'entityEditor.materialsErrorBody' | t }}
                  <generic-button action variant="ghost" size="sm" (click)="retryMaterials.emit()">
                    {{ 'entityEditor.retry' | t }}
                  </generic-button>
                </generic-callout>
              }
              @case ('unmatched') {
                <generic-callout tone="warning" [title]="'entityEditor.unmatchedTitle' | t">
                  {{ 'entityEditor.unmatchedBody' | t }}
                </generic-callout>
              }
              @default {
                <generic-select
                  [label]="'entityEditor.material' | t"
                  [options]="materialOptions()"
                  [hint]="materialHint()"
                  [(value)]="contentId"
                />
              }
            }
            <generic-checkbox
              [label]="'nodeWizard.mandatoryLabel' | t"
              [description]="'nodeWizard.mandatoryHint' | t"
              [(checked)]="isMandatory"
            />
          } @else {
            @switch (challengePoolChoices().status) {
              @case ('loading') {
                <div aria-live="polite" role="status">
                  <generic-spinner size="sm" [label]="'challengePool.loading' | t" />
                </div>
              }
              @case ('error') {
                <div aria-live="polite" role="status">
                  <generic-callout tone="danger" [title]="'challengePool.errorTitle' | t">
                    {{ 'challengePool.errorRetry' | t }}
                    <generic-button
                      action
                      variant="ghost"
                      size="sm"
                      (click)="retryChallengePool.emit()"
                    >
                      {{ 'challengePool.retry' | t }}
                    </generic-button>
                  </generic-callout>
                </div>
              }
              @case ('empty') {
                <div aria-live="polite" role="status">
                  <generic-callout tone="warning" [title]="'challengePool.emptyTitle' | t">
                    {{ 'challengePool.emptyBody' | t }}
                    <generic-button
                      action
                      variant="ghost"
                      size="sm"
                      (click)="retryChallengePool.emit()"
                    >
                      {{ 'challengePool.reload' | t }}
                    </generic-button>
                  </generic-callout>
                </div>
              }
              @default {
                <generic-select
                  [label]="'challengePool.label' | t"
                  [placeholder]="'challengePool.placeholder' | t"
                  [options]="challengeOptions()"
                  [(value)]="challengeId"
                  [error]="challengeError()"
                />
              }
            }
            <generic-select
              [label]="'nodeWizard.difficultyLabel' | t"
              [options]="difficultyOptions()"
              [(value)]="difficultyValue"
            />
            <generic-callout tone="cyan" [title]="'nodeWizard.rewardTitle' | t">
              {{ 'nodeWizard.rewardBody' | t: { xp: xpPreview() } }}
            </generic-callout>
          }
          <div class="actions">
            <generic-button variant="ghost" (click)="goToStep('type')">
              {{ 'nodeWizard.backType' | t }}
            </generic-button>
            <span class="spacer"></span>
            <generic-button
              variant="cyan"
              (click)="goToStep('review')"
              [disabled]="!canLeaveDetail()"
            >
              {{ 'nodeWizard.nextReview' | t }}
            </generic-button>
          </div>
        </div>
      }

      <!-- Paso 4: revisión y guardado -->
      @if (activeStepId() === 'review') {
        <div class="pane">
          <h3>{{ 'nodeWizard.reviewTitle' | t }}</h3>
          <generic-card tone="default" padding="md">
            <dl class="review">
              <div>
                <dt>{{ 'nodeWizard.reviewSection' | t }}</dt>
                <dd>{{ sectionName() }}</dd>
              </div>
              <div>
                <dt>{{ 'nodeWizard.reviewType' | t }}</dt>
                <dd>{{ TYPE_LABEL[nodeType()] | t }}</dd>
              </div>
              <div>
                <dt>{{ 'nodeWizard.reviewName' | t }}</dt>
                <dd>{{ name().trim() }}</dd>
              </div>
              @if (description().trim()) {
                <div>
                  <dt>{{ 'nodeWizard.reviewDescription' | t }}</dt>
                  <dd>{{ description().trim() }}</dd>
                </div>
              }
              @if (isTheory()) {
                <div>
                  <dt>{{ 'nodeWizard.reviewMaterial' | t }}</dt>
                  <dd>{{ materialTitle() }}</dd>
                </div>
                <div>
                  <dt>{{ 'nodeWizard.reviewMandatory' | t }}</dt>
                  <dd>{{ (isMandatory() ? 'nodeWizard.yes' : 'nodeWizard.no') | t }}</dd>
                </div>
              } @else {
                <div>
                  <dt>{{ 'nodeWizard.reviewChallenge' | t }}</dt>
                  <dd>{{ challengeTitle() }}</dd>
                </div>
                <div>
                  <dt>{{ 'nodeWizard.reviewDifficulty' | t }}</dt>
                  <dd>
                    {{
                      'nodeWizard.reviewDifficultyValue'
                        | t: { label: DIFFICULTY_LABEL[difficulty()] | t, xp: xpPreview() }
                    }}
                  </dd>
                </div>
              }
            </dl>
          </generic-card>
          <generic-select
            [label]="'nodeWizard.position' | t"
            [options]="positionOptions()"
            [(value)]="position"
          />
          @if (!canCreate()) {
            <generic-callout tone="red" [title]="'nodeWizard.missingTitle' | t">
              {{ 'nodeWizard.missingBody' | t }}
            </generic-callout>
          }
          <div class="actions">
            <generic-button variant="ghost" (click)="goToStep('detail')">
              {{ 'nodeWizard.backDetail' | t }}
            </generic-button>
            <span class="spacer"></span>
            <generic-button
              variant="green"
              (click)="create()"
              [disabled]="!canCreate() || saving()"
            >
              {{ 'nodeWizard.create' | t }}
            </generic-button>
          </div>
        </div>
      }
    </generic-drawer>
  `,
  styles: `
    :host {
      display: block;
    }
    .pane {
      display: grid;
      gap: 0.75rem;
      margin-top: 1rem;
    }
    .pane h3 {
      margin: 0;
      font-size: 1rem;
    }
    .actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-top: 0.25rem;
    }
    .spacer {
      flex: 1;
    }
    .review {
      display: grid;
      gap: 0.375rem;
      margin: 0;
    }
    .review div {
      display: flex;
      gap: 0.5rem;
      font-size: 0.875rem;
    }
    .review dt {
      min-width: 7rem;
      opacity: 0.7;
    }
    .review dd {
      margin: 0;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
  `,
})
export class NodeCreationWizardComponent implements OnInit {
  private readonly i18n = inject(I18nPort);
  protected readonly TYPE_LABEL = TYPE_LABEL;
  protected readonly DIFFICULTY_LABEL = DIFFICULTY_LABEL;
  protected readonly TYPE_DESCRIPTION = TYPE_DESCRIPTION;

  /** Units to choose the destination from. */
  readonly sections = input.required<Section[]>();

  /** Preselected unit (the one that opened the assistant). */
  readonly initialSectionId = input<string>('');

  /** Motor challenges of both modalities a challenge node can link to (HU-47). */
  readonly challengePool = input<ChallengePoolCatalog>(emptyChallengePoolCatalog());

  /** Files and links of a unit, read from Courses: a reading node links to one of them (T-04.3). */
  readonly materialsOf = input<(sectionId: string) => MaterialChoices>(() => ({
    status: 'unmatched',
    materials: [],
  }));

  /** Node ready to save, with its unit. */
  readonly completed = output<NodeWizardResult>();

  /**
   * The parent is saving the node: locks the action so a second click cannot create it twice
   * (the parent keeps this true until it closes the assistant or the save fails).
   */
  readonly saving = input(false);

  /** The teacher closed without saving. */
  readonly cancelled = output<void>();

  /** The teacher asks to read the Motor challenge pool again after it failed (HU-47). */
  readonly retryChallengePool = output<void>();

  /** The teacher asks to read the unit materials again after Courses failed. */
  readonly retryMaterials = output<void>();

  private readonly activeStep = signal<NodeWizardStepId>('section');
  readonly activeStepId = this.activeStep.asReadonly();
  protected readonly activeIndex = computed(() => STEPS.findIndex(s => s.id === this.activeStep()));

  readonly sectionId = signal('');
  readonly nodeType = signal<NodeType>('theory');
  /** Insertion position inside the unit: `__start`, `__end` or the id of the node to follow. */
  readonly position = signal<string>('__end');
  readonly name = signal('');
  readonly description = signal('');
  readonly contentId = signal('');
  readonly challengeId = signal('');
  readonly difficulty = signal<Difficulty>('MEDIUM');
  readonly isMandatory = signal(true);

  /** Locked steps: no skipping to detail without a valid unit. */
  readonly steps = computed<WizardStep[]>(() => {
    this.i18n.lang();
    return STEPS.map(step => ({
      ...step,
      label: this.i18n.t(step.label),
      locked: step.id !== 'section' && step.id !== 'type' && !this.canLeaveSection(),
    }));
  });

  readonly sectionOptions = computed(() =>
    this.sections().map(s => ({ value: s.id, label: s.name })),
  );

  readonly sectionName = computed(
    () => this.sections().find(s => s.id === this.sectionId())?.name ?? '—',
  );

  /** Positions the assistant offers: start, after each existing node, or the end of the unit. */
  readonly positionOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const unit = this.sections().find(s => s.id === this.sectionId());
    return [
      { value: '__start', label: this.i18n.t('nodeWizard.positionStart') },
      ...(unit?.activities ?? []).map(node => ({
        value: node.id,
        label: this.i18n.t('nodeWizard.positionAfter', { name: node.name }),
      })),
      { value: '__end', label: this.i18n.t('nodeWizard.positionEnd') },
    ];
  });

  readonly sectionError = computed(() => {
    this.i18n.lang();
    return this.sections().length > 0 && !this.sectionId()
      ? this.i18n.t('nodeWizard.sectionRequired')
      : '';
  });

  readonly typeOptions = computed(() => {
    this.i18n.lang();
    return SELECTABLE_TYPES.map(t => ({
      value: t,
      label: this.i18n.t(TYPE_LABEL[t]),
      description: this.i18n.t(TYPE_DESCRIPTION[t]),
    }));
  });

  /** String bridge of the radio with the type union. */
  get nodeTypeValue(): string {
    return this.nodeType();
  }
  set nodeTypeValue(value: string | undefined) {
    if (
      value === 'theory' ||
      value === 'theoretical-challenge' ||
      value === 'practical-challenge'
    ) {
      // A challenge belongs to one modality: changing the type drops the chosen one (HU-47).
      if (value !== this.nodeType()) this.challengeId.set('');
      this.nodeType.set(value);
    }
  }

  readonly isTheory = computed(() => this.nodeType() === 'theory');
  readonly isChallenge = computed(() => !this.isTheory());

  /** Files and links of the chosen unit, as read from Courses (a reading node links to one). */
  readonly materials = computed(() => this.materialsOf()(this.sectionId()));

  /** Options of the material selector: none, the unit's files/links, and a missing linked one. */
  readonly materialOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const options: GenericSelectOption[] = [
      { value: '', label: this.i18n.t('entityEditor.noMaterial') },
      ...this.materials().materials.map(m => ({ value: m.contentId, label: m.title })),
    ];
    const current = this.contentId();
    if (current && !options.some(option => option.value === current)) {
      options.push({ value: current, label: this.i18n.t('entityEditor.materialMissing') });
    }
    return options;
  });

  /** Explains where the material options come from, or why there are none. */
  readonly materialHint = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      this.materials().materials.length > 0
        ? 'entityEditor.materialHintFiles'
        : 'entityEditor.materialHintNone',
    );
  });

  /** Title of the chosen material, for the review step. */
  readonly materialTitle = computed(() => {
    this.i18n.lang();
    const current = this.contentId();
    if (!current) return this.i18n.t('entityEditor.noMaterial');
    return (
      this.materials().materials.find(m => m.contentId === current)?.title ??
      this.i18n.t('entityEditor.materialMissing')
    );
  });

  readonly nameError = computed(() => {
    const length = this.name().trim().length;
    if (length === 0) return '';
    this.i18n.lang();
    if (length < NAME_MIN || length > NAME_MAX)
      return this.i18n.t('nodeWizard.nameRange', { min: NAME_MIN, max: NAME_MAX });
    return '';
  });

  readonly challengeError = computed(() => {
    this.i18n.lang();
    return this.isChallenge() && !this.challengeId().trim()
      ? this.i18n.t('challengePool.required')
      : '';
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

  /** Options of the challenge selector: the challenges of the current modality (HU-47). */
  readonly challengeOptions = computed<GenericSelectOption[]>(() =>
    this.challengePoolChoices().challenges.map(challenge => ({
      value: challenge.challengeId,
      label: challenge.title || challenge.challengeId,
    })),
  );

  /** Title of the chosen challenge, for the review step. */
  readonly challengeTitle = computed(
    () =>
      this.challengeOptions().find(option => option.value === this.challengeId())?.label ??
      this.challengeId(),
  );

  readonly difficultyOptions = computed(() => {
    this.i18n.lang();
    return DIFFICULTIES.map(d => ({
      value: d,
      label: this.i18n.t('nodeWizard.difficultyOption', {
        label: this.i18n.t(DIFFICULTY_LABEL[d]),
        xp: XP_BY_DIFFICULTY[d],
      }),
    }));
  });

  get difficultyValue(): string {
    return this.difficulty();
  }
  set difficultyValue(value: string | undefined) {
    if (value === 'BASIC' || value === 'MEDIUM' || value === 'ADVANCED') this.difficulty.set(value);
  }

  readonly xpPreview = computed(() => XP_BY_DIFFICULTY[this.difficulty()]);

  readonly canLeaveSection = computed(
    () => this.sections().length === 0 || this.sectionId() !== '',
  );

  readonly canLeaveDetail = computed(
    () =>
      this.name().trim().length >= NAME_MIN &&
      this.name().trim().length <= NAME_MAX &&
      (!this.isChallenge() || this.challengeId().trim() !== ''),
  );

  readonly canCreate = computed(() => this.canLeaveSection() && this.canLeaveDetail());

  ngOnInit(): void {
    if (this.initialSectionId()) this.sectionId.set(this.initialSectionId());
  }

  /** Click on a stepper step: only backwards or to unlocked steps. */
  onStepClick(index: number): void {
    const step = STEPS[index];
    if (!step) return;
    if (index <= this.activeIndex()) {
      this.activeStep.set(step.id);
      return;
    }
    if (step.id === 'type' || (step.id === 'detail' && this.canLeaveSection())) {
      this.activeStep.set(step.id);
    }
    if (step.id === 'review' && this.canCreate()) this.activeStep.set(step.id);
  }

  /** Advance following each step rules. */
  goToStep(step: NodeWizardStepId): void {
    if (step === 'type' || step === 'section') {
      this.activeStep.set(step);
      return;
    }
    if (step === 'detail' && this.canLeaveSection()) this.activeStep.set(step);
    if (step === 'review' && this.canCreate()) this.activeStep.set(step);
  }

  /** Emits the node with the same editor mapping (D10: one retry). */
  create(): void {
    if (!this.canCreate() || this.saving()) return;
    const type = this.nodeType();
    const theory = type === 'theory';
    const name = this.name().trim();
    const description = this.description().trim() || undefined;
    const node: NewActivity = {
      name,
      type,
      isMandatory: theory ? this.isMandatory() : true,
      allowedRetries: 1,
      description,
      difficulty: theory ? undefined : this.difficulty(),
      contentId:
        theory && this.materials().status === 'ready' ? this.contentId() || null : undefined,
      challengeId: theory ? undefined : this.challengeId().trim() || undefined,
    };
    this.completed.emit({ sectionId: this.sectionId(), node, position: this.position() });
  }
}
