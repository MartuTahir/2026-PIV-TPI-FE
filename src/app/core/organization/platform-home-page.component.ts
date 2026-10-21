import { ChangeDetectionStrategy, Component } from '@angular/core';

import { GenericEmptyState } from '@2026-p4-fe/ui';

import { TPipe } from '../i18n';

/** Keeps an authenticated platform session in its namespace until the console work lands. */
@Component({
  selector: 'app-platform-home-page',
  standalone: true,
  imports: [GenericEmptyState, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './platform-home-page.component.css',
  template: `
    <main class="platform-home">
      <generic-empty-state
        [title]="'organization.platform.pendingTitle' | t"
        [description]="'organization.platform.pendingDescription' | t"
      />
    </main>
  `,
})
export class PlatformHomePageComponent {}
