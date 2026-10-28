import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';

import { PairingCode } from '../../data-access/assessment-pairing.models';
import { LaunchRuntime } from '../../data-access/launch-runtime';
import { LaunchState } from '../../data-access/launch-state';

import { LaunchFlowComponent } from './launch-flow.component';

const INSTALL = "curl -fsSL 'https://x.test/install-vm.sh' | sh";
const CODE: PairingCode = {
  code: 'ABCD-EFGH',
  expiresAt: '2999-01-01T00:00:00Z',
  launchUri: 'tpi-assessment-vm://pair?code=ABCD-EFGH',
};

/**
 * The macOS app in the launch flow: it is installed before a code is asked for (installing takes
 * longer than a code lasts), the code is asked for that app, the Keychain prompt is announced before
 * opening it, and a connected app reopens without a new code.
 */
describe('LaunchFlowComponent on macOS', () => {
  const i18n = spanishI18n();

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchFlowComponent],
      providers: [provideSpanishI18n()],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function render(
    state: LaunchState,
    platform: string,
    code: PairingCode | null = null,
  ): ComponentFixture<LaunchFlowComponent> {
    vi.spyOn(window.navigator, 'platform', 'get').mockReturnValue(platform);
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(platform);
    const fixture = TestBed.createComponent(LaunchFlowComponent);
    fixture.componentRef.setInput('state', state);
    fixture.componentRef.setInput('code', code);
    fixture.componentRef.setInput('macosInstallCommand', INSTALL);
    fixture.componentRef.setInput('canRequest', true);
    fixture.detectChanges();
    return fixture;
  }

  function host(fixture: ComponentFixture<LaunchFlowComponent>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the install command before asking for a code and asks it for the macOS app', () => {
    const fixture = render('empty', 'MacIntel');
    const requested: LaunchRuntime[] = [];
    fixture.componentInstance.requestCode.subscribe(runtime => requested.push(runtime));

    expect(
      host(fixture).querySelector('[data-testid="macos-install-before-code"]')?.textContent,
    ).toContain(INSTALL);
    host(fixture).querySelector<HTMLButtonElement>('[data-testid="request-command"]')?.click();

    expect(requested).toEqual(['vm']);
  });

  it('keeps Windows on the container app, without the Mac install step', () => {
    const fixture = render('empty', 'Win32');
    const requested: LaunchRuntime[] = [];
    fixture.componentInstance.requestCode.subscribe(runtime => requested.push(runtime));

    expect(host(fixture).querySelector('[data-testid="macos-install-before-code"]')).toBeNull();
    host(fixture).querySelector<HTMLButtonElement>('[data-testid="request-command"]')?.click();

    expect(requested).toEqual(['container']);
  });

  it('warns about the Keychain before the student opens the macOS app', () => {
    const fixture = render('live', 'MacIntel', CODE);

    expect(
      host(fixture).querySelector('[data-testid="short-macos-keychain"]')?.textContent,
    ).toContain(i18n.t('attemptLaunch.shortCommand.macos.keychainTitle'));
  });

  it('reopens a connected macOS app without asking for a new code', () => {
    const fixture = render('connected', 'MacIntel', CODE);
    let reopened = 0;
    fixture.componentInstance.openMacosApp.subscribe(() => (reopened += 1));

    host(fixture).querySelector<HTMLElement>('[data-testid="reopen-macos-app"] button')?.click();

    expect(reopened).toBe(1);
    expect(host(fixture).querySelector('[data-testid="request-command"]')).toBeNull();
  });
});
