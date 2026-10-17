import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { PairingCode } from '../../data-access/assessment-pairing.models';
import { LaunchState } from '../../data-access/launch-state';

import { LaunchFlowComponent } from './launch-flow.component';

const BASE_CODE: PairingCode = {
  code: 'ABCD-EFGH',
  expiresAt: '2999-01-01T00:00:00Z',
  launchUri: 'tpi-assessment://pair?code=ABCD-EFGH',
};
const WINDOWS = "irm 'https://x.test/run.ps1?code=ABCD-EFGH' | iex";
const UNIX = "curl -fsSL 'https://x.test/run.sh?code=ABCD-EFGH' | sh";

/** The short launch command inside the flow: shown only while the code is live and has one. */
describe('LaunchFlowComponent short command', () => {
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
    fixture.componentRef.setInput('shells', [{ id: 'powershell', label: 'PowerShell' }]);
    fixture.componentRef.setInput('code', code);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const short = (host: HTMLElement): Element | null =>
    host.querySelector('[data-testid="short-command"]');

  it('keeps the flow unchanged when the backend sent no short command', () => {
    expect(short(render('live', BASE_CODE))).toBeNull();
    expect(short(render('live', { ...BASE_CODE, windowsLaunchCommand: null }))).toBeNull();
  });

  it('shows the short command above the steps when the code carries one', () => {
    const host = render('live', {
      ...BASE_CODE,
      windowsLaunchCommand: WINDOWS,
      unixLaunchCommand: UNIX,
    });

    const section = short(host);
    expect(section).not.toBeNull();
    expect(host.querySelector('ol.steps')).not.toBeNull();
    expect(
      section!.compareDocumentPosition(host.querySelector('ol.steps')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('shows it with only one of the two commands', () => {
    expect(short(render('live', { ...BASE_CODE, unixLaunchCommand: UNIX }))).not.toBeNull();
  });

  it('hides it once the code expired', () => {
    const host = render('expired', { ...BASE_CODE, windowsLaunchCommand: WINDOWS });

    expect(short(host)).toBeNull();
  });
});
