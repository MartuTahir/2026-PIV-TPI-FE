import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Candidate domain frame; consumer supplies institutional controls and translated content. */
@Component({
  selector: 'app-pirate-panel',
  templateUrl: './pirate-panel.component.html',
  styleUrl: './pirate-panel.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PiratePanelComponent {
  readonly title = input.required<string>();
}
