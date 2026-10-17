import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import { GenericCodeBlock, GenericSegmented } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

/** Operating systems the student can pick for the short command. */
export type LaunchOs = 'windows' | 'linux' | 'macos';

const LAUNCH_OS_IDS: readonly LaunchOs[] = ['windows', 'linux', 'macos'];

/** Minimal slice of `Navigator` used to guess the operating system. */
export interface NavigatorLike {
  readonly userAgent?: string;
  readonly platform?: string;
}

/**
 * Guesses the student's operating system from the browser. It is only a default: the student can
 * change it. Anything unknown (phones, SSR, tests) falls back to Windows, the supported platform.
 * @param navigatorLike browser navigator, or null/undefined when there is none
 * @returns the guessed operating system
 */
export function detectLaunchOs(navigatorLike: NavigatorLike | null | undefined): LaunchOs {
  const hint = `${navigatorLike?.platform ?? ''} ${navigatorLike?.userAgent ?? ''}`.toLowerCase();
  if (/android|iphone|ipad|ipod/.test(hint)) {
    return 'windows';
  }
  if (hint.includes('mac')) {
    return 'macos';
  }
  if (/linux|x11|cros/.test(hint)) {
    return 'linux';
  }
  return 'windows';
}

/**
 * Presentational short launch command: one line that pulls the pinned image and starts the app,
 * per operating system. Windows and Linux get a command with a copy button; macOS is not supported
 * yet and only gets a message. The container decides when to render it (never with an expired
 * code), so it owns no expiry logic.
 */
@Component({
  selector: 'app-launch-short-command',
  imports: [GenericCodeBlock, GenericSegmented, TPipe],
  template: `
    <section class="short" aria-labelledby="launch-short-title" data-testid="short-command">
      <header class="short__head">
        <h3 id="launch-short-title" class="short__title">
          {{ 'attemptLaunch.shortCommand.title' | t }}
        </h3>
        <generic-segmented
          [options]="osOptions()"
          [value]="os()"
          (valueChange)="onOs($event)"
          [label]="'attemptLaunch.shortCommand.osLabel' | t"
        />
      </header>

      @switch (os()) {
        @case ('macos') {
          <p class="short__note" data-testid="short-macos">
            {{ 'attemptLaunch.shortCommand.macosUnsupported' | t }}
          </p>
        }
        @default {
          @if (command(); as current) {
            <generic-code-block
              [code]="current"
              [language]="os() === 'windows' ? 'powershell' : 'bash'"
              [showCopyButton]="true"
              data-testid="short-command-code"
            />
            @if (os() === 'linux') {
              <p class="short__note" data-testid="short-linux-note">
                {{ 'attemptLaunch.shortCommand.linuxExperimental' | t }}
              </p>
            }
            <p class="short__note">{{ 'attemptLaunch.shortCommand.whatItDoes' | t }}</p>
          } @else {
            <p class="short__note" data-testid="short-unavailable">
              {{ 'attemptLaunch.shortCommand.unavailable' | t }}
            </p>
          }
        }
      }
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }

      .short {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        min-width: 0;
      }

      .short__head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem 1rem;
      }

      .short__title {
        margin: 0;
        font-size: var(--fs-body);
        font-weight: 600;
      }

      .short__note {
        margin: 0;
        max-width: 56ch;
        font-size: var(--fs-small);
        color: var(--tpi-text-secondary);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaunchShortCommandComponent {
  private readonly document = inject(DOCUMENT);
  private readonly i18n = inject(I18nPort);

  /** One-line command for Windows (PowerShell), or null when the backend sent none. */
  readonly windowsCommand = input<string | null | undefined>(null);
  /** One-line command for Linux, or null when the backend sent none. */
  readonly unixCommand = input<string | null | undefined>(null);

  private readonly picked = signal<LaunchOs | null>(null);
  private readonly detected = detectLaunchOs(this.document.defaultView?.navigator);

  /** Operating system shown: the student's pick, or the guess from the browser. */
  protected readonly os = computed(() => this.picked() ?? this.detected);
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

  protected onOs(value: string): void {
    const picked = LAUNCH_OS_IDS.find(id => id === value);
    if (picked) {
      this.picked.set(picked);
    }
  }
}
