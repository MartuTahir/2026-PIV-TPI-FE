import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericDisclosure, GenericTitle } from '@2026-p4-fe/ui';

/** What a section is and what it is for: a title and one plain sentence, the same on every screen. */
@Component({
  selector: 'app-privacy-pane-head',
  standalone: true,
  imports: [GenericDisclosure, GenericTitle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="head">
      <generic-title [level]="2">{{ title() }}</generic-title>
      <p class="lead">{{ lead() }}</p>
    </header>
    @if (steps().length > 0) {
      <generic-disclosure [title]="howTitle()">
        <ol class="how-list">
          @for (step of steps(); track $index) {
            <li>{{ step }}</li>
          }
        </ol>
      </generic-disclosure>
    }
  `,
  styleUrl: './pane-head.component.css',
})
export class PrivacyPaneHeadComponent {
  readonly title = input.required<string>();
  readonly lead = input.required<string>();
  /** The steps of the screen, in order, already in the language of the person. */
  readonly steps = input<readonly string[]>([]);
  readonly howTitle = input('');
}
