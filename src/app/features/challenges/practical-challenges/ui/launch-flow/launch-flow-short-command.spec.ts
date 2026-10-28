import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';

import { PairingCode } from '../../data-access/assessment-pairing.models';
import { LaunchState } from '../../data-access/launch-state';

import { LaunchFlowComponent } from './launch-flow.component';
import { disclosureToggle, isDisclosureOpen } from '../../../../../testing/disclosure.testing';

const BASE_CODE: PairingCode = {
  code: 'ABCD-EFGH',
  expiresAt: '2999-01-01T00:00:00Z',
  launchUri: 'tpi-assessment://pair?code=ABCD-EFGH',
};
const WINDOWS = "irm 'https://x.test/run.ps1?code=ABCD-EFGH' | iex";
const UNIX = "curl -fsSL 'https://x.test/run.sh?code=ABCD-EFGH' | sh";
const PULL = 'docker pull ghcr.io/example/app@sha256:abc';
const RUN = { ok: true, value: 'docker run tpi-desktop' } as const;

/**
 * The short launch command inside the flow. With one, it leads and the long command folds into a
 * disclosure; without one the screen is the plain long flow.
 */
describe('LaunchFlowComponent short command', () => {
  const i18n = spanishI18n();

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchFlowComponent],
      providers: [provideSpanishI18n()],
    });
  });

  function render(state: LaunchState, code: PairingCode | null): HTMLElement {
    const fixture: ComponentFixture<LaunchFlowComponent> =
      TestBed.createComponent(LaunchFlowComponent);
    fixture.componentRef.setInput('state', state);
    fixture.componentRef.setInput('shell', 'powershell');
    fixture.componentRef.setInput('shells', [
      { id: 'powershell', label: 'PowerShell' },
      { id: 'cmd', label: 'cmd' },
    ]);
    fixture.componentRef.setInput('pullCommand', PULL);
    fixture.componentRef.setInput('runCommand', RUN);
    fixture.componentRef.setInput('code', code);
    fixture.componentRef.setInput('canRequest', true);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function renderFixture(
    state: LaunchState,
    code: PairingCode | null,
  ): ComponentFixture<LaunchFlowComponent> {
    const fixture = TestBed.createComponent(LaunchFlowComponent);
    fixture.componentRef.setInput('state', state);
    fixture.componentRef.setInput('shell', 'powershell');
    fixture.componentRef.setInput('shells', [
      { id: 'powershell', label: 'PowerShell' },
      { id: 'cmd', label: 'cmd' },
    ]);
    fixture.componentRef.setInput('pullCommand', PULL);
    fixture.componentRef.setInput('runCommand', RUN);
    fixture.componentRef.setInput('code', code);
    fixture.componentRef.setInput('canRequest', true);
    fixture.detectChanges();
    return fixture;
  }

  const short = (host: HTMLElement): Element | null =>
    host.querySelector('[data-testid="short-command"]');
  const disclosure = (host: HTMLElement): HTMLElement | null =>
    host.querySelector('[data-testid="full-command"]');
  const terminalGroup = (host: HTMLElement): Element | null =>
    host.querySelector(`[role="group"][aria-label="${i18n.t('attemptLaunch.terminalLabel')}"]`);
  const osGroup = (host: HTMLElement): Element | null =>
    host.querySelector(
      `[role="group"][aria-label="${i18n.t('attemptLaunch.shortCommand.osLabel')}"]`,
    );

  /**
   * Time-independent description of the plain long flow. Countdown text and any attribute derived
   * from the wall clock are deliberately left out so the signature stays stable across runs.
   * @param host root element of a rendered flow
   * @returns the presence and ordered structure the long flow is expected to keep
   */
  function longFlowSignature(host: HTMLElement): unknown {
    return {
      shortCommand: short(host) !== null,
      osSelector: osGroup(host) !== null,
      fullCommandDisclosure: disclosure(host) !== null,
      terminalSelectorInPicker:
        host.querySelector('.terminal-picker')?.contains(terminalGroup(host)) ?? false,
      stepIds: Array.from(host.querySelectorAll('ol.steps > li')).map(step =>
        step.getAttribute('data-step'),
      ),
      pullCommands: host.querySelectorAll('[data-testid="pull-command"]').length,
      runCommands: host.querySelectorAll('[data-testid="run-command"]').length,
      waitingLines: host.querySelectorAll('[data-testid="waiting"]').length,
      pairCodeDisclosures: host.querySelectorAll('[data-testid="pair-code"]').length,
      countdownTimers: host.querySelectorAll('generic-countdown-timer').length,
    };
  }

  describe('without a short command', () => {
    it('shows the long flow: terminal selector above the steps, steps visible, no wrapper', () => {
      const host = render('live', BASE_CODE);

      expect(short(host)).toBeNull();
      expect(osGroup(host)).toBeNull();
      expect(disclosure(host)).toBeNull();
      expect(host.querySelector('.terminal-picker')?.contains(terminalGroup(host))).toBe(true);
      expect(host.querySelector('ol.steps')).not.toBeNull();
      expect(host.querySelector('[data-testid="pull-command"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="run-command"]')).not.toBeNull();
      expect(host.querySelectorAll('generic-disclosure').length).toBe(0);
    });

    it('keeps the long flow structure of the launch screen', () => {
      const host = render('live', BASE_CODE);

      const ids = Array.from(host.querySelectorAll('ol.steps > li')).map(step =>
        step.getAttribute('data-step'),
      );
      expect(ids).toEqual(['pull', 'run', 'consent']);
      expect(host.querySelector('[data-step="run"] .step-title')?.textContent).toContain(
        i18n.t('attemptLaunch.stepTitle.run'),
      );
      expect(host.querySelectorAll('.step-validity').length).toBe(1);
      expect(host.querySelector('[data-step="run"] .step-validity')).not.toBeNull();
      expect(host.querySelectorAll('[data-testid="waiting"]').length).toBe(1);
      expect(host.querySelector('[data-step="consent"] [data-testid="waiting"]')).not.toBeNull();
      // The code to type in an open app lives in the help, not in the flow.
      expect(host.querySelectorAll('[data-testid="pair-code"]').length).toBe(0);
      expect(host.querySelector('.terminal-picker')?.contains(terminalGroup(host))).toBe(true);
      expect(host.querySelector('.flow > .flow-text')).not.toBeNull();
      expect(host.querySelector('generic-disclosure [role="group"]')).toBeNull();
    });

    it('renders the same markup for absent, null and empty commands', () => {
      const absent = longFlowSignature(render('live', BASE_CODE));

      expect(
        longFlowSignature(
          render('live', { ...BASE_CODE, windowsLaunchCommand: null, unixLaunchCommand: null }),
        ),
      ).toEqual(absent);
      expect(
        longFlowSignature(
          render('live', { ...BASE_CODE, windowsLaunchCommand: '', unixLaunchCommand: '' }),
        ),
      ).toEqual(absent);
    });
  });

  describe('with a short command', () => {
    const withBoth: PairingCode = {
      ...BASE_CODE,
      windowsLaunchCommand: WINDOWS,
      unixLaunchCommand: UNIX,
    };

    it('leads with a single OS selector and the short command', () => {
      const host = render('live', withBoth);

      expect(short(host)).not.toBeNull();
      expect(host.querySelectorAll(`[role="group"]`).length).toBe(2);
      expect(osGroup(host)).not.toBeNull();
      expect(short(host)?.contains(osGroup(host))).toBe(true);
    });

    it('folds the terminal selector and the long steps into a collapsed disclosure', () => {
      const host = render('live', withBoth);
      const full = disclosure(host);

      expect(full?.textContent).toContain(i18n.t('attemptLaunch.fullCommand.title'));
      expect(isDisclosureOpen(full)).toBe(false);
      expect(full?.contains(terminalGroup(host))).toBe(true);
      expect(host.querySelector('.flow-head')?.contains(terminalGroup(host))).toBe(false);
      expect(full?.querySelector('ol.steps')).not.toBeNull();
      expect(full?.querySelector('[data-testid="pull-command"]')).not.toBeNull();
      expect(full?.querySelector('[data-testid="run-command"]')).not.toBeNull();
      expect(short(host)?.contains(full)).toBe(false);
    });

    it('explains when to use the full command in the closed disclosure', () => {
      const host = render('live', withBoth);

      expect(isDisclosureOpen(disclosure(host))).toBe(false);
      expect(disclosure(host)?.textContent).toContain(i18n.t('attemptLaunch.fullCommand.hint'));
    });

    it('keeps the code validity and a way to ask for another code outside the disclosure', () => {
      const host = render('live', withBoth);

      const requests = host.querySelectorAll('[data-testid="request-command"]');
      expect(requests.length).toBe(1);
      expect(disclosure(host)?.contains(requests[0])).toBe(false);
      expect(host.querySelectorAll('generic-countdown-timer').length).toBe(1);
      expect(disclosure(host)?.querySelector('generic-countdown-timer')).toBeNull();
    });

    it('shows the waiting line once, outside the disclosure', () => {
      const host = render('live', withBoth);

      const waiting = host.querySelectorAll('[data-testid="waiting"]');
      expect(waiting.length).toBe(1);
      expect(disclosure(host)?.contains(waiting[0])).toBe(false);
      expect(short(host)?.contains(waiting[0])).toBe(false);
    });

    it('links the hint to the disclosure', () => {
      const host = render('live', withBoth);
      const hintId = disclosureToggle(disclosure(host))?.getAttribute('aria-describedby');

      expect(hintId).toBeTruthy();
      expect(host.querySelector(`#${hintId}`)?.textContent?.trim()).toBe(
        i18n.t('attemptLaunch.fullCommand.hint'),
      );
    });

    it('works with only one of the two commands', () => {
      const host = render('live', { ...BASE_CODE, unixLaunchCommand: UNIX });

      expect(short(host)).not.toBeNull();
      expect(disclosure(host)).not.toBeNull();
    });

    it('uses the native-app steps on macOS and omits the full-command disclosure', () => {
      const fixture = renderFixture('live', withBoth);
      const macos = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
      ).find(
        button => button.textContent?.trim() === i18n.t('attemptLaunch.shortCommand.os.macos'),
      );
      macos?.click();
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      const steps = Array.from(host.querySelectorAll('.quick-steps li'));

      expect(steps.map(step => step.getAttribute('data-step'))).toEqual([
        'install',
        'open',
        'start',
      ]);
      expect(steps[0]?.textContent).toContain(
        i18n.t('attemptLaunch.quickStepsMacos.install.title'),
      );
      expect(steps[1]?.textContent).toContain(i18n.t('attemptLaunch.quickStepsMacos.open.body'));
      expect(disclosure(host)).toBeNull();
    });

    it('shows the plain long flow once the code expired', () => {
      const host = render('expired', withBoth);

      expect(short(host)).toBeNull();
      expect(disclosure(host)).toBeNull();
      expect(host.querySelector('.terminal-picker')?.contains(terminalGroup(host))).toBe(true);
      expect(host.querySelector('[data-testid="request-command"]')).not.toBeNull();
    });

    describe('across code changes', () => {
      function mount(code: PairingCode): ComponentFixture<LaunchFlowComponent> {
        const fixture = TestBed.createComponent(LaunchFlowComponent);
        fixture.componentRef.setInput('state', 'live');
        fixture.componentRef.setInput('shell', 'powershell');
        fixture.componentRef.setInput('shells', [{ id: 'powershell', label: 'PowerShell' }]);
        fixture.componentRef.setInput('pullCommand', PULL);
        fixture.componentRef.setInput('runCommand', RUN);
        fixture.componentRef.setInput('code', code);
        fixture.componentRef.setInput('canRequest', true);
        fixture.detectChanges();
        return fixture;
      }
      const el = (fixture: ComponentFixture<LaunchFlowComponent>): HTMLElement =>
        fixture.nativeElement as HTMLElement;
      const choose = (fixture: ComponentFixture<LaunchFlowComponent>, label: string): void => {
        Array.from(el(fixture).querySelectorAll('button'))
          .find(button => button.textContent?.trim() === label)!
          .click();
        fixture.detectChanges();
      };
      const fullCommand = (fixture: ComponentFixture<LaunchFlowComponent>): HTMLElement =>
        el(fixture).querySelector<HTMLElement>('[data-testid="full-command"]')!;

      it('keeps the picked system and the open disclosure through live, expired and live', () => {
        const fixture = mount(withBoth);
        choose(fixture, i18n.t('attemptLaunch.shortCommand.os.linux'));
        disclosureToggle(fullCommand(fixture))!.click();
        fixture.detectChanges();

        fixture.componentRef.setInput('state', 'expired');
        fixture.detectChanges();
        expect(short(el(fixture))).toBeNull();

        fixture.componentRef.setInput('code', { ...withBoth, code: 'ZZZZ-9999' });
        fixture.componentRef.setInput('state', 'live');
        fixture.detectChanges();

        expect(
          el(fixture).querySelector('[data-testid="short-command-code"]')?.textContent,
        ).toContain(UNIX);
        expect(isDisclosureOpen(fullCommand(fixture))).toBe(true);
      });

      it('shows the new command when the code is replaced while live', () => {
        const fixture = mount(withBoth);
        const replaced = {
          ...withBoth,
          code: 'ZZZZ-9999',
          windowsLaunchCommand: 'irm https://x.test/run.ps1?code=ZZZZ-9999 | iex',
          // The default system comes from the real navigator (Linux on a Linux host, Windows
          // elsewhere), so both commands must carry the new code for this test to hold anywhere.
          unixLaunchCommand: UNIX.replace('ABCD-EFGH', 'ZZZZ-9999'),
        };

        fixture.componentRef.setInput('code', replaced);
        fixture.detectChanges();

        const shown = el(fixture).querySelector('[data-testid="short-command-code"]')?.textContent;
        expect(shown).toContain('ZZZZ-9999');
        expect(shown).not.toContain('ABCD-EFGH');
        expect(el(fixture).querySelectorAll('generic-countdown-timer').length).toBe(1);
        expect(el(fixture).querySelectorAll('[data-testid="short-command"]').length).toBe(1);
      });
    });
  });
});
