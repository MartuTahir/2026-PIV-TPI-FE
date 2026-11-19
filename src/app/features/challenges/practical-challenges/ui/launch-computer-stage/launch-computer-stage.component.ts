import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton, GenericCodeBlock, GenericDisclosure, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { LaunchOsGuide } from '../../data-access/launch-os-guide';

/**
 * First level of the launch wizard: what the computer needs, the commands that check it is ready
 * and a way to the help when one of them fails.
 */
@Component({
  selector: 'app-launch-computer-stage',
  imports: [GenericButton, GenericCodeBlock, GenericDisclosure, GenericIcon, TPipe],
  template: `
    <section class="s2-sec">
      <h3>{{ 'attemptLaunch.wizard.computer.need' | t }}</h3>
      <ul class="req">
        @for (req of guide().requirements; track req.key) {
          <li>
            <generic-icon [name]="req.icon" [size]="16" />
            <span>{{ 'attemptLaunch.' + req.key | t }}</span>
          </li>
        }
      </ul>
    </section>
    <section class="s2-sec">
      <h3>{{ 'attemptLaunch.wizard.computer.verify' | t }}</h3>
      <p class="small">{{ 'attemptLaunch.wizard.computer.verifyIntro' | t }}</p>
      <generic-code-block
        appearance="terminal"
        [code]="guide().diagnostics"
        [filename]="guide().terminal"
        [showCopyButton]="true"
        data-testid="diagnostics"
      />
      <p class="small">
        {{ 'attemptLaunch.wizard.computer.errorLead' | t }}
        <generic-button variant="link" size="sm" (click)="openHelp.emit()">
          {{ 'attemptLaunch.wizard.computer.errorLink' | t }}
        </generic-button>
      </p>
    </section>
    <generic-disclosure density="compact" [title]="'attemptLaunch.wizard.computer.recordTitle' | t">
      <p class="small">{{ 'attemptLaunch.wizard.computer.recordBody' | t }}</p>
    </generic-disclosure>
  `,
  styleUrl: './launch-computer-stage.component.css',
  host: { 'data-testid': 'stage-computer' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaunchComputerStageComponent {
  /** Requirements and checks of the picked operating system. */
  readonly guide = input.required<LaunchOsGuide>();
  /** The student asks for the help, because a check failed. */
  readonly openHelp = output<void>();
}
