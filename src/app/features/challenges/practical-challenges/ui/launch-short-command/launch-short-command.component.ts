import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';

import { GenericButton, GenericCallout, GenericCodeBlock, GenericSegmented } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

/** Operating systems the student can pick for the short command. */
export type LaunchOs = 'windows' | 'linux' | 'macos';

/** Every system the page offers, in the order it shows them. */
export const LAUNCH_OS_IDS: readonly LaunchOs[] = ['windows', 'linux', 'macos'];

/** Minimal slice of `Navigator` used to guess the operating system. */
interface NavigatorLike {
  readonly userAgent?: string;
  readonly platform?: string;
  readonly maxTouchPoints?: number;
}

/**
 * Guesses the student's operating system from the browser. It is only a default: the student can
 * change it. Anything that cannot run the desktop app (phones, tablets, ChromeOS) or that is
 * unknown (SSR, tests) falls back to Windows, the supported platform.
 * @param navigatorLike browser navigator, or null/undefined when there is none
 * @returns the guessed operating system
 */
export function detectLaunchOs(navigatorLike: NavigatorLike | null | undefined): LaunchOs {
  const hint = `${navigatorLike?.platform ?? ''} ${navigatorLike?.userAgent ?? ''}`.toLowerCase();
  if (/android|iphone|ipad|ipod|cros/.test(hint)) {
    return 'windows';
  }
  if (hint.includes('mac')) {
    // iPadOS reports a desktop Mac; only a touch screen gives it away.
    return (navigatorLike?.maxTouchPoints ?? 0) > 1 ? 'windows' : 'macos';
  }
  if (/linux|x11/.test(hint)) {
    return 'linux';
  }
  return 'windows';
}

/**
 * Presentational short launch command, per operating system. On Windows and Linux it is one line that
 * pulls the pinned image and starts the container app. On macOS the student installs the native
 * app once and opens it with the pairing link. The container decides when to
 * render it (never with an expired code), so it owns no expiry logic.
 */
@Component({
  selector: 'app-launch-short-command',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCodeBlock,
    GenericSegmented,
    NgTemplateOutlet,
    TPipe,
  ],
  template: `
    <section class="short" aria-labelledby="launch-short-title" data-testid="short-command">
      <header class="short-head">
        <!-- The panel heading already names the moment: this one only orders the page for readers. -->
        <h3 id="launch-short-title" class="tpi-sr-only">
          {{ 'attemptLaunch.shortCommand.title' | t }}
        </h3>
        <generic-segmented
          [options]="osOptions()"
          [value]="os()"
          (valueChange)="onOs($event)"
          [label]="'attemptLaunch.shortCommand.osLabel' | t"
        />
      </header>
      <!-- Politely announces the system the command now shown is for. -->
      <p class="tpi-sr-only" aria-live="polite" data-testid="short-announcement">
        @if (picked(); as chosen) {
          {{ 'attemptLaunch.shortCommand.shown' | t: { os: osLabel(chosen) } }}
        }
      </p>

      @if (os() === 'macos') {
        <ng-container [ngTemplateOutlet]="macosInstall" />
        <p class="short-note">{{ 'attemptLaunch.shortCommand.macos.open' | t }}</p>
        @if (macosLaunchUri()) {
          <generic-callout
            tone="info"
            [live]="false"
            [title]="'attemptLaunch.shortCommand.macos.keychainTitle' | t"
            data-testid="short-macos-keychain"
          >
            <p>{{ 'attemptLaunch.shortCommand.macos.keychainBody' | t }}</p>
          </generic-callout>
          <div>
            <generic-button
              variant="primary"
              (click)="openMacosApp()"
              data-testid="short-macos-open"
            >
              {{ 'attemptLaunch.shortCommand.macos.openButton' | t }}
            </generic-button>
          </div>
        }
        @if (pairingCode(); as code) {
          <p class="short-note" data-testid="short-macos-code">
            {{ 'attemptLaunch.shortCommand.macos.typeCode' | t: { code } }}
          </p>
        }
      } @else {
        @if (command(); as current) {
          <generic-code-block
            [code]="current"
            [filename]="os() === 'windows' ? 'PowerShell' : 'Terminal'"
            [showCopyButton]="true"
            data-testid="short-command-code"
          />
          @if (os() === 'linux') {
            <p class="short-note" data-testid="short-linux-note">
              {{ 'attemptLaunch.shortCommand.linuxExperimental' | t }}
            </p>
          }
        } @else {
          <p class="short-note" data-testid="short-unavailable">
            {{ 'attemptLaunch.shortCommand.unavailable' | t }}
          </p>
        }
      }
    </section>

    <ng-template #macosInstall>
      <p class="short-note" data-testid="short-macos">
        {{ 'attemptLaunch.shortCommand.macos.intro' | t }}
      </p>
      <p class="short-note">{{ 'attemptLaunch.shortCommand.macos.install' | t }}</p>
      @if (macosInstallCommand(); as install) {
        <generic-code-block
          [code]="install"
          filename="Terminal"
          [showCopyButton]="true"
          data-testid="short-macos-install"
        />
        <p class="short-note">{{ 'attemptLaunch.shortCommand.macos.installed' | t }}</p>
      } @else {
        <p class="short-note" data-testid="short-macos-unpublished">
          {{ 'attemptLaunch.shortCommand.macos.unpublished' | t }}
        </p>
      }
    </ng-template>
  `,
  styleUrl: './launch-short-command.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaunchShortCommandComponent {
  private readonly document = inject(DOCUMENT);
  private readonly i18n = inject(I18nPort);

  /** One-line command for Windows (PowerShell), or null when the backend sent none. */
  readonly windowsCommand = input<string | null | undefined>(null);

  /** One-line command for Linux, or null when the backend sent none. */
  readonly unixCommand = input<string | null | undefined>(null);

  /** One-line command that installs the macOS app, or null while it is not published. */
  readonly macosInstallCommand = input<string | null | undefined>(null);

  /** Link that opens the macOS app on the attempt, or null when there is none. */
  readonly macosLaunchUri = input<string | null | undefined>(null);

  /** The pairing code, which the student can also type in the macOS app. */
  readonly pairingCode = input<string | null | undefined>(null);

  /**
   * The system the student picked, or null while the default applies. Two-way so the parent can
   * keep it when this component is destroyed (for example while the code is expired).
   */
  readonly picked = model<LaunchOs | null>(null);
  private readonly detected = detectLaunchOs(this.document.defaultView?.navigator);

  /** Operating system shown: the student's pick, or the guess from the browser. */
  protected readonly os = computed(() => this.picked() ?? this.defaultOs());
  /** The guess from the browser, moved to the system that has a command when the guess has none. */
  private readonly defaultOs = computed((): LaunchOs => {
    const windows = this.windowsCommand();
    const unix = this.unixCommand();
    if (this.detected === 'windows' && !windows && unix) {
      return 'linux';
    }
    if (this.detected === 'linux' && !unix && windows) {
      return 'windows';
    }
    return this.detected;
  });
  protected readonly osOptions = computed(() => {
    this.i18n.lang();
    return LAUNCH_OS_IDS.map(id => ({
      value: id,
      label: this.i18n.t(`attemptLaunch.shortCommand.os.${id}`),
    }));
  });
  protected readonly command = computed(() =>
    this.os() === 'windows' ? this.windowsCommand() : this.unixCommand(),
  );

  protected osLabel(id: LaunchOs): string {
    return this.i18n.t(`attemptLaunch.shortCommand.os.${id}`);
  }

  /** Opens the macOS app: a custom scheme, so it is navigated to rather than bound to an `href`. */
  protected openMacosApp(): void {
    const uri = this.macosLaunchUri();
    if (uri) {
      this.document.defaultView?.location.assign(uri);
    }
  }

  protected onOs(value: string): void {
    const picked = LAUNCH_OS_IDS.find(id => id === value);
    if (picked) {
      this.picked.set(picked);
    }
  }
}
