import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCodeBlock,
  GenericDisclosure,
  GenericIcon,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { LaunchOsGuide } from '../../data-access/launch-os-guide';
import { LaunchOs } from '../launch-short-command/launch-short-command.component';

/** What the student does to download the app: open the terminal, paste, wait. */
const DOWNLOAD_STEPS = ['open', 'paste', 'wait'] as const;

/**
 * The two first levels of the launch wizard: what the computer needs and how to check it, and how
 * to download the app. The wizard owns the stage and the commands; this only lays them out.
 */
@Component({
  selector: 'app-launch-wizard-guide-step',
  imports: [GenericButton, GenericCallout, GenericCodeBlock, GenericDisclosure, GenericIcon, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './launch-wizard-guide-step.component.html',
  styleUrl: './launch-wizard-guide-step.component.css',
})
export class LaunchWizardGuideStepComponent {
  private readonly i18n = inject(I18nPort);

  /** The computer level (1) or the download level (2). */
  readonly level = input.required<1 | 2>();
  readonly guide = input.required<LaunchOsGuide>();
  readonly os = input.required<LaunchOs>();
  /** The command that downloads the app, or null when there is none to show. */
  readonly downloadCommand = input<string | null>(null);
  /** What the terminal looks like when the student pastes the command. */
  readonly terminalSample = input('');
  /** The student asked for the help drawer from the error link. */
  readonly helpRequested = output<void>();

  protected readonly downloadSteps = DOWNLOAD_STEPS;

  /**
   * @param part key of the text of the operating system
   * @returns the text, in the language in use
   */
  protected osText(part: string): string {
    return this.i18n.t(`attemptLaunch.wizard.os.${this.os()}.${part}`);
  }
}
