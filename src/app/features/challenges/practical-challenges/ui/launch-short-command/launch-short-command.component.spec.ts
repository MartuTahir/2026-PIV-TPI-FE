import { afterEach, describe, expect, it, vi } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';

import { LaunchShortCommandComponent, detectLaunchOs } from './launch-short-command.component';

const WINDOWS = "irm 'https://x.test/run.ps1?code=7KQX-M2XP' | iex";
const UNIX = "curl -fsSL 'https://x.test/run.sh?code=7KQX-M2XP' | sh";

describe('detectLaunchOs', () => {
  it('recognises Windows, Linux and macOS', () => {
    expect(detectLaunchOs({ platform: 'Win32', userAgent: 'Mozilla/5.0 (Windows NT 10.0)' })).toBe(
      'windows',
    );
    expect(
      detectLaunchOs({ platform: 'Linux x86_64', userAgent: 'Mozilla/5.0 (X11; Linux)' }),
    ).toBe('linux');
    expect(detectLaunchOs({ platform: 'MacIntel', userAgent: 'Mozilla/5.0 (Macintosh)' })).toBe(
      'macos',
    );
  });

  it('falls back to Windows when the navigator is missing, empty or a phone', () => {
    expect(detectLaunchOs(undefined)).toBe('windows');
    expect(detectLaunchOs(null)).toBe('windows');
    expect(detectLaunchOs({})).toBe('windows');
    expect(detectLaunchOs({ userAgent: 'Mozilla/5.0 (Linux; Android 14)' })).toBe('windows');
    expect(
      detectLaunchOs({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17 like Mac OS X)' }),
    ).toBe('windows');
  });
});

describe('LaunchShortCommandComponent', () => {
  const i18n = spanishI18n();

  afterEach(() => vi.restoreAllMocks());

  function render(
    inputs: { windows?: string | null; unix?: string | null; platform?: string } = {},
  ): ComponentFixture<LaunchShortCommandComponent> {
    if (inputs.platform !== undefined) {
      vi.spyOn(window.navigator, 'platform', 'get').mockReturnValue(inputs.platform);
      vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(inputs.platform);
    }
    TestBed.configureTestingModule({
      imports: [LaunchShortCommandComponent],
      providers: [provideSpanishI18n()],
    });
    const fixture = TestBed.createComponent(LaunchShortCommandComponent);
    fixture.componentRef.setInput('windowsCommand', inputs.windows ?? null);
    fixture.componentRef.setInput('unixCommand', inputs.unix ?? null);
    fixture.detectChanges();
    return fixture;
  }

  function host(fixture: ComponentFixture<LaunchShortCommandComponent>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function text(fixture: ComponentFixture<LaunchShortCommandComponent>): string {
    return host(fixture).textContent?.replace(/\s+/g, ' ') ?? '';
  }

  function pick(fixture: ComponentFixture<LaunchShortCommandComponent>, label: string): void {
    const option = Array.from(
      host(fixture).querySelectorAll<HTMLElement>('button, [role="radio"]'),
    ).find(element => element.textContent?.trim() === label);
    expect(option).toBeDefined();
    option?.click();
    fixture.detectChanges();
  }

  it('shows the title and the three operating systems', () => {
    const fixture = render({ windows: WINDOWS, unix: UNIX, platform: 'Win32' });

    const content = text(fixture);
    expect(content).toContain(i18n.t('attemptLaunch.shortCommand.title'));
    expect(content).toContain(i18n.t('attemptLaunch.shortCommand.os.windows'));
    expect(content).toContain(i18n.t('attemptLaunch.shortCommand.os.linux'));
    expect(content).toContain(i18n.t('attemptLaunch.shortCommand.os.macos'));
  });

  it('defaults to the detected system: Windows command with a copy button', () => {
    const fixture = render({ windows: WINDOWS, unix: UNIX, platform: 'Win32' });

    const block = host(fixture).querySelector('[data-testid="short-command-code"]');
    expect(block?.textContent).toContain(WINDOWS);
    expect(block?.textContent).not.toContain(UNIX);
    expect(block?.querySelector('button')).not.toBeNull();
    expect(text(fixture)).toContain(i18n.t('attemptLaunch.shortCommand.whatItDoes'));
    expect(host(fixture).querySelector('[data-testid="short-linux-note"]')).toBeNull();
  });

  it('defaults to Linux when the browser says so, with the experimental note', () => {
    const fixture = render({ windows: WINDOWS, unix: UNIX, platform: 'Linux x86_64' });

    const block = host(fixture).querySelector('[data-testid="short-command-code"]');
    expect(block?.textContent).toContain(UNIX);
    expect(text(fixture)).toContain(i18n.t('attemptLaunch.shortCommand.linuxExperimental'));
  });

  it('defaults to macOS with the unsupported message and no command', () => {
    const fixture = render({ windows: WINDOWS, unix: UNIX, platform: 'MacIntel' });

    expect(host(fixture).querySelector('[data-testid="short-command-code"]')).toBeNull();
    expect(host(fixture).querySelector('[data-testid="short-macos"]')?.textContent).toContain(
      i18n.t('attemptLaunch.shortCommand.macosUnsupported'),
    );
  });

  it('lets the student switch the system', () => {
    const fixture = render({ windows: WINDOWS, unix: UNIX, platform: 'Win32' });

    pick(fixture, i18n.t('attemptLaunch.shortCommand.os.linux'));
    expect(
      host(fixture).querySelector('[data-testid="short-command-code"]')?.textContent,
    ).toContain(UNIX);

    pick(fixture, i18n.t('attemptLaunch.shortCommand.os.macos'));
    expect(host(fixture).querySelector('[data-testid="short-macos"]')).not.toBeNull();

    pick(fixture, i18n.t('attemptLaunch.shortCommand.os.windows'));
    expect(
      host(fixture).querySelector('[data-testid="short-command-code"]')?.textContent,
    ).toContain(WINDOWS);
  });

  it('says there is no command for a system the backend did not send one for', () => {
    const fixture = render({ windows: WINDOWS, unix: null, platform: 'Linux x86_64' });

    expect(host(fixture).querySelector('[data-testid="short-command-code"]')).toBeNull();
    expect(host(fixture).querySelector('[data-testid="short-unavailable"]')).not.toBeNull();
  });
});
