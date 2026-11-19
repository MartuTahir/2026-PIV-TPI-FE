import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericCallout, GenericCodeBlock } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { LaunchOsGuide } from '../../data-access/launch-os-guide';
import { LaunchOs } from '../launch-short-command/launch-short-command.component';

/** The steps of the download, in order, under `attemptLaunch.wizard.download`. */
export const DOWNLOAD_STEPS = ['open', 'paste', 'wait'] as const;

/**
 * Second level of the launch wizard: the command that downloads the app for the picked operating
 * system, the steps to run it and a sample of what the terminal shows.
 */
@Component({
  selector: 'app-launch-download-stage',
  imports: [GenericCallout, GenericCodeBlock, TPipe],
  template: `
    @if (guide().note) {
      <generic-callout tone="warning" density="compact">
        <p>{{ osText('note') }}</p>
      </generic-callout>
    }
    <div class="s3c-cmd">
      <p class="small">{{ 'attemptLaunch.wizard.download.lead' | t }}</p>
      @if (command(); as value) {
        <generic-code-block
          appearance="terminal"
          [code]="value"
          [filename]="guide().terminal"
          [showCopyButton]="true"
          data-testid="pull-command"
        />
      } @else if (guide().launch === 'command') {
        <generic-callout tone="info" density="compact" data-testid="download-later">
          <p>{{ 'attemptLaunch.wizard.download.afterCode' | t }}</p>
        </generic-callout>
      } @else {
        <generic-callout tone="info" density="compact" data-testid="no-download">
          <p>{{ 'attemptLaunch.wizard.download.unavailable' | t }}</p>
        </generic-callout>
      }
    </div>
    <div class="s3c-cols">
      <ol class="s3c-steps">
        @for (step of steps; track step; let index = $index) {
          <li>
            <span class="n" aria-hidden="true">{{ index + 1 }}</span>
            <div>
              <b>{{ 'attemptLaunch.wizard.download.' + step | t }}</b>
              <small>{{ osText(step) }}</small>
            </div>
          </li>
        }
      </ol>
      <generic-code-block
        appearance="terminal"
        [code]="terminalSample()"
        [filename]="'attemptLaunch.wizard.download.sample' | t"
      />
    </div>
    <generic-callout tone="info" density="compact">
      <p>{{ osText('dlAlert') }}</p>
    </generic-callout>
  `,
  styleUrl: './launch-download-stage.component.css',
  host: { 'data-testid': 'stage-download' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaunchDownloadStageComponent {
  private readonly i18n = inject(I18nPort);

  /** The operating system the texts are written for. */
  readonly os = input.required<LaunchOs>();
  /** Download and launch details of that system. */
  readonly guide = input.required<LaunchOsGuide>();
  /** Command that downloads the app, or null while there is none to show. */
  readonly command = input<string | null>(null);

  protected readonly steps = DOWNLOAD_STEPS;
  /** What the terminal shows after the download, ending on its prompt. */
  protected readonly terminalSample = computed(() => {
    this.i18n.lang();
    return `${this.osText('term')}\n${this.guide().prompt} ▌`;
  });

  /**
   * Text of the picked system for one part of the stage.
   * @param part the part under `attemptLaunch.wizard.os.<id>`
   * @returns the translated text
   */
  protected osText(part: string): string {
    return this.i18n.t(`attemptLaunch.wizard.os.${this.os()}.${part}`);
  }
}
