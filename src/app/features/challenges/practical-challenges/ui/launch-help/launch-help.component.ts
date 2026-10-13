import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericCodeBlock, GenericDisclosure } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { DockerRunTrouble } from '../../data-access/docker-run-help';

/**
 * Presentational help of the launch page, folded by default so it does not push the main flow
 * down: what to do when the terminal prints an error, the requirements of the computer and what
 * is recorded while the student solves.
 */
@Component({
  selector: 'app-launch-help',
  imports: [GenericCodeBlock, GenericDisclosure, TPipe],
  template: `
    <section class="help" [attr.aria-label]="'attemptLaunch.helpTitle' | t">
      <generic-disclosure
        [title]="'attemptLaunch.troubleTitle' | t"
        [summary]="'attemptLaunch.troubleSummary' | t"
        [count]="troubles().length"
      >
        <dl class="help__list">
          @for (trouble of troubles(); track trouble.symptom) {
            <div>
              <dt>{{ trouble.symptom }}</dt>
              <dd>{{ trouble.remedy }}</dd>
            </div>
          }
        </dl>
        <p class="help__text">{{ 'attemptLaunch.diagnosticsIntro' | t }}</p>
        <generic-code-block [code]="diagnostics()" language="powershell" [showCopyButton]="true" />
      </generic-disclosure>

      <generic-disclosure
        [title]="'attemptLaunch.requirementsTitle' | t"
        [summary]="'attemptLaunch.requirementsSummary' | t"
      >
        <ul class="help__bullets">
          <li>{{ 'attemptLaunch.requirementOs' | t }}</li>
          <li>{{ 'attemptLaunch.requirementDocker' | t }}</li>
          <li>{{ 'attemptLaunch.requirementWsl' | t }}</li>
          <li>{{ 'attemptLaunch.requirementResources' | t }}</li>
        </ul>
        <p class="help__text">{{ 'attemptLaunch.requirementsNote' | t }}</p>
      </generic-disclosure>

      <generic-disclosure
        [title]="'attemptLaunch.recordTitle' | t"
        [summary]="'attemptLaunch.recordSummary' | t"
      >
        <p class="help__text">{{ 'attemptLaunch.recordBody' | t }}</p>
      </generic-disclosure>
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }

      .help {
        display: flex;
        flex-direction: column;
        gap: 0.625rem;
      }

      .help__list {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        margin: 0 0 1rem;
      }

      .help__list dt {
        font-weight: 600;
      }

      .help__list dd {
        margin: 0.125rem 0 0;
        color: var(--tpi-text-secondary);
      }

      .help__bullets {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        margin: 0 0 0.75rem;
        padding-left: 1.25rem;
        color: var(--tpi-text-secondary);
      }

      .help__text {
        margin: 0 0 0.5rem;
        color: var(--tpi-text-secondary);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaunchHelpComponent {
  /** Errors the terminal may print, each with what to do. */
  readonly troubles = input.required<readonly DockerRunTrouble[]>();
  /** Commands that tell whether Docker and WSL are ready, one per line. */
  readonly diagnostics = input.required<string>();
}
