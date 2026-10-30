import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';

import { PairingCode } from '../../data-access/assessment-pairing.models';
import { LaunchState } from '../../data-access/launch-state';
import { RunCommandResult, RunCommandShell } from '../../data-access/run-command';

import { LaunchFlowComponent, LaunchShellOption } from './launch-flow.component';

const SHELLS: readonly LaunchShellOption[] = [
  { id: 'powershell', label: 'PowerShell' },
  { id: 'bash', label: 'Bash' },
];
const CODE: PairingCode = {
  code: 'ABCD-EFGH',
  expiresAt: '2999-01-01T00:00:00Z',
  launchUri: 'tpi-assessment://pair?code=ABCD-EFGH',
};
const RUN: RunCommandResult<string> = { ok: true, value: 'docker run tpi-desktop' };
const PULL = 'docker pull ghcr.io/example/app@sha256:abc';

/** Projects a status into the flow, as the attempt launch page does. */
@Component({
  imports: [LaunchFlowComponent],
  template: `
    <app-launch-flow state="empty">
      <p launchStatus data-testid="projected-status">Estado de prueba</p>
    </app-launch-flow>
  `,
})
class ProjectingHost {}

interface FlowOptions {
  readonly pullCommand?: string | null;
  readonly runCommand?: RunCommandResult<string> | null;
  readonly code?: PairingCode | null;
  readonly canRequest?: boolean;
}

describe('LaunchFlowComponent', () => {
  const i18n = spanishI18n();

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchFlowComponent],
      providers: [provideSpanishI18n()],
    });
  });

  function render(
    state: LaunchState,
    options: FlowOptions = {},
  ): ComponentFixture<LaunchFlowComponent> {
    const fixture = TestBed.createComponent(LaunchFlowComponent);
    fixture.componentRef.setInput('state', state);
    fixture.componentRef.setInput('shell', 'powershell');
    fixture.componentRef.setInput('shells', SHELLS);
    fixture.componentRef.setInput('pullCommand', options.pullCommand ?? null);
    fixture.componentRef.setInput('runCommand', options.runCommand ?? null);
    fixture.componentRef.setInput('code', options.code ?? null);
    fixture.componentRef.setInput('canRequest', options.canRequest ?? false);
    fixture.detectChanges();
    return fixture;
  }

  function host(fixture: ComponentFixture<LaunchFlowComponent>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function text(fixture: ComponentFixture<LaunchFlowComponent>): string {
    return host(fixture).textContent?.replace(/\s+/g, ' ') ?? '';
  }

  function requestButton(fixture: ComponentFixture<LaunchFlowComponent>): HTMLButtonElement | null {
    return host(fixture).querySelector<HTMLButtonElement>(
      'button[data-testid="request-command"], [data-testid="request-command"] button',
    );
  }

  it('closed: says the attempt can no longer be launched and offers no command', () => {
    const fixture = render('closed');

    expect(text(fixture)).toContain(i18n.t('attemptLaunch.closedBody'));
    expect(requestButton(fixture)).toBeNull();
  });

  it('empty: invites the student to ask for a command, disabled while it cannot', () => {
    const fixture = render('empty');

    expect(text(fixture)).toContain(i18n.t('attemptLaunch.emptyBody'));
    expect(requestButton(fixture)?.disabled).toBe(true);
  });

  it('empty: emits requestCode when the action is enabled', () => {
    const fixture = render('empty', { canRequest: true });
    const requests: number[] = [];
    fixture.componentInstance.requestCode.subscribe(() => requests.push(1));

    requestButton(fixture)?.click();

    expect(requests.length).toBe(1);
  });

  it('empty: says what to have ready and lists the three steps of the short path', () => {
    const fixture = render('empty', { canRequest: true });
    const steps = Array.from(host(fixture).querySelectorAll('.quick-steps li'));

    expect(text(fixture)).toContain(i18n.t('attemptLaunch.generateHint'));
    expect(steps.map(step => step.getAttribute('data-step'))).toEqual(['terminal', 'run', 'start']);
    expect(steps[0]?.textContent).toContain(i18n.t('attemptLaunch.quickSteps.terminal.title'));
    expect(steps[2]?.textContent).toContain(i18n.t('attemptLaunch.quickSteps.start.body'));
  });

  it('names each moment in one heading, with the eyebrow while there is a next step', () => {
    const titles: Record<LaunchState, string> = {
      preparing: 'attemptPreparing.commandTitle',
      empty: 'attemptLaunch.emptyTitle',
      live: 'attemptLaunch.liveTitle',
      expired: 'attemptLaunch.liveTitle',
      connected: 'attemptLaunch.connectedTitle',
      closed: 'attemptLaunch.closedTitle',
    };
    for (const [state, key] of Object.entries(titles) as [LaunchState, string][]) {
      const fixture = render(state, { code: CODE, runCommand: RUN });
      const headings = host(fixture).querySelectorAll('h2#launch-flow-title');

      expect(headings.length).toBe(1);
      expect(headings[0]?.textContent?.trim()).toBe(i18n.t(key));
      expect(host(fixture).querySelector('.flow-eyebrow') !== null).toBe(state !== 'closed');
    }
  });

  it('shows the short path only while a command is coming or the short command leads', () => {
    expect(host(render('preparing')).querySelector('.quick-steps')).not.toBeNull();
    expect(host(render('empty')).querySelector('.quick-steps')).not.toBeNull();
    expect(
      host(render('live', { code: CODE, runCommand: RUN })).querySelector('.quick-steps'),
    ).toBeNull();
    expect(host(render('expired', { code: CODE })).querySelector('.quick-steps')).toBeNull();
    expect(host(render('connected')).querySelector('.quick-steps')).toBeNull();
    expect(host(render('closed')).querySelector('.quick-steps')).toBeNull();
  });

  it('projects the session status of the container beside the heading', () => {
    const fixture = TestBed.createComponent(ProjectingHost);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('.flow-head [data-testid="projected-status"]')).not.toBeNull();
  });

  it('live: the countdown of the code offers no pause', () => {
    const fixture = render('live', { code: CODE, runCommand: RUN });
    const timer = host(fixture).querySelector('generic-countdown-timer');

    expect(timer).not.toBeNull();
    expect(timer?.querySelector('button')).toBeNull();
  });

  it('updates terminal instructions without requesting another pairing code', () => {
    const fixture = render('live', { code: CODE, runCommand: RUN });
    let requests = 0;
    fixture.componentInstance.requestCode.subscribe(() => requests++);
    fixture.componentRef.setInput('shell', 'bash');
    fixture.detectChanges();
    expect(text(fixture)).toContain(i18n.t('attemptLaunch.terminalHint', { terminal: 'Bash' }));
    expect(requests).toBe(0);
  });

  it('connected: shows the whole path as done and a way to ask again', () => {
    const fixture = render('connected');
    const done = Array.from(host(fixture).querySelectorAll('[data-testid="done-steps"] li'));

    expect(done.map(step => step.getAttribute('data-step'))).toEqual(['pull', 'run', 'consent']);
    expect(text(fixture)).toContain(i18n.t('attemptLaunch.connectedBody'));
    expect(requestButton(fixture)).not.toBeNull();
  });

  it('live without a pull command: lists run and consent and shows the command', () => {
    const fixture = render('live', { code: CODE, runCommand: RUN });
    const steps = Array.from(host(fixture).querySelectorAll('li.step'));

    expect(steps.map(step => step.getAttribute('data-step'))).toEqual(['run', 'consent']);
    expect(host(fixture).querySelector('[data-testid="run-command"]')).not.toBeNull();
    // The code to type in an open app lives in the help, not in the flow.
    expect(host(fixture).querySelector('[data-testid="pair-code"]')).toBeNull();
    expect(host(fixture).querySelector('[data-testid="waiting"]')).not.toBeNull();
  });

  it('live with a pull command: prepends the pull step', () => {
    const fixture = render('live', { code: CODE, runCommand: RUN, pullCommand: PULL });
    const steps = Array.from(host(fixture).querySelectorAll('li.step'));

    expect(steps.map(step => step.getAttribute('data-step'))).toEqual(['pull', 'run', 'consent']);
    expect(host(fixture).querySelector('[data-testid="pull-command"]')).not.toBeNull();
  });

  it('live without a published image: explains the missing image', () => {
    const fixture = render('live', { code: CODE, runCommand: null });

    expect(text(fixture)).toContain(i18n.t('attemptLaunch.imageMissingBody'));
    expect(host(fixture).querySelector('[data-testid="run-command"]')).toBeNull();
  });

  it('live with a rejected command: explains why it could not be built', () => {
    const fixture = render('live', {
      code: CODE,
      runCommand: { ok: false, error: { code: 'image-not-pinned' } },
    });

    expect(text(fixture)).toContain(i18n.t('attemptLaunch.commandErrorTitle'));
    expect(host(fixture).querySelector('[data-testid="run-command"]')).toBeNull();
  });

  it('expired: blocks the run step and offers another code', () => {
    const fixture = render('expired', { code: CODE, canRequest: true });
    const runStep = host(fixture).querySelector('li[data-step="run"]');
    const requests: number[] = [];
    fixture.componentInstance.requestCode.subscribe(() => requests.push(1));

    expect(runStep?.getAttribute('data-progress')).toBe('blocked');
    expect(text(fixture)).toContain(i18n.t('attemptLaunch.codeExpiredBody'));

    requestButton(fixture)?.click();
    expect(requests.length).toBe(1);
  });

  it('emits shellChange only for a terminal the student can pick', () => {
    const fixture = render('live', { code: CODE, runCommand: RUN });
    const picked: RunCommandShell[] = [];
    fixture.componentInstance.shellChange.subscribe(shell => picked.push(shell));
    const flow = fixture.componentInstance as unknown as { onShell(value: string): void };

    flow.onShell('bash');
    flow.onShell('unknown');

    expect(picked).toEqual(['bash']);
  });
});
