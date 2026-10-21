import { ChangeDetectionStrategy, Component } from '@angular/core';

import { GenericCard, GenericSkeleton, GenericSpinner } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

/**
 * Presentational `preparing` moment of the launch flow: the attempt is still being created, so
 * there is no command yet. It says so in a status region, lists what comes next (the same three
 * steps as the real flow) and holds the place of the command with a skeleton, so the page does
 * not jump when the real flow replaces it.
 */
@Component({
  selector: 'app-launch-preparing',
  imports: [GenericCard, GenericSkeleton, GenericSpinner, TPipe],
  template: `
    <generic-card>
      <section class="preparing" aria-labelledby="launch-preparing-title" aria-busy="true">
        <h2 id="launch-preparing-title" class="preparing-title">
          {{ 'attemptPreparing.commandTitle' | t }}
        </h2>
        <div class="preparing-status" role="status" data-testid="preparing-status">
          <generic-spinner aria-hidden="true" />
          <div>
            <p class="preparing-headline">{{ 'attemptPreparing.statusTitle' | t }}</p>
            <p class="preparing-text">{{ 'attemptPreparing.statusBody' | t }}</p>
          </div>
        </div>
        <ol class="preparing-overview">
          <li>{{ 'attemptLaunch.overview.download' | t }}</li>
          <li>{{ 'attemptLaunch.overview.open' | t }}</li>
          <li>{{ 'attemptLaunch.overview.connect' | t }}</li>
        </ol>
        <div class="preparing-command" data-testid="preparing-command">
          <span class="sr-only">{{ 'attemptPreparing.commandLoading' | t }}</span>
          <generic-skeleton variant="text" [lines]="2" aria-hidden="true" />
        </div>
        <p class="preparing-text">{{ 'attemptPreparing.commandBody' | t }}</p>
      </section>
    </generic-card>
  `,
  styleUrl: './launch-preparing.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaunchPreparingComponent {}
