import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericTitle } from '@2026-p4-fe/ui';

/** What a section is and what it is for: a title and one plain sentence, the same on every screen. */
@Component({
  selector: 'app-privacy-pane-head',
  standalone: true,
  imports: [GenericTitle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="head">
      <generic-title [level]="2">{{ title() }}</generic-title>
      <p class="lead">{{ lead() }}</p>
    </header>
  `,
  styleUrl: './pane-head.component.css',
})
export class PrivacyPaneHeadComponent {
  readonly title = input.required<string>();
  readonly lead = input.required<string>();
}
