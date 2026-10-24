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
    return host(fixture).querySelector<HTMLButtonElement>('[data-testid="request-command"] button');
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

  it('shows prerequisites before generating a code and keeps manual pairing secondary', () => {
    const fixture = render('empty', { canRequest: true });
    expect(text(fixture)).toContain(i18n.t('attemptLaunch.beforeStartBody'));
    // Under the button, inside the card, so the card starts where the Mac one does.
    const notice = host(fixture).querySelector('generic-card [data-testid="before-start"]');
    const button = host(fixture).querySelector('[data-testid="request-command"]');
    expect(notice).not.toBeNull();
    expect(
      button !== null &&
        notice !== null &&
        button.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(host(fixture).querySelectorAll('.flow-overview li').length).toBe(3);
    fixture.componentRef.setInput('state', 'live');
    fixture.componentRef.setInput('code', CODE);
    fixture.componentRef.setInput('runCommand', RUN);
    fixture.detectChanges();
    const manualPair = host(fixture).querySelector<HTMLDetailsElement>(
      '[data-testid="pair-code"] details',
    );
    expect(manualPair?.open).toBe(false);
    expect(text(fixture)).toContain(i18n.t('attemptLaunch.runHint'));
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

  it('live without a pull command: lists run and consent and shows the command and the code', () => {
    const fixture = render('live', { code: CODE, runCommand: RUN });
    const steps = Array.from(host(fixture).querySelectorAll('li.step'));

    expect(steps.map(step => step.getAttribute('data-step'))).toEqual(['run', 'consent']);
    expect(host(fixture).querySelector('[data-testid="run-command"]')).not.toBeNull();
    expect(host(fixture).querySelector('[data-testid="pair-code"]')).not.toBeNull();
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
