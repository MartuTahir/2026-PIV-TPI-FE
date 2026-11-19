import type { GenericIconName } from '@2026-p4-fe/ui';

import { LaunchOs } from '../ui/launch-short-command/launch-short-command.component';

/** One requirement of the computer: its icon and its dictionary key (under `attemptLaunch`). */
export interface LaunchOsRequirement {
  readonly icon: GenericIconName;
  readonly key: string;
}

/** What the computer, download and link stages show for one operating system. */
export interface LaunchOsGuide {
  /** Requirements of the computer, in order. */
  readonly requirements: readonly LaunchOsRequirement[];
  /** Commands that tell whether the computer is ready. */
  readonly diagnostics: string;
  /** Name of the terminal, as the code block header shows it. */
  readonly terminal: string;
  /** Prompt the sample of the terminal ends with. */
  readonly prompt: string;
  /**
   * How the app is started with the code: a command pasted in the terminal, or the installed app
   * opened with the code already loaded.
   */
  readonly launch: 'command' | 'app';
  /** Whether the stages carry a warning of their own for this system. */
  readonly note: boolean;
}

/**
 * Requirements, checks and the way to start the app per operating system. Windows and Linux run
 * the app in a container, so both download an image and paste a command with the code; macOS runs
 * it in a virtual machine of its own app, installed once and opened with the code already loaded.
 * The texts live in the dictionary under `attemptLaunch.wizard.os.<id>`.
 */
export const LAUNCH_OS_GUIDE: Readonly<Record<LaunchOs, LaunchOsGuide>> = {
  windows: {
    requirements: [
      { icon: 'home', key: 'requirementOs' },
      { icon: 'folder', key: 'requirementDocker' },
      { icon: 'link', key: 'requirementWsl' },
      { icon: 'sliders', key: 'requirementResources' },
    ],
    diagnostics: 'docker version\nwsl --version',
    terminal: 'PowerShell',
    prompt: 'PS C:\\>',
    launch: 'command',
    note: false,
  },
  linux: {
    requirements: [
      { icon: 'home', key: 'wizard.os.linux.reqs.0' },
      { icon: 'folder', key: 'wizard.os.linux.reqs.1' },
      { icon: 'link', key: 'wizard.os.linux.reqs.2' },
      { icon: 'sliders', key: 'wizard.os.linux.reqs.3' },
    ],
    diagnostics: 'docker version\necho $DISPLAY',
    terminal: 'Terminal',
    prompt: '$',
    launch: 'command',
    note: true,
  },
  macos: {
    requirements: [
      { icon: 'home', key: 'wizard.os.macos.reqs.0' },
      { icon: 'folder', key: 'wizard.os.macos.reqs.1' },
      { icon: 'sliders', key: 'wizard.os.macos.reqs.2' },
      { icon: 'link', key: 'wizard.os.macos.reqs.3' },
    ],
    diagnostics: 'sw_vers -productVersion\nuname -m\ndf -h ~ | tail -1',
    terminal: 'Terminal',
    prompt: '$',
    launch: 'app',
    note: false,
  },
};
