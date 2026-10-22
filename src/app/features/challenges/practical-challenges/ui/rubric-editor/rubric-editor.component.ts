import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import { JAVA_LANGUAGE, LanguageDescriptor } from '../../data-access/language-registry';
import {
  EvaluationRubricRequest,
  EvaluationRubricResponse,
  RUBRIC_DIMENSIONS,
  RubricDimension,
  RubricMode,
  RubricStyleCheck,
  RubricWeights,
} from '../../data-access/rubric-authoring.models';
import {
  normalizeRubricWeights,
  rescaleRubricWeightsForDisplay,
} from '../../data-access/rubric-weights';
import { RubricStyleDialogComponent } from '../rubric-style-dialog/rubric-style-dialog.component';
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
  /** Style criteria chosen for custom mode. In preset mode the preset decides them. */
  readonly styleChecks: readonly RubricStyleCheck[];
  /** Criteria of custom mode, kept with the weights while a preset is previewed. */
  readonly customStyleChecks: readonly RubricStyleCheck[] | null;
}

const presetKeyOf = (
  preset: Pick<EvaluationRubricResponse, 'presetName' | 'presetVersion'>,
): string => `${preset.presetName}@${preset.presetVersion}`;

/** The draft that mirrors the stored rubric: where editing starts and what cancel goes back to. */
const initialDraft = (rubric: EvaluationRubricResponse): RubricDraft => ({
  presetKey: presetKeyOf(rubric),
  mode: rubric.mode,
  weights: rescaleRubricWeightsForDisplay(rubric.weights),
  customWeights: null,
  styleChecks: rubric.styleChecks,
  customStyleChecks: null,
});

const sameChecks = (
  left: readonly RubricStyleCheck[],
  right: readonly RubricStyleCheck[],
): boolean => left.length === right.length && left.every(check => right.includes(check));

/**
 * Presentational editor of the evaluation rubric of a challenge. It receives
 * the preset catalog and the current rubric, and emits the request to save.
 *
 * The sliders hold RELATIVE weights: the professor sets the importance of each
 * dimension and the editor normalizes them to integers that add up to 100 just
 * before emitting. Stored weights are rescaled for display only (the biggest
 * one reads 100), so reopening keeps the proportion, not the absolute values.
 *
 * The Style row carries a summary and a button that open a popup with the
 * style criteria. Like the weights, the criteria can only be changed in custom
 * mode; with a preset the popup shows the criteria that preset uses and starts
 * custom mode from them. A custom rubric whose Style weighs something but has no
 * active criterion cannot be saved, and one whose Style weighs nothing sends an
 * empty list. A preset never sends criteria: the backend rejects them.
 */
@Component({
  selector: 'app-rubric-editor',
  imports: [
    GenericButton,
    GenericCallout,
    GenericSelect,
    RubricStyleDialogComponent,
    RubricWeightSliderComponent,
    TPipe,
  ],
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
              [description]="
                (applicableDimensions().includes(dimension)
                  ? 'rubricAuthoring.dimensionHints.' + dimension
                  : 'rubricAuthoring.notApplicable'
                ) | t
              "
              [value]="displayedWeights()[dimension]"
              [disabled]="draft().mode !== 'custom' || !applicableDimensions().includes(dimension)"
              (valueChange)="changeWeight(dimension, $event)"
            >
              @if (dimension === 'style') {
                <span class="style-summary" [class.style-summary-off]="styleWeightless()">
                  @if (styleWeightless()) {
                    {{ 'rubricAuthoring.style.weightless' | t }}
                  } @else {
                    {{
                      'rubricAuthoring.style.summary'
                        | t: { active: activeStyleChecks().length, total: allStyleChecks().length }
                    }}
                  }
                </span>
                <generic-button
                  type="button"
                  variant="link"
                  size="sm"
                  [disabled]="styleWeightless()"
                  (click)="styleDialogOpen.set(true)"
                >
                  {{ 'rubricAuthoring.style.open' | t }}
                </generic-button>
              }
            </app-rubric-weight-slider>
          }
        </div>
      </fieldset>

      @if (styleBlocked()) {
        <generic-callout tone="warning" [title]="'rubricAuthoring.style.blockedTitle' | t">
          <p class="style-blocked">
            {{ 'rubricAuthoring.style.blocked' | t: { weight: styleWeightPercent() } }}
          </p>
        </generic-callout>
      }

      <div class="rubric-footer">
        <generic-callout
          [tone]="normalized() ? 'info' : 'warning'"
          [live]="false"
          [title]="'rubricAuthoring.split.title' | t"
        >
          @if (normalized(); as split) {
            <ul class="split">
              @for (dimension of applicableDimensions(); track dimension) {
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
        <generic-button type="submit" variant="primary" size="md" [disabled]="!canSave()">
          {{ (saving() ? 'rubricAuthoring.saving' : 'rubricAuthoring.save') | t }}
        </generic-button>
      </div>
    </form>

    <app-rubric-style-dialog
      [open]="styleDialogOpen()"
      [selected]="activeStyleChecks()"
      [available]="allStyleChecks()"
      [defaults]="defaultStyleChecks()"
      [readOnly]="styleReadOnly()"
      [styleWeight]="styleWeightPercent()"
      (applied)="applyStyleChecks($event)"
      (closed)="styleDialogOpen.set(false)"
    />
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
  readonly languageDescriptor = input<LanguageDescriptor | undefined>();
  readonly applicableDimensions = computed(
    () =>
      this.languageDescriptor()?.applicableDimensions ??
      this.rubric().applicableDimensions ??
      (this.rubric().language.toUpperCase() === 'JAVA'
        ? JAVA_LANGUAGE.applicableDimensions
        : (['correctness'] as const)),
  );
  readonly allStyleChecks = computed(
    () =>
      this.languageDescriptor()?.availableStyleChecks ??
      this.rubric().availableStyleChecks ??
      (this.rubric().language.toUpperCase() === 'JAVA' ? JAVA_LANGUAGE.availableStyleChecks : []),
  );
  readonly defaultStyleChecks = computed(
    () =>
      this.languageDescriptor()?.defaultStyleChecks ??
      this.rubric().defaultStyleChecks ??
      (this.rubric().language.toUpperCase() === 'JAVA' ? JAVA_LANGUAGE.defaultStyleChecks : []),
  );

  /** Whether the popup with the style criteria is open. */
  readonly styleDialogOpen = signal(false);

  /** Presets of the catalog, plus the stored one when the catalog no longer lists it. */
  private readonly presets = computed<readonly EvaluationRubricResponse[]>(() => {
    const catalog = this.profiles().filter(
      profile => profile.language.toUpperCase() === this.rubric().language.toUpperCase(),
    );
    const stored = this.rubric();
    return catalog.some(preset => presetKeyOf(preset) === presetKeyOf(stored))
      ? catalog
      : [stored, ...catalog];
  });

  /** Draft that starts over every time the stored rubric changes (save, conflict reload). */
  readonly draft = linkedSignal<EvaluationRubricResponse, RubricDraft>({
    source: this.rubric,
    computation: initialDraft,
  });

  /**
   * How many things differ from the stored rubric: the scheme (preset or custom) counts as one,
   * each slider that moved counts one and the style criteria count one. Zero means nothing to save.
   */
  readonly pendingChanges = computed(() => {
    const stored = this.rubric();
    const draft = this.draft();
    // The base preset travels in the request in custom mode too, so it counts whatever the mode.
    const profileChanged = draft.mode !== stored.mode || draft.presetKey !== presetKeyOf(stored);
    if (draft.mode !== 'custom') return profileChanged ? 1 : 0;
    const storedWeights = rescaleRubricWeightsForDisplay(stored.weights);
    const moved = RUBRIC_DIMENSIONS.filter(
      dimension => draft.weights[dimension] !== storedWeights[dimension],
    ).length;
    const styleChanged = sameChecks(draft.styleChecks, stored.styleChecks) ? 0 : 1;
    return (profileChanged ? 1 : 0) + moved + styleChanged;
  });

  /** Whether the draft differs from the stored rubric. */
  readonly isDirty = computed(() => this.pendingChanges() > 0);

  /** The criteria follow the weights: they can only be changed in custom mode. */
  readonly styleReadOnly = computed(() => this.draft().mode !== 'custom');

  /** Criteria in force: the chosen ones in custom mode, the preset's own otherwise. */
  readonly activeStyleChecks = computed<readonly RubricStyleCheck[]>(() =>
    (this.draft().mode === 'custom'
      ? this.draft().styleChecks
      : (this.selectedPreset()?.styleChecks ?? this.draft().styleChecks)
    ).filter(check => this.allStyleChecks().includes(check)),
  );

  /** Share of the final split that Style takes, in percent. */
  readonly styleWeightPercent = computed(() => this.normalized()?.style ?? 0);

  /** Style weighs nothing: there is nothing to choose and an empty list is sent. */
  readonly styleWeightless = computed(() => this.styleWeightPercent() === 0);

  /**
   * A custom rubric where Style weighs something but no criterion is left to evaluate it. It is
   * judged on the normalized split, the same value the backend checks before it accepts the rubric.
   */
  readonly styleBlocked = computed(
    () =>
      this.draft().mode === 'custom' &&
      this.activeStyleChecks().length === 0 &&
      this.styleWeightPercent() > 0,
  );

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
    const weights =
      this.draft().mode === 'custom' || !preset
        ? this.draft().weights
        : rescaleRubricWeightsForDisplay(preset.weights);
    return {
      correctness: this.applicableDimensions().includes('correctness') ? weights.correctness : 0,
      performance: this.applicableDimensions().includes('performance') ? weights.performance : 0,
      complexity: this.applicableDimensions().includes('complexity') ? weights.complexity : 0,
      style: this.applicableDimensions().includes('style') ? weights.style : 0,
    };
  });

  /** Split the engine will receive, or null while every slider is at 0. */
  readonly normalized = computed(() =>
    normalizeRubricWeights(this.displayedWeights(), this.applicableDimensions()),
  );

  readonly canSave = computed(
    () =>
      !this.saving() &&
      !this.styleBlocked() &&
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
        // Leaving custom keeps the sliders and the criteria together, so coming back neither loses
        // the edits nor mixes the weights of one scheme with the criteria of another.
        const isCustom = draft.mode === 'custom';
        return {
          ...draft,
          mode: 'preset',
          presetKey: key,
          customWeights: isCustom ? draft.weights : draft.customWeights,
          customStyleChecks: isCustom ? draft.styleChecks : draft.customStyleChecks,
        };
      }
      if (draft.mode === 'custom') return draft;
      // Back in custom: what the professor edited, or the last real preset (the base the backend
      // asks for): its weights and the criteria it brings are the starting point.
      return {
        ...draft,
        mode: 'custom',
        weights: draft.customWeights ?? this.seedWeights(draft.presetKey),
        styleChecks: draft.customStyleChecks ?? this.seedStyleChecks(draft.presetKey),
      };
    });
  }

  changeWeight(dimension: RubricDimension, value: number): void {
    if (this.draft().mode !== 'custom' || !this.applicableDimensions().includes(dimension)) return;
    this.draft.update(draft => {
      // A rubric saved with Style at 0 has no criteria: turning Style on brings the usual ones back.
      const reviveStyle =
        dimension === 'style' &&
        draft.weights.style === 0 &&
        value > 0 &&
        draft.styleChecks.length === 0;
      return {
        ...draft,
        weights: { ...draft.weights, [dimension]: value },
        styleChecks: reviveStyle ? this.defaultStyleChecks() : draft.styleChecks,
      };
    });
  }

  /**
   * Takes the criteria the popup applied. Ignored outside custom mode, like the weights.
   * @param styleChecks the chosen criteria, in catalog order
   */
  applyStyleChecks(styleChecks: readonly RubricStyleCheck[]): void {
    if (this.styleReadOnly()) return;
    this.draft.update(draft => ({
      ...draft,
      styleChecks: styleChecks.filter(check => this.allStyleChecks().includes(check)),
    }));
  }

  submit(event: Event): void {
    event.preventDefault();
    this.save();
  }

  /** Goes back to the stored rubric, dropping every unsaved edit. */
  reset(): void {
    this.draft.set(initialDraft(this.rubric()));
  }

  /** Emits the rubric to save, the same way the form's own button does. */
  save(): void {
    const preset = this.selectedPreset();
    if (!this.canSave() || !preset) return;
    const { mode, styleChecks } = this.draft();
    const weights = this.normalized();
    this.saved.emit({
      mode,
      presetName: preset.presetName,
      presetVersion: preset.presetVersion,
      ...(mode === 'custom' && weights ? { weights } : {}),
      // Only a custom rubric sends the criteria; with no weight on Style there is nothing to choose.
      ...(mode === 'custom'
        ? {
            styleChecks: this.styleWeightless()
              ? []
              : styleChecks.filter(check => this.allStyleChecks().includes(check)),
          }
        : {}),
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

  /** Criteria a custom rubric starts from: the ones the stored rubric or the chosen preset has. */
  private seedStyleChecks(presetKey: string): readonly RubricStyleCheck[] {
    const stored = this.rubric();
    const source =
      stored.mode === 'custom' && presetKeyOf(stored) === presetKey
        ? stored
        : this.presets().find(preset => presetKeyOf(preset) === presetKey);
    return (source ?? stored).styleChecks;
  }
}
