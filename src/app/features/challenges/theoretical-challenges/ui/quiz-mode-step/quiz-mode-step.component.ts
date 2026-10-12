import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';

import { GenericCallout, GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import {
  LevelKind,
  NavigationMode,
  PresentationMode,
} from '../../data-access/content-catalog.models';
import { DEFAULT_WORLD, RoadmapWorld } from '../../data-access/roadmap-world';
import { PresentationModePickerComponent } from '../presentation-mode-picker/presentation-mode-picker.component';

/**
 * First step of the quiz composition (HU74): how the student sees the quiz, whether they can go
 * back to answered questions, and, in the arcade mode, the shape of the level. It says nothing
 * about the questions, which have a step of their own. Presentational: the container owns the
 * choices and their options.
 */
@Component({
  selector: 'app-quiz-mode-step',
  imports: [GenericCallout, GenericSelect, PresentationModePickerComponent, TPipe],
  template: `
    <section class="mode-section" [attr.aria-label]="'myQuiz.steps.mode' | t">
      <app-presentation-mode-picker [(value)]="presentationMode" [world]="world()" />
      <div class="narrow-field">
        <generic-select
          [label]="'myQuiz.mode.navigation' | t"
          [options]="navigationOptions()"
          [value]="navigation()"
          (valueChange)="navigationChange.emit($event)"
        />
        <p class="hint">{{ navigationHint() }}</p>
      </div>
      @if (isArcade()) {
        <div class="narrow-field">
          <generic-select
            [label]="'myQuiz.mode.level' | t"
            [options]="levelKindOptions()"
            [value]="levelKind()"
            (valueChange)="levelKindChange.emit($event)"
          />
        </div>
        <generic-callout tone="cyan" [title]="'myQuiz.mode.sceneTitle' | t">
          <p>{{ 'myQuiz.mode.sceneDescription' | t }}</p>
        </generic-callout>
      }
    </section>
  `,
  styles: `
    .mode-section {
      display: grid;
      gap: 1rem;
    }

    app-presentation-mode-picker {
      display: block;
    }

    .narrow-field {
      display: grid;
      gap: 0.5rem;
      max-width: 22rem;
    }

    .narrow-field .hint {
      font-size: 0.875rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizModeStepComponent {
  /** How the student sees the quiz; the picker writes it back. */
  readonly presentationMode = model<PresentationMode>('CLASSIC');

  /** The roadmap world of the challenge, which decides the arcade scene. */
  readonly world = input<RoadmapWorld>(DEFAULT_WORLD);

  readonly navigation = input<NavigationMode>('FREE');

  readonly navigationOptions = input<GenericSelectOption[]>([]);

  /** What the navigation picked does, shown under its selector. */
  readonly navigationHint = input('');

  readonly levelKind = input<LevelKind>('WALKWAY');

  readonly levelKindOptions = input<GenericSelectOption[]>([]);

  /** Emits the navigation option picked. */
  readonly navigationChange = output<string>();

  /** Emits the level option picked. */
  readonly levelKindChange = output<string>();

  /** Whether the arcade mode is picked, which adds the level and the world notice. */
  readonly isArcade = computed(() => this.presentationMode() === 'ARCADE');
}
