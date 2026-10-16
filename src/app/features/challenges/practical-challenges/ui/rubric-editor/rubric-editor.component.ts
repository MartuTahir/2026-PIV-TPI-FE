import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import {
  EvaluationRubricRequest,
  EvaluationRubricResponse,
  RUBRIC_DIMENSIONS,
  RubricDimension,
  RubricMode,
  RubricWeights,
} from '../../data-access/rubric-authoring.models';
import {
  normalizeRubricWeights,
  rescaleRubricWeightsForDisplay,
} from '../../data-access/rubric-weights';
import { RubricWeightSliderComponent } from '../rubric-weight-slider/rubric-weight-slider.component';

/** Value of the profile select that unlocks the weights; no catalog preset uses it. */
const CUSTOM_PROFILE_KEY = 'custom';

/** What the professor is editing: the base preset, the mode and the slider positions. */
interface RubricDraft {
  readonly presetKey: string;
  readonly mode: RubricMode;
  /** Relative slider positions, not yet normalized. */
  readonly weights: RubricWeights;
  /** Sliders the professor left in custom mode, kept while a preset is previewed. */
  readonly customWeights: RubricWeights | null;
}

const presetKeyOf = (
  preset: Pick<EvaluationRubricResponse, 'presetName' | 'presetVersion'>,
): string => `${preset.presetName}@${preset.presetVersion}`;

/**
 * Presentational editor of the evaluation rubric of a challenge. It receives
 * the preset catalog and the current rubric, and emits the request to save.
 *
 * The sliders hold RELATIVE weights: the professor sets the importance of each
 * dimension and the editor normalizes them to integers that add up to 100 just
 * before emitting. Stored weights are rescaled for display only (the biggest
 * one reads 100), so reopening keeps the proportion, not the absolute values.
 */
@Component({
  selector: 'app-rubric-editor',
  imports: [GenericButton, GenericCallout, GenericSelect, RubricWeightSliderComponent, TPipe],
  template: `
    <form class="rubric-editor" novalidate (submit)="submit($event)">
      <header class="rubric-heading">
        <h2>{{ 'rubricAuthoring.title' | t }}</h2>
        <p>{{ 'rubricAuthoring.intro' | t }}</p>
      </header>

      <div class="rubric-top">
        <generic-select
          [label]="'rubricAuthoring.preset.label' | t"
          [hint]="profileHint()"
          [placeholder]="'rubricAuthoring.preset.placeholder' | t"
          [options]="profileOptions()"
          [value]="profileKey()"
          [disabled]="saving()"
          [required]="true"
          (valueChange)="chooseProfile($event)"
        />
        <p class="threshold">
          {{ 'rubricAuthoring.threshold.label' | t }}:
          <strong>{{ rubric().correctnessThreshold }}</strong>
        </p>
      </div>

      <fieldset class="rubric-weights" [disabled]="saving()">
        <legend>{{ 'rubricAuthoring.weights.legend' | t }}</legend>
        <div class="weights-grid">
          @for (dimension of dimensions; track dimension) {
            <app-rubric-weight-slider
              [label]="'rubricAuthoring.dimensions.' + dimension | t"
              [description]="'rubricAuthoring.dimensionHints.' + dimension | t"
              [value]="displayedWeights()[dimension]"
              [disabled]="draft().mode !== 'custom'"
              (valueChange)="changeWeight(dimension, $event)"
            />
          }
        </div>
      </fieldset>

      <div class="rubric-footer">
        <generic-callout
          [tone]="normalized() ? 'info' : 'warning'"
          [live]="false"
          [title]="'rubricAuthoring.split.title' | t"
        >
          @if (normalized(); as split) {
            <ul class="split">
              @for (dimension of dimensions; track dimension) {
                <li>
                  {{ 'rubricAuthoring.dimensions.' + dimension | t }}
                  <strong>{{ split[dimension] }}%</strong>
                </li>
              }
            </ul>
          } @else {
            <p>{{ 'rubricAuthoring.split.allZero' | t }}</p>
          }
        </generic-callout>
        <generic-button type="submit" variant="gold" size="md" [disabled]="!canSave()">
          {{ (saving() ? 'rubricAuthoring.saving' : 'rubricAuthoring.save') | t }}
        </generic-button>
      </div>
    </form>
  `,
  styleUrl: './rubric-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RubricEditorComponent {
  private readonly i18n = inject(I18nPort);

  /** Catalog of presets the professor can pick from. */
  readonly profiles = input.required<readonly EvaluationRubricResponse[]>();
  /** Rubric currently stored for the challenge. */
  readonly rubric = input.required<EvaluationRubricResponse>();
  /** Whether a save is in flight; locks the form. */
  readonly saving = input(false);
  /** Emits the request to store, with weights already normalized to a sum of 100. */
  readonly saved = output<EvaluationRubricRequest>();

  readonly dimensions = RUBRIC_DIMENSIONS;

  /** Presets of the catalog, plus the stored one when the catalog no longer lists it. */
  private readonly presets = computed<readonly EvaluationRubricResponse[]>(() => {
    const catalog = this.profiles();
    const stored = this.rubric();
    return catalog.some(preset => presetKeyOf(preset) === presetKeyOf(stored))
      ? catalog
      : [stored, ...catalog];
  });

  /** Draft that starts over every time the stored rubric changes (save, conflict reload). */
  readonly draft = linkedSignal<EvaluationRubricResponse, RubricDraft>({
    source: this.rubric,
    computation: rubric => ({
      presetKey: presetKeyOf(rubric),
      mode: rubric.mode,
      weights: rescaleRubricWeightsForDisplay(rubric.weights),
      customWeights: null,
    }),
  });

  /** Catalog presets plus a last "custom" entry that unlocks the weights. */
  readonly profileOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const presets = this.presets().map(preset => ({
      value: presetKeyOf(preset),
      label: this.i18n.t('rubricAuthoring.preset.option', {
        name: preset.profileName || preset.presetName,
        version: preset.presetVersion,
      }),
    }));
    return [
      ...presets,
      { value: CUSTOM_PROFILE_KEY, label: this.i18n.t('rubricAuthoring.preset.custom') },
    ];
  });

  readonly profileKey = computed(() =>
    this.draft().mode === 'custom' ? CUSTOM_PROFILE_KEY : this.draft().presetKey,
  );

  private readonly selectedPreset = computed(() =>
    this.presets().find(preset => presetKeyOf(preset) === this.draft().presetKey),
  );

  /** Slider positions on screen: the preset ones, rescaled, when read-only. */
  readonly displayedWeights = computed<RubricWeights>(() => {
    const preset = this.selectedPreset();
    return this.draft().mode === 'custom' || !preset
      ? this.draft().weights
      : rescaleRubricWeightsForDisplay(preset.weights);
  });

  /** Split the engine will receive, or null while every slider is at 0. */
  readonly normalized = computed(() => normalizeRubricWeights(this.displayedWeights()));

  readonly canSave = computed(
    () =>
      !this.saving() &&
      this.selectedPreset() !== undefined &&
      (this.draft().mode === 'preset' || this.normalized() !== null),
  );

  readonly profileHint = computed(() => {
    this.i18n.lang();
    const base = this.selectedPreset();
    if (this.draft().mode !== 'custom' || !base) return '';
    return this.i18n.t('rubricAuthoring.preset.customBase', {
      name: base.profileName || base.presetName,
    });
  });

  chooseProfile(key: string): void {
    this.draft.update(draft => {
      if (key !== CUSTOM_PROFILE_KEY) {
        // Leaving custom keeps the sliders so coming back does not lose the edits.
        const customWeights = draft.mode === 'custom' ? draft.weights : draft.customWeights;
        return { ...draft, mode: 'preset', presetKey: key, customWeights };
      }
      if (draft.mode === 'custom') return draft;
      // Back in custom: the edited sliders, or the last real preset (the base the backend asks for).
      return {
        ...draft,
        mode: 'custom',
        weights: draft.customWeights ?? this.seedWeights(draft.presetKey),
      };
    });
  }

  changeWeight(dimension: RubricDimension, value: number): void {
    if (this.draft().mode !== 'custom') return;
    this.draft.update(draft => ({ ...draft, weights: { ...draft.weights, [dimension]: value } }));
  }

  submit(event: Event): void {
    event.preventDefault();
    const preset = this.selectedPreset();
    if (!this.canSave() || !preset) return;
    const { mode } = this.draft();
    const weights = this.normalized();
    this.saved.emit({
      mode,
      presetName: preset.presetName,
      presetVersion: preset.presetVersion,
      ...(mode === 'custom' && weights ? { weights } : {}),
    });
  }

  private seedWeights(presetKey: string): RubricWeights {
    const stored = this.rubric();
    const source =
      stored.mode === 'custom' && presetKeyOf(stored) === presetKey
        ? stored
        : this.presets().find(preset => presetKeyOf(preset) === presetKey);
    return rescaleRubricWeightsForDisplay((source ?? stored).weights);
  }
}
