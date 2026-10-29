import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  ChangeDetectionStrategy,
  computed,
  effect,
  inject,
  input,
  OnInit,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericCheckbox,
  GenericDateTimeField,
  GenericInput,
  GenericListItem,
  GenericRadioList,
  GenericIcon,
  GenericIconButton,
  GenericDrawer,
  GenericRadioGroup,
  GenericSegmented,
  type GenericSegmentedOption,
  GenericSelect,
  type GenericSelectOption,
  GenericSpinner,
  GenericOptionCards,
  GenericSwitch,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import type { NodeWizardDraft } from '../../data-access/node-draft/node-draft.storage';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { ROADMAP_HELP_TOPICS } from '../../help-topics';
import {
  countIsInvalid,
  countOf,
  dateTimeFieldValue,
  localDateTimeToIso,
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
  isEditableActivity,
  withSubsections,
  XP_BY_DIFFICULTY,
} from '../../data-access/roadmap/roadmap.models';
import type { Biome } from '../../data-access/roadmap/biomes';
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
import { PrerequisitesStepComponent } from '../prerequisites-step/prerequisites-step.component';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { SectionContentUploaderComponent } from '../../../courses/ui/section-content-uploader/section-content-uploader.component';
import type {
  CourseContent,
  CourseContentDraft,
  SectionContentPublishRequest,
} from '../../../courses/data-access/course-content.models';
import {
  CREATABLE_NODE_TYPES,
  insertionNodesOf,
  isCreatableNodeType,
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
  node: ['kind', 'section', 'type', 'detail', 'prerequisites', 'review'],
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

const DIFFICULTIES: Difficulty[] = ['BASIC', 'MEDIUM', 'ADVANCED'];

const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  BASIC: 'nodeWizard.difficulty.BASIC',
  MEDIUM: 'nodeWizard.difficulty.MEDIUM',
  ADVANCED: 'nodeWizard.difficulty.ADVANCED',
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
    NgTemplateOutlet,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericCheckbox,
    GenericDateTimeField,
    GenericInput,
    GenericListItem,
    GenericRadioList,
    GenericIcon,
    GenericIconButton,
    GenericDrawer,
    GenericRadioGroup,
    GenericSegmented,
    GenericSelect,
    GenericSpinner,
    GenericOptionCards,
    GenericSwitch,
    GenericTextarea,
    HelpHintComponent,
    PrerequisitesStepComponent,
    SectionContentUploaderComponent,
    TPipe,
  ],
  template: `
    @if (presentation() === 'drawer') {
      <generic-drawer
        [closeLabel]="'common.actions.close' | t"
        [open]="true"
        size="lg"
        [title]="'nodeWizard.title' | t"
        [subtitle]="'nodeWizard.subtitle' | t"
        (closed)="cancelled.emit()"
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
            (click)="cancelled.emit()"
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
        <div class="panel-body">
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
                @if (sectionId()) {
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
            </div>
          }

          <!-- Step 3: node type -->
          @if (activeStepId() === 'type') {
            <div class="pane">
              <h3>{{ 'nodeWizard.typeQuestion' | t }}</h3>
              <generic-radio-group
                name="node-type"
                [label]="'nodeWizard.typeLabel' | t"
                [options]="typeOptions()"
                [(value)]="nodeTypeValue"
              />
              <generic-callout tone="info" [title]="TYPE_LABEL[nodeType()] | t">
                {{ TYPE_DESCRIPTION[nodeType()] | t }}
              </generic-callout>
            </div>
          }

          <!-- Step 3: details by node type -->
          @if (activeStepId() === 'detail') {
            <div class="pane">
              <h3>{{ 'nodeWizard.detailIntro' | t }}</h3>
              <!-- Scope of what is created here: the node of this course, not the Motor's challenge. -->
              <generic-callout tone="info" [title]="'entityEditor.scopeTitle' | t">
                {{ 'entityEditor.scopeBody' | t }}
              </generic-callout>
              <generic-input
                [label]="'nodeWizard.name' | t"
                [placeholder]="'nodeWizard.namePlaceholder' | t"
                [(value)]="name"
                [error]="nameError()"
              />
              <generic-textarea
                [label]="'nodeWizard.descriptionOptional' | t"
                [placeholder]="'nodeWizard.descriptionPlaceholder' | t"
                [rows]="2"
                [(value)]="description"
              />
              @if (isTheory()) {
                @if (requireLinkedCourseSection() && !canUploadDirectly()) {
                  <p class="field-hint">{{ 'graphEditor.wizard.noLinkedSection' | t }}</p>
                }
                @if (canUploadDirectly()) {
                  <div class="theory-source-toggle">
                    <generic-segmented
                      size="sm"
                      [label]="'courses.resourcesEditor.type' | t"
                      [options]="theorySourceOptions()"
                      [value]="theorySource()"
                      (valueChange)="onTheorySourceChange($event)"
                    />
                  </div>
                }

                @if (theorySource() === 'upload' && canUploadDirectly()) {
                  <div class="theory-uploader-panel">
                    @if (uploadedContent(); as uploaded) {
                      <generic-callout
                        tone="success"
                        [title]="'nodeWizard.theoryUploadedSuccess' | t: { title: uploaded.title }"
                      >
                        <p>{{ uploaded.fileName || uploaded.title }}</p>
                      </generic-callout>
                    }
                    <app-section-content-uploader
                      [publishing]="contentUploading()"
                      [publishError]="contentUploadError()"
                      [publishedContent]="uploadedContent()"
                      (publishRequested)="onContentUploadRequested($event)"
                    />
                  </div>
                } @else {
                  @switch (materials().status) {
                    @case ('loading') {
                      <generic-spinner size="sm" [label]="'entityEditor.materialsLoading' | t" />
                    }
                    @case ('error') {
                      <generic-callout
                        tone="danger"
                        [title]="'entityEditor.materialsErrorTitle' | t"
                      >
                        {{ 'entityEditor.wizardMaterialsErrorBody' | t }}
                        <generic-button
                          action
                          variant="ghost"
                          size="sm"
                          (click)="retryMaterials.emit()"
                        >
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
                        [placeholder]="'entityEditor.materialPlaceholder' | t"
                        [options]="materialOptions()"
                        [hint]="materialHint()"
                        [error]="materialError()"
                        [(value)]="contentId"
                      />
                    }
                  }
                }
                <generic-checkbox
                  [label]="'nodeWizard.mandatoryLabel' | t"
                  [description]="'nodeWizard.mandatoryHint' | t"
                  [(checked)]="isMandatory"
                />
              } @else {
                <generic-segmented
                  [label]="'entityEditor.challengeSource' | t"
                  [options]="challengeTabOptions()"
                  [value]="challengeTab()"
                  (valueChange)="setChallengeTab($event)"
                />
                @if (challengeTab() === 'new') {
                  <generic-callout
                    tone="info"
                    [live]="false"
                    [title]="'entityEditor.newChallengeTitle' | t"
                  >
                    {{ 'entityEditor.newChallengeBody' | t }}
                    @if (canCreateChallenge()) {
                      <generic-button
                        action
                        variant="secondary"
                        [disabled]="challengeAuthoring()"
                        (click)="requestNewChallenge()"
                      >
                        {{
                          (challengeAuthoring()
                            ? 'entityEditor.challengeOpening'
                            : 'entityEditor.createChallenge'
                          ) | t
                        }}
                      </generic-button>
                    } @else {
                      <p>{{ 'entityEditor.challengeAuthoringUnavailable' | t }}</p>
                    }
                  </generic-callout>
                } @else {
                  @switch (challengePoolChoices().status) {
                    @case ('loading') {
                      <div aria-live="polite" role="status">
                        <generic-spinner size="sm" [label]="'challengePool.loading' | t" />
                      </div>
                    }
                    @case ('error') {
                      <generic-callout
                        tone="danger"
                        [live]="false"
                        [title]="'challengePool.errorTitle' | t"
                      >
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
                    }
                    @case ('empty') {
                      <generic-callout
                        tone="warning"
                        [live]="false"
                        [title]="'challengePool.emptyTitle' | t"
                      >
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
                }
                <generic-select
                  [label]="'nodeWizard.difficultyLabel' | t"
                  [options]="difficultyOptions()"
                  [(value)]="difficultyValue"
                />
                <generic-callout tone="info" [title]="'nodeWizard.rewardTitle' | t">
                  {{ 'nodeWizard.rewardBody' | t: { xp: xpPreview() } }}
                </generic-callout>
                <generic-segmented
                  [label]="'entityEditor.livesPolicy' | t"
                  [options]="livesOptions()"
                  [value]="livesPolicyValue"
                  (valueChange)="livesPolicyValue = $event"
                />
                <p class="field-hint">{{ 'entityEditor.livesHint' | t }}</p>
                <generic-checkbox
                  [label]="'nodeWizard.challengeMandatoryLabel' | t"
                  [description]="'nodeWizard.challengeMandatoryHint' | t"
                  [(checked)]="isMandatory"
                />
              }
              <generic-switch
                [label]="'entityEditor.usesAi' | t"
                [hint]="usesAiHint()"
                [disabled]="!aiAllowed()"
                [(checked)]="usesAi"
              />
              <div class="availability">
                <h4>{{ 'entityEditor.sections.availability' | t }}</h4>
                <div class="grid-2">
                  <generic-date-time-field
                    [label]="'entityEditor.availableFrom' | t"
                    [hint]="'entityEditor.windowHint' | t"
                    [dateLabel]="'entityEditor.date' | t"
                    [(value)]="availableFromField"
                  />
                  <generic-date-time-field
                    [label]="'entityEditor.availableUntil' | t"
                    [dateLabel]="'entityEditor.date' | t"
                    [min]="availableFromField()"
                    [error]="windowError()"
                    [(value)]="availableUntilField"
                  />
                </div>
                @if (isChallenge()) {
                  <div class="grid-2">
                    <generic-input
                      type="number"
                      inputmode="numeric"
                      [label]="'entityEditor.allowedRetries' | t"
                      [error]="retriesError()"
                      [(value)]="allowedRetriesField"
                    />
                    <generic-input
                      type="number"
                      inputmode="numeric"
                      [label]="'entityEditor.timeLimit' | t"
                      [error]="timeLimitError()"
                      [(value)]="timeLimitField"
                    />
                  </div>
                }
              </div>
            </div>
          }

          <!-- Paso 5: prerrequisitos del nodo nuevo -->
          @if (activeStepId() === 'prerequisites') {
            <div class="pane">
              <h3>{{ 'nodeWizard.prerequisites.title' | t: { name: newNodeName() } }}</h3>
              @if (
                initialSectionRequired() &&
                contextPrerequisiteKind() === 'section' &&
                contextPrerequisiteId()
              ) {
                <generic-callout
                  tone="info"
                  [title]="'graphEditor.wizard.sectionRequired' | t: { name: initialSectionName() }"
                >
                  <generic-button
                    action
                    variant="ghost"
                    size="sm"
                    (click)="initialSectionRequired.set(false)"
                  >
                    {{ 'graphEditor.wizard.clearPrerequisite' | t }}
                  </generic-button>
                </generic-callout>
              }
              @if (prerequisiteCanvas(); as canvas) {
                <app-prerequisites-step [canvas]="canvas" [(draft)]="prerequisiteDraftValue" />
              } @else {
                <generic-callout
                  tone="info"
                  [live]="false"
                  [title]="'requirementsPicker.noneTitle' | t"
                >
                  {{ 'nodeWizard.prerequisites.noneBody' | t }}
                </generic-callout>
              }
              @if (prerequisitesBlocked()) {
                <generic-callout
                  tone="danger"
                  [live]="false"
                  [title]="'nodeWizard.prerequisites.blockedTitle' | t"
                >
                  {{ prerequisitesBlocked() }}
                </generic-callout>
              }
              <p class="tpi-sr-only" aria-live="polite">{{ prerequisitesBlocked() }}</p>
            </div>
          }

          <!-- Step 4: review and save -->
          @if (activeStepId() === 'review') {
            <div class="pane">
              <h3>{{ 'nodeWizard.reviewTitle' | t }}</h3>
              <generic-card padding="md">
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
                    <div>
                      <dt>{{ 'nodeWizard.reviewMandatory' | t }}</dt>
                      <dd>{{ (isMandatory() ? 'nodeWizard.yes' : 'nodeWizard.no') | t }}</dd>
                    </div>
                  }
                  <div>
                    <dt>{{ 'nodeWizard.reviewPosition' | t }}</dt>
                    <dd>{{ positionLabel() }}</dd>
                  </div>
                  <div>
                    <dt>{{ 'graphEditor.rule.unlocksWith' | t }}</dt>
                    <dd>{{ prerequisiteSummary() || ('requirementsPicker.summaryEmpty' | t) }}</dd>
                  </div>
                </dl>
              </generic-card>
              @if (!canCreate()) {
                <generic-callout tone="danger" [title]="'nodeWizard.missingTitle' | t">
                  {{ prerequisitesBlocked() || ('nodeWizard.missingBody' | t) }}
                </generic-callout>
              }
            </div>
          }
        </div>
        <footer class="panel-foot">
          @if (activeStepId() === 'kind') {
            <div class="actions">
              <generic-button variant="quiet" (click)="cancelled.emit()">
                {{ 'common.actions.close' | t }}
              </generic-button>
              <span class="spacer"></span>
              <generic-button
                variant="primary"
                (click)="goToStep(kind() === 'section' ? 'sectionForm' : 'section')"
              >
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
                (click)="goToStep('type')"
                [disabled]="!canLeaveSection()"
              >
                {{ 'nodeWizard.nextType' | t }}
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
          @if (activeStepId() === 'type') {
            <div class="actions">
              <generic-button variant="quiet" (click)="goToStep('section')">
                {{ 'nodeWizard.backSection' | t }}
              </generic-button>
              <span class="spacer"></span>
              <generic-button variant="primary" (click)="goToStep('detail')">
                {{ 'nodeWizard.nextDetail' | t }}
              </generic-button>
            </div>
          }
          @if (activeStepId() === 'detail') {
            <div class="actions">
              <generic-button variant="quiet" (click)="goToStep('type')">
                {{ 'nodeWizard.backType' | t }}
              </generic-button>
              <span class="spacer"></span>
              <generic-button
                variant="primary"
                (click)="goToStep('prerequisites')"
                [disabled]="!canLeaveDetail()"
              >
                {{ 'nodeWizard.nextPrerequisites' | t }}
              </generic-button>
            </div>
          }
          @if (activeStepId() === 'prerequisites') {
            <div class="actions">
              <generic-button variant="quiet" (click)="goToStep('detail')">
                {{ 'nodeWizard.backDetail' | t }}
              </generic-button>
              <span class="spacer"></span>
              <generic-button
                variant="primary"
                (click)="goToStep('review')"
                [disabled]="!canCreate()"
              >
                {{ 'nodeWizard.nextReview' | t }}
              </generic-button>
            </div>
          }
          @if (activeStepId() === 'review') {
            <div class="actions">
              <generic-button variant="quiet" (click)="goToStep('prerequisites')">
                {{ 'nodeWizard.backPrerequisites' | t }}
              </generic-button>
              <span class="spacer"></span>
              <generic-button
                variant="primary"
                (click)="create()"
                [disabled]="!canCreate() || saving()"
              >
                {{ 'nodeWizard.create' | t }}
              </generic-button>
            </div>
          }
        </footer>
      </div>
    </ng-template>
  `,
  styleUrl: './node-creation-wizard.component.css',
})
export class NodeCreationWizardComponent implements OnInit {
  protected readonly help = ROADMAP_HELP_TOPICS;
  private readonly i18n = inject(I18nPort);
  protected readonly TYPE_LABEL = TYPE_LABEL;
  protected readonly DIFFICULTY_LABEL = DIFFICULTY_LABEL;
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
  readonly presentation = input<'drawer' | 'inline'>('drawer');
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
  readonly challengeCreatedNotice = signal(false);
  readonly available = signal(true);
  readonly challengeTabOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'existing', label: this.i18n.t('entityEditor.challengeTabs.existing') },
      { value: 'new', label: this.i18n.t('entityEditor.challengeTabs.new') },
    ];
  });

  setChallengeTab(value: string): void {
    if (value === 'existing' || value === 'new') {
      this.challengeTab.set(value);
      if (value === 'new') this.challengeCreatedNotice.set(false);
    }
  }

  onChallengeSelect(id: string): void {
    this.challengeId.set(id);
    this.challengeCreatedNotice.set(false);
  }

  private lastHandledChallengeId = '';
  private userEditedName = false;

  constructor() {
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
    this.difficulty.set(draft.difficulty);
    this.isMandatory.set(draft.isMandatory);
    this.livesPolicy.set(draft.livesPolicy);
    this.usesAi.set(draft.usesAi);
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
    this.challengeCreatedNotice.set(draft.challengeCreatedNotice ?? false);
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
  /** Whether the new node uses the platform AI; locked off while the course has the AI disabled. */
  readonly usesAi = signal(false);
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
  readonly retriesError = computed(() => this.countError(this.allowedRetriesField()));
  readonly timeLimitError = computed(() => this.countError(this.timeLimitField()));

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
    return [
      {
        value: 'node',
        title: this.i18n.t('nodeWizard.kind.node'),
        icon: 'book' as const,
        description: this.i18n.t('nodeWizard.kindDesc.node'),
      },
      ...(this.allowSectionCreation()
        ? [
            {
              value: 'section',
              title: this.i18n.t('nodeWizard.kind.section'),
              icon: 'folder' as const,
              description: this.i18n.t('nodeWizard.kindDesc.section'),
            },
          ]
        : []),
    ];
  });

  /** String bridge of the kind radio with the union. */
  get kindValue(): string {
    return this.kind();
  }
  set kindValue(value: string | undefined) {
    if (value !== 'node' && value !== 'section') return;
    if (value !== this.kind()) this.activeStep.set('kind');
    this.kind.set(value);
  }

  /** Biomes the new unit can choose, with their icon. */
  readonly biomeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (Object.keys(BIOME_LABEL) as Biome[]).map(biome => ({
      value: biome,
      label: `${BIOME_LABEL[biome].icon} ${this.i18n.t(BIOME_LABEL[biome].label)}`,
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
      if (value !== this.nodeType()) {
        this.challengeId.set('');
        this.challengeCreatedNotice.set(false);
      }
      this.nodeType.set(value);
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
    if (this.challengeCreatedNotice()) {
      return `${this.i18n.t('entityEditor.challengeCreatedTitle')} ${this.i18n.t('entityEditor.challengeCreatedBody')}`;
    }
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
    const prerequisite = this.contextPrerequisiteId();
    if (prerequisite && this.contextPrerequisiteKind() === 'node' && !this.initialDraft()) {
      this.editedPrerequisites.set({
        ...emptyRequirementDraft(),
        operands: [requirementLeaf(prerequisite)],
      });
    }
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
      livesPolicy: theory ? undefined : this.livesPolicy(),
      // The AI flag is saved on its own endpoint by the store; a course with AI off never turns it on.
      usesAi: this.aiAllowed() ? this.usesAi() : false,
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
