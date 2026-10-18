import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericCodeBlock, GenericDisclosure, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { DockerRunTrouble } from '../../data-access/docker-run-help';

/**
 * Presentational help of the launch page, folded by default so it does not push the main flow
 * down: what to do when the terminal prints an error, the requirements of the computer and what
 * is recorded while the student solves.
 */
@Component({
  selector: 'app-launch-help',
  imports: [GenericCodeBlock, GenericDisclosure, GenericIcon, TPipe],
  template: `
    <section class="help" [attr.aria-label]="'attemptLaunch.helpTitle' | t">
      <generic-disclosure
        [title]="'attemptLaunch.troubleTitle' | t"
        [summary]="'attemptLaunch.troubleSummary' | t"
        [count]="troubles().length"
      >
        <div class="help-content">
          <dl class="help__list">
            @for (trouble of troubles(); track trouble.symptom) {
              <div>
                <dt>
                  <generic-icon name="alert" [size]="18" aria-hidden="true" />
                  <span>{{ trouble.symptom }}</span>
                </dt>
                <dd>{{ trouble.remedy }}</dd>
              </div>
            }
          </dl>
          <p class="help__text">{{ 'attemptLaunch.diagnosticsIntro' | t }}</p>
          <generic-code-block
            [code]="diagnostics()"
            language="powershell"
            [showCopyButton]="true"
          />
        </div>
      </generic-disclosure>

      <generic-disclosure
        [title]="'attemptLaunch.requirementsTitle' | t"
        [summary]="'attemptLaunch.requirementsSummary' | t"
      >
        <div class="help-content">
          <ul class="help-requirements">
            @for (requirement of requirements; track requirement.label) {
              <li class="requirement">
                <generic-icon [name]="requirement.icon" [size]="24" aria-hidden="true" />
                <dl>
                  <dt>{{ 'attemptLaunch.requirementLabels.' + requirement.label | t }}</dt>
                  <dd>{{ 'attemptLaunch.' + requirement.value | t }}</dd>
                </dl>
              </li>
            }
          </ul>
          <p class="help__text">{{ 'attemptLaunch.requirementsNote' | t }}</p>
        </div>
      </generic-disclosure>

      <generic-disclosure
        [title]="'attemptLaunch.recordTitle' | t"
        [summary]="'attemptLaunch.recordSummary' | t"
      >
        <div class="help-content">
          <p class="help__text">{{ 'attemptLaunch.recordBody' | t }}</p>
        </div>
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

      .help-content {
        padding-top: var(--space-4);
      }

      .help__list {
        display: flex;
        flex-direction: column;
        gap: var(--space-5);
        margin: 0 0 var(--space-6);
      }

      .help__list > div {
        padding-bottom: var(--space-5);
        border-bottom: 1px solid var(--tpi-border);
      }

      .help__list > div:last-child {
        padding-bottom: 0;
        border-bottom: 0;
      }

      .help__list dt {
        display: flex;
        align-items: flex-start;
        gap: var(--space-2);
        font-weight: 600;
        color: var(--tpi-text);
      }

      .help__list generic-icon {
        flex-shrink: 0;
        margin-top: var(--space-1);
        color: var(--tpi-warning);
      }

      .help__list dd {
        margin: var(--space-3) 0 0;
        max-width: 65ch;
        line-height: 1.65;
        color: var(--tpi-text-secondary);
      }

      .help-requirements {
        display: grid;
        gap: var(--space-5);
        margin: 0 0 var(--space-5);
        padding: 0;
        list-style: none;
      }

      .requirement {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        gap: var(--space-4);
      }

      .requirement + .requirement {
        padding-top: var(--space-5);
        border-top: 1px solid var(--tpi-border);
      }

      .requirement generic-icon {
        margin-top: var(--space-1);
        color: var(--tpi-primary);
      }

      .requirement dl {
        margin: 0;
      }

      .requirement dt {
        font-size: var(--fs-lead);
        font-weight: 600;
        color: var(--tpi-text);
      }

      .requirement dd {
        margin: var(--space-2) 0 0;
        line-height: 1.65;
        color: var(--tpi-text);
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
  protected readonly requirements = [
    { icon: 'home', label: 'os', value: 'requirementOs' },
    { icon: 'folder', label: 'docker', value: 'requirementDocker' },
    { icon: 'link', label: 'wsl', value: 'requirementWsl' },
    { icon: 'sliders', label: 'resources', value: 'requirementResources' },
  ] as const;

  /** Errors the terminal may print, each with what to do. */
  readonly troubles = input.required<readonly DockerRunTrouble[]>();
  /** Commands that tell whether Docker and WSL are ready, one per line. */
  readonly diagnostics = input.required<string>();
}
