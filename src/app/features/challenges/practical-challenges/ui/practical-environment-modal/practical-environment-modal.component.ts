import { ChangeDetectionStrategy, Component, computed, inject, model, signal } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCodeBlock,
  GenericModal,
  GenericSkeleton,
  GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { errorStatus } from '../../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../../core/i18n';

import { PracticalEnvironmentService } from '../../data-access/practical-environment.service';
import { RunCommandShell, buildPullCommand } from '../../data-access/run-command';

/** Operating systems the download is explained for. */
type EnvironmentOs = 'windows' | 'macos' | 'linux';

/** In the order the tabs are shown. */
const ENVIRONMENTS: readonly EnvironmentOs[] = ['windows', 'macos', 'linux'];

/** Shell of each system, so the command is quoted the way its terminal expects. */
const SHELL_OF: Readonly<Record<EnvironmentOs, RunCommandShell>> = {
  windows: 'powershell',
  macos: 'bash',
  linux: 'bash',
};

/** What has to be installed before pulling, one dictionary key per line. */
const PREREQUISITES: Readonly<Record<EnvironmentOs, readonly string[]>> = {
  windows: ['windowsDocker', 'windowsTerminal'],
  macos: ['macDocker', 'macAppleSilicon'],
  linux: ['linuxDocker', 'linuxGroup'],
};

/**
 * "Entorno de prácticos": how to download the desktop app (IDE) the student solves practical
 * challenges with. The image is the general one of the platform, shared by every practical
 * challenge, so the same command works for any course; it is pinned by digest, never `latest`.
 *
 * It is mounted only while it is open, so the environment is read when the student asks for it
 * and not on every course screen. Prerequisites come before the command because Docker has to be
 * installed and running first; the copy button is the one of `GenericCodeBlock`.
 */
@Component({
  selector: 'app-practical-environment-modal',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCodeBlock,
    GenericModal,
    GenericSkeleton,
    GenericTabs,
    OverlayFocusDirective,
    TPipe,
  ],
  template: `
    <generic-modal
      [(open)]="open"
      size="lg"
      [title]="'practicalEnvironment.title' | t"
      [subtitle]="'practicalEnvironment.subtitle' | t"
      [closeLabel]="'common.actions.close' | t"
    >
      @if (loading()) {
        <generic-skeleton variant="card" [lines]="6" />
      } @else if (failed()) {
        <generic-callout tone="danger" [title]="'practicalEnvironment.errorTitle' | t">
          <p>{{ 'practicalEnvironment.errorBody' | t }}</p>
          <generic-button action variant="secondary" size="sm" (click)="service.reload()">
            {{ 'common.actions.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if (!command()) {
        <generic-callout tone="warning" [title]="'practicalEnvironment.missingTitle' | t">
          <p>
            {{
              (localImage()
                ? 'practicalEnvironment.localImageBody'
                : 'practicalEnvironment.missingBody'
              ) | t
            }}
          </p>
        </generic-callout>
      } @else {
        <generic-tabs [tabs]="tabs()" [(activeId)]="os" align="start" />

        <section class="os" [attr.aria-label]="'practicalEnvironment.tabs.' + os() | t">
          <h3 class="block-title">{{ 'practicalEnvironment.prerequisitesTitle' | t }}</h3>
          <ul class="prerequisites">
            @for (item of prerequisites(); track item) {
              <li>{{ item }}</li>
            }
          </ul>

          <p class="steps">{{ 'practicalEnvironment.steps' | t }}</p>

          <generic-code-block
            [code]="command()"
            [filename]="'practicalEnvironment.terminal.' + terminal() | t"
            [showCopyButton]="true"
            [copyFailedLabel]="'practicalEnvironment.copyFailed' | t"
            data-testid="environment-command"
          />

          <p class="version">
            {{ 'practicalEnvironment.version' | t: { image: imageName(), digest: digest() } }}
          </p>
        </section>
      }
    </generic-modal>
  `,
  styles: `
    :host {
      display: contents;
    }

    .os {
      display: grid;
      gap: var(--space-3, 0.75rem);
      margin-top: var(--space-3, 0.75rem);
      min-width: 0;
    }

    /* The command is clipped to the width of the dialog: the block scrolls inside, so the page
       and the dialog never scroll sideways and the copy button stays in its header. */
    .os generic-code-block {
      display: block;
      min-width: 0;
      max-width: 100%;
    }

    .block-title {
      margin: 0;
      font-size: var(--fs-small);
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--tpi-text-secondary);
    }

    .prerequisites {
      margin: 0;
      padding-left: 1.25rem;
    }

    .steps,
    .version {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PracticalEnvironmentModalComponent {
  private readonly i18n = inject(I18nPort);
  protected readonly service = inject(PracticalEnvironmentService);

  /** Two-way open state of the dialog. */
  readonly open = model(true);
  /** Operating system of the visible instructions. */
  protected readonly os = signal<EnvironmentOs>('windows');

  private readonly imageRef = computed(() =>
    (this.service.environment.value()?.imageRef ?? '').trim(),
  );
  /** The environment was not read yet. */
  protected readonly loading = computed(
    () => !this.service.environment.hasValue() && !this.service.environment.error(),
  );
  /** The environment could not be read: the callout offers the retry. A 404 means the service does
   * not expose the environment yet, which reads as "the image is not published", not as a failure. */
  protected readonly failed = computed(() => {
    const error = this.service.environment.error();
    return !!error && errorStatus(error) !== 404;
  });
  /** A local image of this computer can not be pulled: it is already there. */
  protected readonly localImage = computed(() => this.imageRef().startsWith('sha256:'));

  /** The `docker pull` of the system on screen, or empty while there is nothing to download. */
  protected readonly command = computed(() => {
    const ref = this.imageRef();
    return ref ? (buildPullCommand(ref, SHELL_OF[this.os()]) ?? '') : '';
  });

  /** Repository of the image, without the digest. */
  protected readonly imageName = computed(() => {
    const ref = this.imageRef();
    const at = ref.indexOf('@');
    return at > 0 ? ref.slice(0, at) : '';
  });

  /** Short digest, so the professor sees the version is pinned and not a moving tag. */
  protected readonly digest = computed(() => {
    const ref = this.imageRef();
    const at = ref.indexOf('@');
    const full = at >= 0 ? ref.slice(at + 1) : ref;
    return full.length > 19 ? `${full.slice(0, 19)}…` : full;
  });

  protected readonly terminal = computed(() =>
    this.os() === 'windows' ? 'powershell' : 'terminal',
  );

  protected readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return ENVIRONMENTS.map(id => ({ id, label: this.i18n.t(`practicalEnvironment.tabs.${id}`) }));
  });

  protected readonly prerequisites = computed(() => {
    this.i18n.lang();
    return PREREQUISITES[this.os()].map(key =>
      this.i18n.t(`practicalEnvironment.prerequisites.${key}`),
    );
  });
}
