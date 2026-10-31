import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButton, GenericIcon, GenericTextarea } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { Criterion } from '../../data-access/authoring-criteria';
import { DimensionDraft, LevelDraft } from '../../data-access/bundle-draft';
import { AUTHORING_LIMITS, BUNDLE_LEVELS } from '../../data-access/rubric-authoring.models';
import { CALIBRATION_HELP } from '../../help-topics';
import { ScoreBarComponent } from '../score-bar/score-bar.component';

/** A change to one level of the criterion on display. */
export interface LevelEdit {
  level: number;
  patch: Partial<LevelDraft>;
}

/**
 * The three levels of one criterion in rows (low, medium, high): what the student does, an
 * example and the score on a straight bar. The score has to go up from low to high.
 */
@Component({
  selector: 'app-levels-editor',
  imports: [
    GenericButton,
    GenericIcon,
    GenericTextarea,
    HelpHintComponent,
    ScoreBarComponent,
    TPipe,
  ],
  templateUrl: './levels-editor.component.html',
  styleUrl: './levels-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LevelsEditorComponent {
  readonly criteria = input.required<readonly Criterion[]>();
  readonly dimension = input.required<DimensionDraft>();
  readonly index = input.required<number>();
  readonly levelChange = output<LevelEdit>();
  readonly move = output<number>();

  protected readonly help = CALIBRATION_HELP;
  protected readonly levels = BUNDLE_LEVELS;
  protected readonly maxText = AUTHORING_LIMITS.levelTextMax;
  protected readonly criterion = computed(() => this.criteria()[this.index()]);

  /** @returns whether the level's score is not above the previous one */
  protected outOfOrder(position: number): boolean {
    const levels = this.dimension().levels;
    return position > 0 && levels[position].score <= levels[position - 1].score;
  }

  protected change(level: number, patch: Partial<LevelDraft>): void {
    this.levelChange.emit({ level, patch });
  }
}
