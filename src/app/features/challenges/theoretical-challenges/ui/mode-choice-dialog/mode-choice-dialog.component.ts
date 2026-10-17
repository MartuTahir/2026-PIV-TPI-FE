import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';

import { GenericButton, GenericModal } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../../core/i18n';
import { PresentationMode } from '../../data-access/content-catalog.models';
import { DEFAULT_WORLD, RoadmapWorld } from '../../data-access/roadmap-world';
import { PresentationModePickerComponent } from '../presentation-mode-picker/presentation-mode-picker.component';

/**
 * "¿Cómo desea ver el desafío?" (HU97 CA1): the modal that opens the attempt, where the student
 * chooses between the classic view and the arcade. It cannot be dismissed: the questions come
 * after the choice, which "Empezar" confirms; a student who came by mistake can leave to the
 * roadmap instead. Focus starts on the chosen card and Tab stays inside the modal.
 */
@Component({
  selector: 'app-mode-choice-dialog',
  imports: [
    GenericButton,
    GenericModal,
    OverlayFocusDirective,
    PresentationModePickerComponent,
    TPipe,
  ],
  template: `
    <generic-modal
      size="lg"
      [open]="open()"
      [dismissable]="false"
      [title]="'theoretical.attempt.modeChoice.title' | t"
      [subtitle]="'theoretical.attempt.modeChoice.hint' | t"
    >
      <app-presentation-mode-picker [(value)]="value" [world]="world()" />
      <div footer class="actions">
        @if (canLeave()) {
          <generic-button variant="ghost" (click)="left.emit()">
            {{ 'theoretical.attempt.header.backToRoadmap' | t }}
          </generic-button>
        }
        <generic-button variant="primary" (click)="chosen.emit(value())">
          {{ 'theoretical.attempt.modeChoice.start' | t }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styleUrl: './mode-choice-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModeChoiceDialogComponent {
  /** Whether the modal is open. */
  readonly open = input(false);

  /** The card selected, two-way bound with the page: it starts from the last view the student used. */
  readonly value = model<PresentationMode>('CLASSIC');

  /** The roadmap world of the challenge: the arcade preview is drawn with its scene. */
  readonly world = input<RoadmapWorld>(DEFAULT_WORLD);

  /** Whether the student can leave to the roadmap without choosing: the attempt knows where from. */
  readonly canLeave = input(false);

  /** The student confirmed the view with "Empezar". */
  readonly chosen = output<PresentationMode>();

  /** The student left to the roadmap without choosing. */
  readonly left = output<void>();
}
