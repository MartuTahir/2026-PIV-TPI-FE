import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  ChangeDetectionStrategy,
  computed,
  effect,
  inject,
  Injector,
  input,
  OnInit,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericConfirmModal,
  GenericInput,
  GenericListItem,
  GenericRadioList,
  GenericIcon,
  GenericIconButton,
  GenericDrawer,
  type GenericSegmentedOption,
  GenericSelect,
  type GenericSelectOption,
  GenericOptionCards,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import {
  EntityEditorDialogComponent,
  type EditorResult,
} from '../entity-editor-dialog/entity-editor-dialog.component';
import { ruleLeavesTyped } from '../../domain/rule-tree';
import { prerequisiteOptionsForNewNode } from '../../domain/prerequisite-options';
import type { NodeWizardDraft } from '../../data-access/node-draft/node-draft.storage';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  countIsInvalid,
  countOf,
  dateTimeFieldValue,
  localDateTimeToIso,
  isoToLocalDateTime,
  windowClosesBeforeItOpens,
} from '../entity-editor-dialog/editor-mappers';
import {
  challengePoolTypeOf,
  emptyChallengePoolCatalog,
  type ChallengePoolCatalog,
  type ChallengePoolChoices,
  type ChallengePoolType,
} from '../../data-access/challenge-pool/challenge-pool.models';
import type {
  Activity,
  Connection,
  Difficulty,
  MaterialChoices,
  NewActivity,
  NewSection,
  NodeType,
  PrerequisiteMode,
  RuleGroup,
  Section,
} from '../../data-access/roadmap/roadmap.models';
import {
  BASE_DIFFICULTIES,
  FALLBACK_XP_BY_DIFFICULTY,
  isEditableActivity,
  withSubsections,
} from '../../data-access/roadmap/roadmap.models';
import type { Biome } from '../../data-access/roadmap/biomes';
import type { DifficultyOption } from '../../data-access/course-parameters/course-parameters.models';
import { toNodeDifficulty } from '../../data-access/challenge-pool/challenge-pool-mapper';
import {
  canvasVerdictOf,
  draftToRule,
  draftLeafIds,
  emptyRequirementDraft,
  invalidDraftLeafIds,
  invalidMinXpGroupIds,
  requirementCanvasOf,
  requirementItemsOf,
  requirementLeaf,
  requirementSummary,
  type RequirementCanvas,
  type RequirementDraft,
} from '../../domain/requirement-picker';
import { type RuleCandidate } from '../../domain/unlock-rules';
import { prerequisitePolicy } from '../../domain/prerequisite-policy';
import { BIOME_LABEL } from '../labels';
import type {
  CourseContent,
  CourseContentDraft,
  SectionContentPublishRequest,
} from '../../../courses/data-access/course-content.models';
import {
  CREATABLE_NODE_TYPES,
  insertionNodesOf,
  isCreatableNodeType,
  nodeResultFromEditor,
} from './node-creation-wizard.selection';

export type NodeWizardStepId =
  'kind' | 'section' | 'type' | 'detail' | 'prerequisites' | 'review' | 'sectionForm';

/**
 * Placeholder id of the node being created: it has no id until the backend answers, so the
 * prerequisite canvas places this stand-in in its unit and the shared policy judges every
 * candidate against it. It never leaves the assistant.
 */
export const NEW_NODE_ID = '__wizard-new-node';

/** What the assistant creates: a node inside a unit, or a whole unit (section). */
export type WizardKind = 'node' | 'section';

export interface NodeWizardResult {
  sectionId: string;
  node: NewActivity;
  /**
   * Where in the unit the node goes: `__start` (first), `__end` (last) or the id of the node it is
   * inserted after. The parent chains the prerequisites accordingly.
   */
  position: string;
  /**
   * Unlock rule chosen in the «Prerrequisitos» step, nested groups and minimum XP included. The
   * store saves it right after the node is created (the node has no id before); an empty root
   * means no prerequisites. Absent keeps the default of the unit order (the node before it).
   */
  rule?: RuleGroup;
}

/** What the assistant emits when creating a unit (section) instead of a node. */
export interface SectionWizardResult {
  section: NewSection;
  /** Where in the course the unit goes: `__start`, the id of the unit to follow, or `__end`. */
  position: string;
  /** Unit rules: the units to complete before, and whether all or any. */
  ruleIds: string[];
  ruleMode: PrerequisiteMode;
}

interface WizardStep {
  id: NodeWizardStepId;
  label: string;
  locked?: boolean;
}

/** Steps of each kind: a node goes through unit/type/detail/review, a unit has its own form. */
const STEP_ORDER: Record<WizardKind, readonly NodeWizardStepId[]> = {
  node: ['kind', 'section', 'detail'],
  section: ['kind', 'sectionForm'],
};

const STEP_LABEL: Record<NodeWizardStepId, string> = {
  kind: 'nodeWizard.step.kind',
  section: 'nodeWizard.step.section',
  type: 'nodeWizard.step.type',
  detail: 'nodeWizard.step.detail',
  prerequisites: 'nodeWizard.step.prerequisites',
  review: 'nodeWizard.step.review',
  sectionForm: 'nodeWizard.step.sectionForm',
};

const SELECTABLE_TYPES: readonly NodeType[] = CREATABLE_NODE_TYPES;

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

/** Length of a unit name, as the backend validates it (`GraphValidation`). */
const NAME_MIN = 3;
const NAME_MAX = 80;
/** Shortest node name the backend accepts (`GraphValidation.NODE_NAME_MIN_LENGTH`). */
const NODE_NAME_MIN = 2;

/**
 * Node creation assistant (HU-01, T-01.5): unit, type, detail, prerequisites and
 * review. The prerequisites step builds the unlock rule with the shared prerequisite policy
 * (`requirementCanvasOf` around a {@link NEW_NODE_ID} stand-in) and the same draft model as the
 * requirements picker; the rule travels in {@link NodeWizardResult.rule}. Only uses UI kit components and emits the `NewActivity` ready for
 * `RoadmapStore.addActivity`; the parent saves and closes on the store `onOk`,
 * like the edit dialog (05 S6: never lose typed data on error).
 */
@Component({
  selector: 'app-node-creation-wizard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    OverlayFocusDirective,
    EntityEditorDialogComponent,
    NgTemplateOutlet,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericConfirmModal,
    GenericInput,
    GenericListItem,
    GenericRadioList,
    GenericIcon,
    GenericIconButton,
    GenericDrawer,
    GenericSelect,
    GenericOptionCards,
    GenericTextarea,
    TPipe,
  ],
  template: `
    @if (presentation() === 'editor') {
      <ng-container [ngTemplateOutlet]="detailEditor" />
    } @else if (presentation() === 'drawer') {
      <generic-drawer
        [closeLabel]="'common.actions.close' | t"
        [open]="true"
        size="lg"
        [title]="'nodeWizard.title' | t"
        [subtitle]="'nodeWizard.subtitle' | t"
        [confirmClose]="true"
        (closeRequested)="requestCancel()"
      >
        <ng-container [ngTemplateOutlet]="wizardContent" />
      </generic-drawer>
    } @else {
      <section class="inline-wizard" aria-labelledby="inline-wizard-title">
        <header class="panel-head">
          <div>
            <p class="kicker">{{ 'nodeWizard.subtitle' | t }}</p>
            <h3 id="inline-wizard-title" tabindex="-1">{{ 'nodeWizard.title' | t }}</h3>
          </div>
          <button
            genericIconButton
            type="button"
            size="sm"
            [attr.aria-label]="'common.actions.close' | t"
            (click)="requestCancel()"
          >
            <generic-icon name="close" />
          </button>
        </header>
        <ng-container [ngTemplateOutlet]="wizardContent" />
      </section>
    }
    <ng-template #wizardContent>
      <!-- Always present, so a pool notice that appears later is announced; the callouts are not live. -->
      <p class="tpi-sr-only" aria-live="polite">{{ poolNotice() }}</p>
      <div class="wizard-layout">
        <ol class="stepper">
          @for (step of steps(); track step.id; let index = $index) {
            <li
              [class.is-done]="index < activeIndex()"
              [class.is-current]="index === activeIndex()"
            >
              <button
                genericButton
                variant="quiet"
                size="sm"
                type="button"
                [disabled]="index > activeIndex()"
                [attr.aria-current]="index === activeIndex() ? 'step' : null"
                (click)="onStepClick(index)"
              >
                <span class="tpi-sr-only">{{ step.label }}</span>
                <span aria-hidden="true">{{ step.label }}</span>
              </button>
            </li>
          }
        </ol>
        <div class="panel-body" [class.editor-body]="activeStepId() === 'detail'">
          <!-- Step 1: what to create (node or unit) -->
          @if (activeStepId() === 'kind') {
            <div class="pane">
              <h3>{{ 'nodeWizard.kindQuestion' | t }}</h3>
              <generic-option-cards
                density="compact"
                name="wizard-kind"
                [label]="'nodeWizard.kindLabel' | t"
                [options]="kindOptions()"
                [(value)]="kindValue"
              />
            </div>
          }

          <!-- Step 2 (unit): destination unit -->
          @if (activeStepId() === 'section') {
            <div class="pane">
              <h3>{{ 'nodeWizard.sectionQuestion' | t }}</h3>
              @if (sections().length === 0) {
                <generic-callout tone="warning" [title]="'nodeWizard.noSectionsTitle' | t">
                  {{ 'nodeWizard.noSectionsBody' | t }}
                </generic-callout>
              } @else {
                <div genericRadioList class="place" [attr.aria-label]="'nodeWizard.section' | t">
                  @for (place of places(); track place.section.id) {
                    <generic-list-item
                      [style.padding-left]="
                        'calc(var(--space-2) + ' + place.depth + ' * var(--space-4))'
                      "
                      [title]="place.section.name"
                      [clickable]="true"
                      [selected]="sectionId() === place.section.id"
                      (itemClick)="sectionId.set(place.section.id)"
                    >
                      <span trailing class="place-count">
                        {{ 'courseEditor.nodesBadge' | t: { n: place.nodeCount } }}
                      </span>
                    </generic-list-item>
                  }
                </div>
                <!-- Where the node goes: asked with the unit, the student walks it in this order -->
                @if (sectionId() && !isSubsection()) {
                  @if (unitNodes().length === 0) {
                    <p class="field-hint">
                      {{ 'nodeWizard.positionOnly' | t: { unit: sectionName() } }}
                    </p>
                  } @else {
                    <generic-select
                      [label]="'nodeWizard.position' | t: { unit: sectionName() }"
                      [hint]="'nodeWizard.positionHint' | t"
                      [options]="positionOptions()"
                      [(value)]="position"
                    />
                  }
                }
              }
            </div>
          }

          <!-- Step 2 (unit): unit details -->
          @if (activeStepId() === 'sectionForm') {
            <div class="pane">
              <h3>{{ 'nodeWizard.sectionFormTitle' | t }}</h3>
              <generic-input
                [label]="'nodeWizard.sectionName' | t"
                [placeholder]="'nodeWizard.sectionNamePlaceholder' | t"
                [(value)]="newSectionName"
                [error]="sectionNameError()"
              />
              @if (!isSubsection()) {
                <generic-textarea
                  [label]="'nodeWizard.sectionDescription' | t"
                  [placeholder]="'nodeWizard.sectionDescriptionPlaceholder' | t"
                  [rows]="2"
                  [(value)]="newSectionDescription"
                />
                <generic-select
                  [label]="'nodeWizard.sectionBiome' | t"
                  [options]="biomeOptions()"
                  [(value)]="sectionBiomeValue"
                />
                <generic-input
                  [label]="'nodeWizard.sectionXp' | t"
                  type="number"
                  inputmode="numeric"
                  [(value)]="sectionXpValue"
                />
                @if (sections().length > 0) {
                  <generic-select
                    [label]="'nodeWizard.sectionPosition' | t"
                    [hint]="'nodeWizard.sectionPositionHint' | t"
                    [options]="sectionPositionOptions()"
                    [(value)]="sectionPositionValue"
                  />
                }
                <fieldset class="rules-field">
                  <legend>{{ 'nodeWizard.sectionRules' | t }}</legend>
                  <p class="field-hint">{{ 'nodeWizard.sectionRulesHint' | t }}</p>
                  @for (candidate of sectionRuleCandidates(); track candidate.id) {
                    <generic-checkbox
                      [label]="candidate.name"
                      [disabled]="candidate.blocked"
                      [checked]="ruleSelected(candidate.id)"
                      (checkedChange)="toggleRule(candidate.id, $event)"
                    />
                  }
                  @if (ruleModeApplies()) {
                    <generic-select
                      [label]="'rulesWizard.modeQuestion' | t"
                      [options]="ruleModeOptions()"
                      [(value)]="ruleModeValue"
                    />
                  }
                </fieldset>
              }
            </div>
          }

          @if (activeStepId() === 'detail') {
            <ng-container [ngTemplateOutlet]="detailEditor" />
          }
        </div>
        @if (activeStepId() !== 'detail') {
          <footer class="panel-foot">
            @if (activeStepId() === 'kind') {
              <div class="actions">
                <generic-button variant="quiet" (click)="cancelled.emit()">
                  {{ 'common.actions.close' | t }}
                </generic-button>
                <span class="spacer"></span>
                <generic-button variant="primary" (click)="advanceFromKind()">
                  {{ 'nodeWizard.next' | t }}
                </generic-button>
              </div>
            }
            @if (activeStepId() === 'section') {
              <div class="actions">
                <generic-button variant="quiet" (click)="goToStep('kind')">
                  {{ 'nodeWizard.back' | t }}
                </generic-button>
                <span class="spacer"></span>
                <generic-button
                  variant="primary"
                  (click)="advanceFromLocation()"
                  [disabled]="!canLeaveSection()"
                >
                  {{ 'nodeWizard.next' | t }}
                </generic-button>
              </div>
            }
            @if (activeStepId() === 'sectionForm') {
              <div class="actions">
                <generic-button variant="quiet" (click)="goToStep('kind')">
                  {{ 'nodeWizard.back' | t }}
                </generic-button>
                <span class="spacer"></span>
                <generic-button
                  variant="primary"
                  (click)="createSection()"
                  [disabled]="!canCreateSection() || saving()"
                >
                  {{ 'nodeWizard.createSection' | t }}
                </generic-button>
              </div>
            }
          </footer>
        }
      </div>
    </ng-template>
    <ng-template #detailEditor>
      <app-entity-editor-dialog
        [presentation]="presentation() === 'editor' ? 'drawer' : 'inline'"
        kind="node"
        [heading]="
          (nodeType() === 'theory'
            ? 'roadmapNodes.newContentHeading'
            : 'roadmapNodes.newChallengeHeading'
          ) | t
        "
        [isNew]="true"
        [saving]="saving()"
        [initialNodeType]="nodeType()"
        [hideNodeType]="true"
        [lockChallengeType]="true"
        [initialTitle]="initialDraft()?.name ?? ''"
        [initialDescription]="initialDraft()?.description ?? ''"
        [initialChallengeId]="initialDraft()?.challengeId ?? ''"
        [initialChallengeTitle]="initialDraft()?.challengeTitle ?? ''"
        [initialChallengeCreatedNotice]="initialDraft()?.challengeCreatedNotice ?? false"
        [initialContentId]="initialDraft()?.contentId || undefined"
        [initialDifficulty]="initialDraft()?.difficulty"
        [initialIconKey]="initialDraft()?.iconKey"
        [initialItemEffects]="initialDraft()?.allowedItemEffects"
        [initialIsMandatory]="initialDraft()?.isMandatory ?? true"
        [initialLivesPolicy]="initialDraft()?.livesPolicy ?? 'STANDARD'"
        [initialAvailable]="initialDraft()?.available ?? true"
        [initialUsesAi]="initialDraft()?.usesAi ?? null"
        [initialAiRoles]="initialDraft()?.aiRoles"
        [initialAvailableFrom]="localDateTimeToIso(initialDraft()?.availableFromField ?? '')"
        [initialAvailableUntil]="localDateTimeToIso(initialDraft()?.availableUntilField ?? '')"
        [initialAllowedRetries]="countOf(initialDraft()?.allowedRetriesField ?? '') ?? undefined"
        [initialTimeLimitMinutes]="countOf(initialDraft()?.timeLimitField ?? '') ?? undefined"
        [initialRule]="initialDraft()?.rule ?? prerequisiteRule()"
        [initialRuleIds]="editorInitialRuleIds()"
        [initialRuleMode]="initialDraft()?.ruleMode ?? 'AND'"
        [ruleOptions]="editorRuleOptions()"
        [materials]="materials()"
        [challengePool]="challengePool()"
        [canCreateChallenge]="canCreateChallenge()"
        [challengeAuthoring]="challengeAuthoring()"
        [aiEnabled]="aiEnabled()"
        [difficultyOptionsInput]="difficultyOptionsInput()"
        [maxRetries]="maxRetries()"
        [defaultExamTimeLimitMinutes]="defaultExamTimeLimitMinutes()"
        [canAddResource]="
          !!courseCohortId() && (!requireLinkedCourseSection() || !!effectiveCourseSectionId())
        "
        [courseCohortId]="courseCohortId() || null"
        [courseSectionId]="effectiveCourseSectionId() || undefined"
        (cancelled)="cancelled.emit()"
        (saveResult)="saveEditorResult($event)"
        (createChallenge)="authorEditorChallenge($event)"
        (retryMaterials)="retryMaterials.emit()"
        (retryChallengePool)="retryChallengePool.emit()"
        (resourceUploaded)="retryMaterials.emit()"
      />
    </ng-template>

    <generic-confirm-modal
      [destructive]="true"
      [open]="discardConfirmationOpen()"
      [title]="'nodeWizard.discard.title' | t"
      [message]="'nodeWizard.discard.message' | t"
      [confirmLabel]="'nodeWizard.discard.confirm' | t"
      [cancelLabel]="'nodeWizard.discard.cancel' | t"
      (confirmed)="confirmDiscard()"
      (cancelled)="discardConfirmationOpen.set(false)"
    />
  `,
  styleUrl: './node-creation-wizard.component.css',
})
export class NodeCreationWizardComponent implements OnInit {
  private readonly i18n = inject(I18nPort);
  protected readonly TYPE_LABEL = TYPE_LABEL;
  protected readonly TYPE_DESCRIPTION = TYPE_DESCRIPTION;

  /** Cohort and section IDs for uploading content directly from the wizard (HU-69, #582). */
  readonly courseCohortId = input<string>('');
  readonly courseSectionId = input<string>('');
  readonly requireLinkedCourseSection = input(false);
  readonly contentUploading = input(false);
  readonly contentUploadError = input<string | null>(null);
  readonly uploadedContent = input<CourseContent | null>(null);
  readonly contentUploadRequested = output<SectionContentPublishRequest>();

  /** Units to choose the destination from. */
  readonly sections = input.required<Section[]>();

  /** Preselected unit (the one that opened the assistant). */
  /** `editor`: only the shared editor drawer, for a node whose type and unit are already known. */
  readonly presentation = input<'drawer' | 'inline' | 'editor'>('drawer');
  /** Kind picked outside (a node type, `section` or `subsection`): skips the first step. */
  readonly initialKind = input('');
  readonly initialSectionId = input<string>('');
  readonly initialPrerequisiteId = input<string>('');
  readonly initialPrerequisiteKind = input<'node' | 'section'>('node');
  readonly contextPrerequisiteId = computed(() =>
    this.initialDraft()
      ? (this.initialDraft()?.prerequisiteId ?? '')
      : this.initialPrerequisiteId(),
  );
  readonly contextPrerequisiteKind = computed(() =>
    this.initialDraft()
      ? (this.initialDraft()?.prerequisiteKind ?? 'node')
      : this.initialPrerequisiteKind(),
  );
  readonly initialSectionRequired = signal(true);
  readonly initialSectionName = computed(
    () =>
      withSubsections(this.sections()).find(section => section.id === this.contextPrerequisiteId())
        ?.name ?? this.contextPrerequisiteId(),
  );
  readonly allowSectionCreation = input(true);
  readonly initialDraft = input<NodeWizardDraft | null>(null);
  readonly canCreateChallenge = input(false);
  readonly challengeAuthoring = input(false);
  readonly createChallenge = output<NodeWizardDraft>();
  readonly challengeTab = signal<'existing' | 'new'>('existing');
  readonly available = signal(true);
  readonly challengeTabOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'existing', label: this.i18n.t('entityEditor.challengeTabs.existing') },
      { value: 'new', label: this.i18n.t('entityEditor.challengeTabs.new') },
    ];
  });

  setChallengeTab(value: string): void {
    if (value === 'existing' || value === 'new') this.challengeTab.set(value);
  }

  private lastHandledChallengeId = '';
  private userEditedName = false;

  constructor() {
    effect(() => {
      const options = this.difficultyOptionsInput();
      // PAR-01 may not offer the base «medium»: a new node starts on a valid key.
      if (options.length > 0 && !options.some(option => option.key === this.difficulty())) {
        const fallback = options.find(option => option.key === 'medium') ?? options[0];
        untracked(() => this.difficulty.set(fallback.key));
      }
    });
    effect(() => {
      const draft = this.initialDraft();
      if (draft) untracked(() => this.restoreDraft(draft));
    });
    effect(() => {
      if (!this.isChallenge()) return;
      const id = this.challengeId().trim();
      if (!id) {
        this.lastHandledChallengeId = '';
        this.userEditedName = false;
        return;
      }
      const selectedTitle = this.selectedChallengeTitle();
      const normalizedTitle = selectedTitle ? selectedTitle.trim().slice(0, NAME_MAX) : '';

      if (id !== this.lastHandledChallengeId) {
        this.lastHandledChallengeId = id;
        if (normalizedTitle) {
          this.userEditedName = false;
          untracked(() => this.name.set(normalizedTitle));
        }
      } else if (!this.userEditedName && !this.name().trim() && normalizedTitle) {
        untracked(() => this.name.set(normalizedTitle));
      }
    });
  }

  onNameInput(value: string): void {
    this.userEditedName = true;
    this.name.set(value);
  }

  /** Authoring is a separate action: changing the source never creates or saves a node. */
  requestNewChallenge(): void {
    if (
      !this.isChallenge() ||
      !this.canCreateChallenge() ||
      this.challengeAuthoring() ||
      this.saving() ||
      !this.sectionId()
    )
      return;
    const prerequisiteId = this.contextPrerequisiteId();
    const prerequisiteKind = this.contextPrerequisiteKind();
    const kept =
      prerequisiteId &&
      (prerequisiteKind === 'section'
        ? this.initialSectionRequired()
        : draftLeafIds(this.prerequisiteDraft()).includes(prerequisiteId));
    this.createChallenge.emit({
      ...(kept ? { prerequisiteId, prerequisiteKind } : {}),
      sectionId: this.sectionId(),
      nodeType: this.nodeType(),
      position: this.position(),
      name: this.name(),
      description: this.description(),
      contentId: this.contentId(),
      challengeId: this.challengeId(),
      difficulty: this.difficulty(),
      isMandatory: this.isMandatory(),
      livesPolicy: this.livesPolicy(),
      usesAi: this.usesAi(),
      available: this.available(),
      availableFromField: this.availableFromField(),
      availableUntilField: this.availableUntilField(),
      allowedRetriesField: this.allowedRetriesField(),
      timeLimitField: this.timeLimitField(),
      ruleIds: [...this.ruleIds()],
      ruleMode: this.ruleMode(),
    });
  }

  private restoreDraft(draft: NodeWizardDraft): void {
    this.kind.set('node');
    this.sectionId.set(draft.sectionId);
    this.nodeType.set(draft.nodeType);
    this.position.set(draft.position);
    this.name.set(draft.name);
    this.userEditedName = !!draft.name.trim();
    this.description.set(draft.description);
    this.contentId.set(draft.contentId);
    this.challengeId.set(draft.challengeId);
    this.lastHandledChallengeId = draft.challengeId;
    this.difficulty.set(toNodeDifficulty(draft.difficulty));
    this.isMandatory.set(draft.isMandatory);
    this.livesPolicy.set(draft.livesPolicy === 'RECOVERY' ? 'RECOVERY' : 'STANDARD');
    this.usesAi.set(draft.usesAi ?? null);
    this.available.set(draft.available);
    this.availableFromField.set(draft.availableFromField);
    this.availableUntilField.set(draft.availableUntilField);
    this.allowedRetriesField.set(draft.allowedRetriesField);
    this.timeLimitField.set(draft.timeLimitField);
    this.ruleIds.set([...draft.ruleIds]);
    this.ruleMode.set(draft.ruleMode);
    if (draft.prerequisiteId && (draft.prerequisiteKind ?? 'node') === 'node') {
      this.editedPrerequisites.set({
        ...emptyRequirementDraft(),
        operands: [requirementLeaf(draft.prerequisiteId)],
      });
    }
    this.challengeTab.set('existing');
    this.activeStep.set('detail');
  }

  /** Motor challenges of both modalities a challenge node can link to (HU-47). */
  readonly challengePool = input<ChallengePoolCatalog>(emptyChallengePoolCatalog());

  /** Files and links of a unit, read from Courses: a reading node links to one of them (T-04.3). */
  readonly materialsOf = input<(sectionId: string) => MaterialChoices>(() => ({
    status: 'unmatched',
    materials: [],
  }));

  /**
   * Relations of the roadmap, so the shared policy sees the same dependencies as the other
   * prerequisite editors (cycle check).
   */
  readonly connections = input<readonly Connection[]>([]);

  /** Whether the course has the platform AI on; with it off, the new node cannot use the AI. */
  readonly aiEnabled = input(true);
  /** Effective PAR-01 options of the cohort. */
  readonly difficultyOptionsInput = input<readonly DifficultyOption[]>([
    { key: 'easy', xp: 100 },
    { key: 'medium', xp: 250 },
    { key: 'hard', xp: 500 },
  ]);
  /** PAR-13 retry ceiling of the cohort, or null when unknown. */
  readonly maxRetries = input<number | null>(null);
  /** PAR-20 default for an exam, already in minutes. */
  readonly defaultExamTimeLimitMinutes = input<number | null>(null);

  /** Node ready to save, with its unit. */
  readonly completed = output<NodeWizardResult>();

  /** Unit (section) ready to save, when the assistant creates a unit instead of a node. */
  readonly sectionCompleted = output<SectionWizardResult>();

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

  private readonly activeStep = signal<NodeWizardStepId>('kind');
  readonly activeStepId = this.activeStep.asReadonly();
  protected readonly activeIndex = computed(() =>
    this.steps().findIndex(s => s.id === this.activeStep()),
  );

  /** What the assistant creates: a node of a unit, or a whole unit (section). */
  readonly kind = signal<WizardKind>('node');
  readonly isSubsection = signal(false);
  readonly subsectionCompleted = output<{ parentId: string; name: string }>();
  protected readonly localDateTimeToIso = localDateTimeToIso;
  protected readonly countOf = countOf;
  /** Unit form (when `kind` is 'section'): name, description, biome, order and its unit rules. */
  readonly newSectionName = signal('');
  readonly newSectionDescription = signal('');
  readonly sectionBiome = signal<Biome>('Forest');
  readonly sectionXp = signal(0);
  /** Where the unit goes in the course: `__start`, the id of the unit to follow, or `__end`. */
  readonly sectionPosition = signal<string>('__end');
  /** Unit rules: what has to be completed before, and whether all or any. */
  readonly ruleIds = signal<string[]>([]);
  readonly ruleMode = signal<PrerequisiteMode>('AND');

  readonly sectionId = signal('');
  readonly nodeType = signal<NodeType>('theory');
  /** Insertion position inside the unit: `__start`, `__end` or the id of the node to follow. */
  readonly position = signal<string>('__end');
  /** Name students see on the roadmap node; challenge nodes use the Motor title. */
  readonly name = signal('');
  readonly description = signal('');
  readonly contentId = signal('');
  readonly challengeId = signal('');
  readonly nameHint = computed(() => {
    this.i18n.lang();
    if (this.isChallenge() && !!this.challengeId().trim()) {
      return this.i18n.t('entityEditor.linkedChallengeNameHint');
    }
    return this.i18n.t('entityEditor.nodeNameHint');
  });
  readonly difficulty = signal<Difficulty>('MEDIUM');
  readonly isMandatory = signal(true);
  /** Lives of a challenge node: consumed per attempt or recovered. Never the LLM. */
  readonly livesPolicy = signal<'STANDARD' | 'RECOVERY'>('STANDARD');
  /**
   * Whether the new node uses the platform AI: `null` is the untouched default and means the node
   * sets no override, so the challenge's own setting decides. `create()` forces `null` while the
   * course has the AI disabled, so such a course cannot pin the node off for good.
   */
  readonly usesAi = signal<boolean | null>(null);
  /**
   * Availability window and challenge limits, as the node editor asks them (T-41.2). A new node is
   * available from today; emptying the field leaves it without a start bound.
   */
  readonly availableFromField = signal(dateTimeFieldValue());
  readonly availableUntilField = signal(dateTimeFieldValue(undefined, 7));
  readonly allowedRetriesField = signal('');
  readonly timeLimitField = signal('');

  /** A node cannot close before it opens. */
  readonly windowError = computed(() => {
    const from = localDateTimeToIso(this.availableFromField());
    const until = localDateTimeToIso(this.availableUntilField());
    if (!windowClosesBeforeItOpens(from, until)) return '';
    this.i18n.lang();
    return this.i18n.t('entityEditor.windowOrder');
  });
  readonly retriesError = computed(() => {
    const invalid = this.countError(this.allowedRetriesField());
    if (invalid) return invalid;
    const max = this.maxRetries();
    const typed = countOf(this.allowedRetriesField());
    if (max !== null && typed != null && typed > max) {
      this.i18n.lang();
      return this.i18n.t('entityEditor.retriesMax', { max });
    }
    return '';
  });
  readonly timeLimitError = computed(() => {
    const invalid = this.countError(this.timeLimitField());
    if (invalid) return invalid;
    if (this.nodeType() === 'boss') {
      const minutes = countOf(this.timeLimitField());
      if (minutes === null || minutes <= 0) {
        this.i18n.lang();
        return this.i18n.t('entityEditor.examTimeRequired');
      }
    }
    return '';
  });

  private countError(value: string): string {
    if (!countIsInvalid(value)) return '';
    this.i18n.lang();
    return this.i18n.t('entityEditor.countInvalid');
  }

  /** Steps of the chosen kind; detail/review stay locked without a valid unit. */
  readonly steps = computed<WizardStep[]>(() => {
    this.i18n.lang();
    return STEP_ORDER[this.kind()].map(id => ({
      id,
      label: this.i18n.t(STEP_LABEL[id]),
      locked:
        (id === 'detail' || id === 'prerequisites' || id === 'review') && !this.canLeaveSection(),
    }));
  });

  /** Options of the first step: create a node or a unit. */
  readonly kindOptions = computed(() => {
    this.i18n.lang();
    const nodeOptions = CREATABLE_NODE_TYPES.map(type => ({
      value: type,
      title: this.i18n.t(TYPE_LABEL[type]),
      description: this.i18n.t(TYPE_DESCRIPTION[type]),
      icon: 'book' as const,
    }));
    return [
      ...nodeOptions,
      ...(this.presentation() === 'inline' && this.sections().length
        ? [
            {
              value: 'subsection',
              title: this.i18n.t('nodeWizard.kind.subsection'),
              icon: 'folder' as const,
            },
          ]
        : []),
      ...(this.allowSectionCreation()
        ? [
            {
              value: 'section',
              title: this.i18n.t('nodeWizard.kind.section'),
              icon: 'folder' as const,
            },
          ]
        : []),
    ];
  });

  /** String bridge of the kind radio with the union. */
  get kindValue(): string {
    return this.isSubsection()
      ? 'subsection'
      : this.kind() === 'section'
        ? 'section'
        : this.nodeType();
  }
  set kindValue(value: string | undefined) {
    this.isSubsection.set(value === 'subsection');
    if (value === 'section' || value === 'subsection') this.kind.set('section');
    else if (isCreatableNodeType(value)) {
      this.kind.set('node');
      this.nodeType.set(value);
    }
  }

  advanceFromKind(): void {
    if (this.isSubsection()) this.activeStep.set(this.sectionId() ? 'sectionForm' : 'section');
    else if (this.kind() === 'section') this.activeStep.set('sectionForm');
    else this.activeStep.set(this.sectionId() ? 'detail' : 'section');
  }

  advanceFromLocation(): void {
    this.activeStep.set(this.isSubsection() ? 'sectionForm' : 'detail');
  }

  readonly editorInitialRuleIds = computed(() =>
    ruleLeavesTyped(this.initialDraft()?.rule ?? this.prerequisiteRule(), 'node').map(
      leaf => leaf.id,
    ),
  );

  readonly editorRuleOptions = computed(() =>
    prerequisiteOptionsForNewNode(this.sections(), this.connections(), this.sectionId()),
  );

  saveEditorResult(result: EditorResult): void {
    if (this.saving()) return;
    this.completed.emit(
      nodeResultFromEditor(
        result,
        this.sectionId(),
        this.effectivePosition(),
        this.prerequisiteRule(),
      ),
    );
  }

  authorEditorChallenge(result: EditorResult): void {
    if (!this.canCreateChallenge() || this.challengeAuthoring() || this.saving()) return;
    this.createChallenge.emit({
      sectionId: this.sectionId(),
      nodeType: result.nodeType ?? this.nodeType(),
      position: this.effectivePosition(),
      name: result.title,
      description: result.description,
      contentId: result.contentId ?? '',
      challengeId: result.challengeId ?? '',
      difficulty: result.difficulty ?? 'MEDIUM',
      isMandatory: result.isMandatory ?? true,
      livesPolicy: result.livesPolicy ?? 'STANDARD',
      usesAi: result.usesAi ?? null,
      aiRoles: result.aiRoles,
      available: result.available ?? true,
      availableFromField: isoToLocalDateTime(result.availableFrom),
      availableUntilField: isoToLocalDateTime(result.availableUntil),
      allowedRetriesField: result.allowedRetries == null ? '' : String(result.allowedRetries),
      timeLimitField: result.timeLimitMinutes == null ? '' : String(result.timeLimitMinutes),
      iconKey: result.iconKey,
      allowedItemEffects: result.allowedItemEffects,
      ruleIds: result.ruleIds ?? [],
      ruleMode: result.ruleMode ?? 'AND',
      rule: result.rule,
      ...(this.contextPrerequisiteId()
        ? {
            prerequisiteId: this.contextPrerequisiteId(),
            prerequisiteKind: this.contextPrerequisiteKind(),
          }
        : {}),
    });
  }

  /** Biomes the new unit can choose, with their icon. */
  readonly biomeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (Object.keys(BIOME_LABEL) as Biome[]).map(biome => ({
      value: biome,
      label: this.i18n.t(BIOME_LABEL[biome].label),
    }));
  });

  get sectionBiomeValue(): string {
    return this.sectionBiome();
  }
  set sectionBiomeValue(value: string) {
    if (value in BIOME_LABEL) this.sectionBiome.set(value as Biome);
  }

  get sectionXpValue(): string {
    return String(this.sectionXp());
  }
  set sectionXpValue(value: string) {
    this.sectionXp.set(Math.max(0, Math.floor(Number(value) || 0)));
  }

  /** Where the new unit goes in the course: start, after an existing unit, or the end. */
  readonly sectionPositionOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const units = this.sections();
    const last = units.at(-1);
    // "After the last unit" is the end of the course: offered once, as the end
    return [
      { value: '__start', label: this.i18n.t('nodeWizard.sectionPositionStart') },
      ...units.slice(0, -1).map(section => ({
        value: section.id,
        label: this.i18n.t('nodeWizard.sectionPositionAfter', { name: section.name }),
      })),
      ...(last
        ? [
            {
              value: '__end',
              label: this.i18n.t('nodeWizard.sectionPositionEnd', { name: last.name }),
            },
          ]
        : []),
    ];
  });

  /** String bridge of the position selector with the position key. */
  get sectionPositionValue(): string {
    return this.sectionPosition();
  }
  set sectionPositionValue(value: string | undefined) {
    if (value) this.sectionPosition.set(value);
  }

  /** Units the new one can require as prerequisites (all existing units of the course). */
  readonly sectionRuleCandidates = computed<RuleCandidate[]>(() => {
    this.i18n.lang();
    return this.sections().map(section => ({
      id: section.id,
      name: section.name,
      blocked: false,
    }));
  });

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

  /** Whether a candidate is ticked as a prerequisite of the new unit. */
  ruleSelected(id: string): boolean {
    return this.ruleIds().includes(id);
  }

  /** Ticks or unticks a prerequisite candidate. */
  toggleRule(id: string, checked: boolean): void {
    const current = this.ruleIds();
    this.ruleIds.set(checked ? [...new Set([...current, id])] : current.filter(x => x !== id));
  }

  readonly sectionNameError = computed(() => {
    const length = this.newSectionName().trim().length;
    if (length === 0) return '';
    this.i18n.lang();
    return length < NAME_MIN || length > NAME_MAX
      ? this.i18n.t('nodeWizard.nameRange', { min: NAME_MIN, max: NAME_MAX })
      : '';
  });

  readonly canCreateSection = computed(() => {
    const length = this.newSectionName().trim().length;
    return length >= NAME_MIN && length <= NAME_MAX;
  });

  readonly places = computed(() => {
    const flatten = (
      sections: readonly Section[],
      depth: number,
    ): { section: Section; depth: number; nodeCount: number }[] =>
      sections.flatMap(section => [
        {
          section,
          depth,
          nodeCount: withSubsections([section]).reduce(
            (count, item) => count + insertionNodesOf(item).length,
            0,
          ),
        },
        ...flatten(section.subsections ?? [], depth + 1),
      ]);
    return flatten(this.sections(), 0);
  });

  readonly sectionOptions = computed(() =>
    withSubsections(this.sections()).map(s => ({ value: s.id, label: s.name })),
  );

  readonly sectionName = computed(
    () => withSubsections(this.sections()).find(s => s.id === this.sectionId())?.name ?? '—',
  );

  /** Positions the assistant offers: start, after each existing node, or the end of the unit. */
  readonly positionOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const nodes = this.unitNodes();
    const last = nodes.at(-1);
    // "After the last node" is the end of the unit: offered once, as the end
    return [
      { value: '__start', label: this.i18n.t('nodeWizard.positionStart') },
      ...nodes.slice(0, -1).map(node => ({
        value: node.id,
        label: this.i18n.t('nodeWizard.positionAfter', { name: node.name }),
      })),
      ...(last
        ? [{ value: '__end', label: this.i18n.t('nodeWizard.positionEnd', { name: last.name }) }]
        : []),
    ];
  });

  /** Nodes already in the chosen unit, in the order the student walks them. */
  readonly unitNodes = computed(() =>
    insertionNodesOf(withSubsections(this.sections()).find(s => s.id === this.sectionId())),
  );

  /**
   * Chosen place inside the unit. A node of another unit (the teacher changed the unit after
   * choosing) is not a place here: the node goes last.
   */
  readonly effectivePosition = computed(() =>
    this.positionOptions().some(option => option.value === this.position())
      ? this.position()
      : '__end',
  );

  /** The chosen place in words, for the review step. */
  readonly positionLabel = computed(() => {
    this.i18n.lang();
    if (this.unitNodes().length === 0) return this.i18n.t('nodeWizard.positionFirstNode');
    const position = this.effectivePosition();
    return this.positionOptions().find(option => option.value === position)?.label ?? '';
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
    if (isCreatableNodeType(value)) {
      // A challenge belongs to one modality: changing the type drops the chosen one (HU-47).
      if (value !== this.nodeType()) this.challengeId.set('');
      this.nodeType.set(value);
      if (value === 'boss') {
        this.livesPolicy.set('STANDARD');
        if (!this.timeLimitField().trim() && this.defaultExamTimeLimitMinutes()) {
          this.timeLimitField.set(String(this.defaultExamTimeLimitMinutes()));
        }
      }
    }
  }

  readonly isTheory = computed(() => this.nodeType() === 'theory');
  readonly isChallenge = computed(() => !this.isTheory());

  readonly theorySource = signal<'existing' | 'upload'>('existing');

  private readonly selectUploadedContent = effect(() => {
    const content = this.uploadedContent();
    if (!content) return;
    const wrongSection =
      this.requireLinkedCourseSection() &&
      content.courseSectionId !== this.effectiveCourseSectionId();
    untracked(() => {
      if (wrongSection) {
        if (this.contentId() === content.id) this.contentId.set('');
        return;
      }
      this.contentId.set(content.id);
      if (!this.name().trim()) this.name.set(content.title);
    });
  });

  readonly effectiveCourseSectionId = computed(() => {
    if (!this.requireLinkedCourseSection()) return this.courseSectionId() || this.sectionId();
    const find = (sections: readonly Section[]): string => {
      for (const section of sections) {
        if (section.id === this.sectionId()) return section.courseSectionId ?? '';
        const nested = find(section.subsections ?? []);
        if (nested) return nested;
      }
      return '';
    };
    return find(this.sections());
  });
  readonly canUploadDirectly = computed(
    () => !!this.courseCohortId() && !!this.effectiveCourseSectionId(),
  );

  readonly theorySourceOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'existing', label: this.i18n.t('nodeWizard.theorySourceExisting') },
      { value: 'upload', label: this.i18n.t('nodeWizard.theorySourceUpload') },
    ];
  });

  onTheorySourceChange(value: string): void {
    this.theorySource.set(value as 'existing' | 'upload');
  }

  onContentUploadRequested(draft: CourseContentDraft): void {
    const courseSectionId = this.effectiveCourseSectionId();
    if (!this.canUploadDirectly() || !courseSectionId) return;
    this.contentUploadRequested.emit({ draft, courseSectionId });
  }

  /** Files and links of the chosen unit, as read from Courses (a reading node links to one). */
  readonly materials = computed(() => this.materialsOf()(this.sectionId()));

  /** Options of the material selector: none, the unit's files/links, and a missing linked one. */
  readonly materialOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    // A reading node always has its material: there is no "no material" option
    const options: GenericSelectOption[] = this.materials().materials.map(m => ({
      value: m.contentId,
      label: m.title,
    }));
    const current = this.contentId();
    if (current && !options.some(option => option.value === current)) {
      options.push({
        value: current,
        label: this.uploadedContent()?.title ?? this.i18n.t('entityEditor.materialMissing'),
      });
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
    const uploaded = this.uploadedContent();
    if (uploaded?.id === current) return uploaded.title;
    return (
      this.materials().materials.find(m => m.contentId === current)?.title ??
      this.i18n.t('entityEditor.materialMissing')
    );
  });

  readonly nameError = computed(() => {
    const length = this.name().trim().length;
    if (length === 0) return '';
    this.i18n.lang();
    if (length < NODE_NAME_MIN || length > NAME_MAX)
      return this.i18n.t('nodeWizard.nameRange', { min: NODE_NAME_MIN, max: NAME_MAX });
    return '';
  });

  /** A reading node needs its material: there are no nodes without content. */
  readonly hasMaterial = computed(
    () =>
      (this.materials().status === 'ready' && this.contentId() !== '') ||
      (this.uploadedContent()?.id === this.contentId() && this.contentId() !== ''),
  );

  /** Says the material is missing once the unit's files are listed and none is chosen. */
  readonly materialError = computed(() => {
    this.i18n.lang();
    if (this.materials().materials.length === 0 || this.contentId()) return '';
    return this.i18n.t('entityEditor.materialRequired');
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
    if (this.nodeType() === 'boss') {
      const { PRACTICAL, THEORETICAL } = this.challengePool();
      if (PRACTICAL.status === 'loading' || THEORETICAL.status === 'loading') {
        return { status: 'loading', challenges: [] };
      }
      const challenges = [...THEORETICAL.challenges, ...PRACTICAL.challenges];
      if (challenges.length) return { status: 'ready', challenges };
      return {
        status: PRACTICAL.status === 'error' || THEORETICAL.status === 'error' ? 'error' : 'empty',
        challenges,
      };
    }
    const type = this.challengePoolType();
    return type ? this.challengePool()[type] : { status: 'empty', challenges: [] };
  });

  /**
   * What the hidden live line reads when the pool of the detail step fails or comes back empty.
   * The line is always in the wizard, so the change is announced; the callouts are not live
   * regions themselves (RM-07), since they are created already filled.
   */
  readonly poolNotice = computed(() => {
    this.i18n.lang();
    if (this.activeStepId() !== 'detail' || this.isTheory()) return '';
    switch (this.challengePoolChoices().status) {
      case 'error':
        return `${this.i18n.t('challengePool.errorTitle')} ${this.i18n.t('challengePool.errorRetry')}`;
      case 'empty':
        return `${this.i18n.t('challengePool.emptyTitle')} ${this.i18n.t('challengePool.emptyBody')}`;
      default:
        return '';
    }
  });

  /** Options of the challenge selector: the challenges of the current modality (HU-47). */
  readonly challengeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return this.challengePoolChoices().challenges.map(challenge => ({
      value: challenge.challengeId,
      label: challenge.title || this.i18n.t('challengePool.untitled'),
    }));
  });

  /** Motor title, including a hand-back draft not yet represented in the pool. */
  readonly selectedChallengeTitle = computed(() => {
    const id = this.challengeId();
    const selected = this.challengePoolChoices().challenges.find(
      challenge => challenge.challengeId === id,
    );
    if (selected?.title?.trim()) return selected.title;
    const draft = this.initialDraft();
    return id && draft?.challengeId === id ? draft.name.trim() : '';
  });

  /** Title of the chosen challenge, for the review step. */
  readonly challengeTitle = computed(() => {
    this.i18n.lang();
    const title = this.selectedChallengeTitle();
    if (title) return title;
    return (
      this.challengeOptions().find(option => option.value === this.challengeId())?.label ??
      this.i18n.t('challengePool.currentMissing')
    );
  });

  readonly difficultyOptions = computed(() => {
    this.i18n.lang();
    return this.difficultyOptionsInput().map(option => ({
      value: option.key,
      label: this.i18n.t('nodeWizard.difficultyOption', {
        label: this.difficultyLabel(option.key),
        xp: option.xp,
      }),
    }));
  });

  /** Label of a PAR-01 key: base keys share the challenge labels, custom ones read as saved. */
  difficultyLabel(key: string): string {
    const normalized =
      key === 'BASIC' ? 'easy' : key === 'MEDIUM' ? 'medium' : key === 'ADVANCED' ? 'hard' : key;
    const base: readonly string[] = BASE_DIFFICULTIES;
    if (base.includes(normalized)) {
      const challengeKey =
        normalized === 'easy' ? 'BASIC' : normalized === 'hard' ? 'ADVANCED' : 'MEDIUM';
      return this.i18n.t(`teacherCatalog.difficulties.${challengeKey}`);
    }
    return key.replace(/[_-]+/g, ' ').replace(/\b\p{L}/gu, letter => letter.toUpperCase());
  }

  get difficultyValue(): string {
    return this.difficulty();
  }
  set difficultyValue(value: string | undefined) {
    if (value && this.difficultyOptionsInput().some(option => option.key === value)) {
      this.difficulty.set(value);
    }
  }

  readonly xpPreview = computed(() => {
    const option = this.difficultyOptionsInput().find(entry => entry.key === this.difficulty());
    return option?.xp ?? FALLBACK_XP_BY_DIFFICULTY[this.difficulty()] ?? 0;
  });

  /** Lives choices of a challenge node; the kit renders them as two exclusive pressed buttons. */
  readonly livesOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'STANDARD', label: this.i18n.t('entityEditor.lives.consume') },
      { value: 'RECOVERY', label: this.i18n.t('entityEditor.lives.recovery') },
    ];
  });

  /** Whether the course allows the AI: with it off the switch is locked and off. */
  readonly aiAllowed = computed(() => this.aiEnabled());

  /** Why the AI switch is where it is: the course forbids it, or what it does for the node. */
  readonly usesAiHint = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      this.aiAllowed() ? 'entityEditor.usesAiHint' : 'entityEditor.usesAiDisabledHint',
    );
  });

  /** Two-way bridge of the lives control with the union it keeps. */
  get livesPolicyValue(): string {
    return this.livesPolicy();
  }
  set livesPolicyValue(value: string) {
    if (value === 'STANDARD' || value === 'RECOVERY') this.livesPolicy.set(value);
  }

  readonly canLeaveSection = computed(
    () => this.sections().length === 0 || this.sectionId() !== '',
  );

  readonly canLeaveDetail = computed(
    () =>
      this.name().trim().length >= NODE_NAME_MIN &&
      this.name().trim().length <= NAME_MAX &&
      !this.windowError() &&
      !this.retriesError() &&
      !this.timeLimitError() &&
      (this.isChallenge()
        ? this.challengeTab() === 'existing' && this.challengeId().trim() !== ''
        : this.hasMaterial()),
  );

  // -------------------------------------------------------------------------------------------
  // «Prerrequisitos»: the rule of the node being created, with the shared policy.
  // -------------------------------------------------------------------------------------------

  /** Name of the new node as typed, or a neutral one while it has none. */
  readonly newNodeName = computed(() => {
    this.i18n.lang();
    return this.name().trim() || this.i18n.t('nodeWizard.prerequisites.newNode');
  });

  /**
   * The course with the new node placed where it goes, so `requirementCanvasOf` and the shared
   * policy judge every candidate exactly as they would for a saved node. `null` without a unit.
   */
  readonly prerequisiteCanvas = computed<RequirementCanvas | null>(() => {
    const sectionId = this.sectionId();
    if (!sectionId) return null;
    const stand: Activity = {
      id: NEW_NODE_ID,
      name: this.newNodeName(),
      type: this.nodeType(),
      isMandatory: this.isMandatory(),
      positionX: 0,
      positionY: 0,
    };
    const position = this.effectivePosition();
    const place = (activities: Activity[]): Activity[] => {
      const editable = activities.filter(isEditableActivity);
      let index: number;
      if (position === '__start' && editable.length > 0) {
        index = activities.indexOf(editable[0]);
      } else if (position !== '__start' && position !== '__end') {
        index = activities.findIndex(activity => activity.id === position) + 1;
      } else {
        const last = editable.at(-1);
        index = last
          ? activities.indexOf(last) + 1
          : activities.filter(activity => activity.boundary === 'start').length;
      }
      return [...activities.slice(0, index), stand, ...activities.slice(index)];
    };
    const placeInSection = (items: readonly Section[]): Section[] =>
      items.map(section => ({
        ...section,
        activities: section.id === sectionId ? place(section.activities) : section.activities,
        subsections: placeInSection(section.subsections ?? []),
      }));
    const sections = placeInSection(this.sections());
    return requirementCanvasOf(sections, 'node', NEW_NODE_ID, this.connections());
  });

  private readonly prerequisiteVerdictOf = computed(() => {
    const canvas = this.prerequisiteCanvas();
    return canvas ? canvasVerdictOf(canvas, 'node') : undefined;
  });

  /**
   * The rule the step starts from while the teacher has not touched it: the node before the new
   * one, as the unit order would chain it, when the policy allows it; otherwise nothing.
   */
  private readonly defaultPrerequisiteDraft = computed<RequirementDraft>(() => {
    const nodes = this.unitNodes();
    const position = this.effectivePosition();
    const previous =
      position === '__start'
        ? undefined
        : position === '__end'
          ? nodes.at(-1)
          : nodes.find(node => node.id === position);
    const verdictOf = this.prerequisiteVerdictOf();
    if (!previous || !verdictOf?.(previous.id).allowed) return emptyRequirementDraft();
    return { ...emptyRequirementDraft(), operands: [requirementLeaf(previous.id)] };
  });

  /** What the teacher built; `null` while the step still shows the default. */
  private readonly editedPrerequisites = signal<RequirementDraft | null>(null);
  readonly prerequisiteDraft = computed(
    () => this.editedPrerequisites() ?? this.defaultPrerequisiteDraft(),
  );

  /** Two-way bridge of the step with the draft: any edit makes it the teacher's own. */
  get prerequisiteDraftValue(): RequirementDraft {
    return this.prerequisiteDraft();
  }
  set prerequisiteDraftValue(draft: RequirementDraft) {
    this.editedPrerequisites.set(draft);
  }

  private readonly initialSectionVerdict = computed(() => {
    const prerequisite = this.contextPrerequisiteId();
    const sectionId = this.sectionId();
    if (
      !this.initialSectionRequired() ||
      this.contextPrerequisiteKind() !== 'section' ||
      !prerequisite ||
      !sectionId
    )
      return null;
    const insert = (sections: readonly Section[]): Section[] =>
      sections.map(section => ({
        ...section,
        activities:
          section.id === sectionId
            ? [
                ...section.activities,
                {
                  id: NEW_NODE_ID,
                  name: this.newNodeName(),
                  type: this.nodeType(),
                  isMandatory: this.isMandatory(),
                  positionX: 0,
                  positionY: 0,
                },
              ]
            : section.activities,
        subsections: insert(section.subsections ?? []),
      }));
    return prerequisitePolicy(insert(this.sections()), this.connections())(
      { id: NEW_NODE_ID, kind: 'node' },
      { id: prerequisite, kind: 'section' },
    );
  });

  /** Why the rule cannot be saved yet, in words; empty when it can. */
  readonly prerequisitesBlocked = computed(() => {
    this.i18n.lang();
    const draft = this.prerequisiteDraft();
    if (this.initialSectionVerdict() && !this.initialSectionVerdict()?.allowed)
      return this.i18n.t('requirementsPicker.invalidBlock');
    if (invalidMinXpGroupIds(draft).length > 0) return this.i18n.t('requirementsPicker.xpInvalid');
    const verdictOf = this.prerequisiteVerdictOf();
    if (verdictOf && invalidDraftLeafIds(draft, verdictOf).length > 0) {
      return this.i18n.t('requirementsPicker.invalidBlock');
    }
    return '';
  });

  /** The rule as the backend receives it: nested groups kept, leaves in course order. */
  readonly prerequisiteRule = computed<RuleGroup>(() => {
    const canvas = this.prerequisiteCanvas();
    const order = new Map(
      canvas ? requirementItemsOf(canvas).map(item => [item.id, item.index]) : [],
    );
    const rule = draftToRule(this.prerequisiteDraft(), id => order.get(id) ?? 0);
    const prerequisite = this.contextPrerequisiteId();
    return this.initialSectionRequired() &&
      this.contextPrerequisiteKind() === 'section' &&
      prerequisite
      ? {
          ...rule,
          operands: [...rule.operands, { elementId: prerequisite, elementType: 'SECTION' }],
        }
      : rule;
  });

  /** «Se desbloquea con», for the review step. */
  readonly prerequisiteSummary = computed(() => {
    this.i18n.lang();
    const canvas = this.prerequisiteCanvas();
    const names = new Map(
      canvas ? requirementItemsOf(canvas).map(item => [item.id, item.name]) : [],
    );
    const summary = requirementSummary(this.prerequisiteDraft(), id => names.get(id) ?? id, {
      and: this.i18n.t('rulesWizard.group.and'),
      or: this.i18n.t('rulesWizard.group.or'),
      xp: minXp => this.i18n.t('graphEditor.rule.xpAtLeast', { xp: minXp }),
    });
    if (this.contextPrerequisiteKind() !== 'section' || !this.contextPrerequisiteId())
      return summary;
    const section = withSubsections(this.sections()).find(
      item => item.id === this.contextPrerequisiteId(),
    );
    return [summary, section?.name ?? this.contextPrerequisiteId()]
      .filter(Boolean)
      .join(` ${this.i18n.t('rulesWizard.group.and')} `);
  });

  readonly canCreate = computed(
    () =>
      !this.challengeAuthoring() &&
      this.canLeaveSection() &&
      this.canLeaveDetail() &&
      !this.prerequisitesBlocked(),
  );

  ngOnInit(): void {
    if (!this.initialDraft() && this.initialSectionId())
      this.sectionId.set(this.initialSectionId());
    const initialKind = this.initialKind();
    if (initialKind && !this.initialDraft()) {
      this.kindValue = initialKind;
      this.advanceFromKind();
    }
    const prerequisite = this.contextPrerequisiteId();
    if (prerequisite && this.contextPrerequisiteKind() === 'node' && !this.initialDraft()) {
      this.editedPrerequisites.set({
        ...emptyRequirementDraft(),
        operands: [requirementLeaf(prerequisite)],
      });
    }
    // A restored draft is the teacher's work: closing asks. Otherwise the defaults settle first (the
    // difficulty effect turns «MEDIUM» into a key PAR-01 offers), so the baseline waits for the
    // first render; taken here, an untouched assistant would read as changed.
    if (this.initialDraft()) this.baseline.set('');
    else afterNextRender(() => this.baseline.set(this.fingerprint()), { injector: this.injector });
  }

  private readonly injector = inject(Injector);
  /** What the assistant held once its defaults settled; null until then, '' with a draft. */
  private readonly baseline = signal<string | null>(null);
  /** Something was chosen or typed: closing the assistant asks before discarding it. */
  readonly dirty = computed(() => {
    const baseline = this.baseline();
    return baseline !== null && baseline !== this.fingerprint();
  });
  readonly discardConfirmationOpen = signal(false);

  /** X, Escape, the backdrop: with something chosen or typed it asks first; while saving it waits. */
  requestCancel(): void {
    if (this.saving()) return;
    if (this.dirty()) {
      this.discardConfirmationOpen.set(true);
      return;
    }
    this.cancelled.emit();
  }

  confirmDiscard(): void {
    this.discardConfirmationOpen.set(false);
    this.cancelled.emit();
  }

  /** The node or unit as far as it was filled in; the unit it goes to is not a choice of its own. */
  private fingerprint(): string {
    return JSON.stringify([
      this.kind(),
      this.nodeType(),
      this.position(),
      this.name(),
      this.description(),
      this.contentId(),
      this.challengeId(),
      this.difficulty(),
      this.isMandatory(),
      this.livesPolicy(),
      this.usesAi(),
      this.available(),
      this.availableFromField(),
      this.availableUntilField(),
      this.allowedRetriesField(),
      this.timeLimitField(),
      this.ruleIds(),
      this.ruleMode(),
      this.editedPrerequisites(),
      this.newSectionName(),
      this.newSectionDescription(),
      this.sectionBiome(),
      this.sectionXp(),
      this.sectionPosition(),
    ]);
  }

  /** Click on a stepper step: only backwards or to unlocked steps. */
  onStepClick(index: number): void {
    const step = this.steps()[index];
    if (!step) return;
    if (index <= this.activeIndex()) {
      this.activeStep.set(step.id);
      return;
    }
    if (step.id === 'kind' || step.id === 'type' || step.id === 'sectionForm') {
      this.activeStep.set(step.id);
    }
    if (step.id === 'detail' && this.canLeaveSection()) this.activeStep.set(step.id);
    if (step.id === 'prerequisites' && this.canLeaveSection() && this.canLeaveDetail()) {
      this.activeStep.set(step.id);
    }
    if (step.id === 'review' && this.canCreate()) this.activeStep.set(step.id);
  }

  /** Advance following each step rules. */
  goToStep(step: NodeWizardStepId): void {
    if (step === 'kind' || step === 'type' || step === 'section' || step === 'sectionForm') {
      this.activeStep.set(step);
      return;
    }
    if (step === 'detail' && this.canLeaveSection()) this.activeStep.set(step);
    if (step === 'prerequisites' && this.canLeaveSection() && this.canLeaveDetail()) {
      this.activeStep.set(step);
    }
    if (step === 'review' && this.canCreate()) this.activeStep.set(step);
  }

  /** Emits the unit (section) to create, when the assistant is in section mode. */
  createSection(): void {
    if (!this.canCreateSection() || this.saving()) return;
    if (this.isSubsection()) {
      // TODO: subsection description, biome and rules depend on backend support (T-23).
      this.subsectionCompleted.emit({
        parentId: this.sectionId(),
        name: this.newSectionName().trim(),
      });
      return;
    }
    this.sectionCompleted.emit({
      section: {
        name: this.newSectionName().trim(),
        xpThreshold: this.sectionXp(),
        biome: this.sectionBiome(),
        description: this.newSectionDescription().trim() || undefined,
      },
      position: this.sectionPosition(),
      ruleIds: this.ruleIds(),
      ruleMode: this.ruleModeApplies() ? this.ruleMode() : 'AND',
    });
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
      available: this.available(),
      isMandatory: this.isMandatory(),
      description,
      difficulty: theory ? undefined : this.difficulty(),
      contentId: theory ? this.contentId() : undefined,
      challengeId: theory ? undefined : this.challengeId().trim() || undefined,
      livesPolicy: theory
        ? undefined
        : this.nodeType() === 'boss'
          ? 'STANDARD'
          : this.livesPolicy(),
      // The AI flag is saved on its own endpoint by the store; a course with the AI off leaves the
      // decision to the challenge (`null`) instead of pinning the node off for good. A theoretical
      // challenge sends no AI field: its correction is configured per open-answer question.
      ...(type === 'practical-challenge' || type === 'boss'
        ? { usesAi: this.aiAllowed() ? this.usesAi() : null }
        : {}),
      availableFrom: localDateTimeToIso(this.availableFromField()),
      availableUntil: localDateTimeToIso(this.availableUntilField()),
      // Retries and the time limit only make sense for a challenge: absent lets the Motor decide,
      // and an empty field is absent, never a zero or a "no change" placeholder.
      allowedRetries: theory ? undefined : (countOf(this.allowedRetriesField()) ?? undefined),
      timeLimitMinutes: theory ? undefined : (countOf(this.timeLimitField()) ?? undefined),
    };
    this.completed.emit({
      sectionId: this.sectionId(),
      node,
      position: this.effectivePosition(),
      rule: this.prerequisiteRule(),
    });
  }
}
