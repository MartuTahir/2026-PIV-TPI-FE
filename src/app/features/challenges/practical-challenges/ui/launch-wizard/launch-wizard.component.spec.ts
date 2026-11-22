import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { PairingCode, WorkspaceStatus } from '../../data-access/assessment-pairing.models';
import { LaunchState } from '../../data-access/launch-state';
import { LaunchSoundsService } from '../../data-access/launch-sounds.service';

import { LaunchWizardComponent } from './launch-wizard.component';

const PULL = 'docker pull ghcr.io/example/app@sha256:abc';
const INSTALL = "curl -fsSL 'https://x.test/install-vm.sh' | sh";
/** A page that projects its own statement, failure and start button into the wizard. */
@Component({
  imports: [LaunchWizardComponent],
  template: `
    <app-launch-wizard
      [phase]="phase()"
      state="preparing"
      [resumeStage]="resume()"
      [pendingFailed]="failed()"
      (stageChange)="stages.push($event)"
    >
      <p wizardStatement data-testid="own-statement">Consigna del profesor</p>
      <p wizardPending data-testid="own-failure">No pudimos abrir el intento</p>
    </app-launch-wizard>
  `,
})
class HostComponent {
  readonly phase = signal<'preparing' | 'attempt'>('preparing');
  readonly resume = signal<number | null>(null);
  readonly failed = signal(false);
  readonly stages: number[] = [];
}

const CODE: PairingCode = {
  code: '7KQX-M2XP',
  expiresAt: '2999-01-01T00:00:00Z',
  launchUri: 'tpi-assessment-vm://pair?code=7KQX-M2XP',
  windowsLaunchCommand: "irm 'https://x.test/run.ps1?code=7KQX-M2XP' | iex",
  unixLaunchCommand: "curl -fsSL 'https://x.test/run.sh?code=7KQX-M2XP' | sh",
};

describe('LaunchWizardComponent', () => {
  let sounds: { play: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.useFakeTimers();
    sounds = { play: vi.fn() };
    TestBed.configureTestingModule({
      imports: [LaunchWizardComponent],
      providers: [provideSpanishI18n(), { provide: LaunchSoundsService, useValue: sounds }],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function render(
    state: LaunchState,
    options: { repo?: WorkspaceStatus | null; code?: PairingCode | null; platform?: string } = {},
  ): ComponentFixture<LaunchWizardComponent> {
    const fixture = TestBed.createComponent(LaunchWizardComponent);
    fixture.componentRef.setInput(
      'selectedOs',
      options.platform === 'MacIntel' ? 'macos' : 'windows',
    );
    // The wizard does not own the system: this stands for the parent page that does.
    fixture.componentInstance.osChange.subscribe(os =>
      fixture.componentRef.setInput('selectedOs', os),
    );
    fixture.componentRef.setInput('state', state);
    fixture.componentRef.setInput('repoStatus', options.repo ?? null);
    fixture.componentRef.setInput('code', options.code ?? null);
    fixture.componentRef.setInput('statement', 'Resolvé el problema.');
    fixture.componentRef.setInput('pullCommand', PULL);
    fixture.componentRef.setInput('macosInstallCommand', INSTALL);
    fixture.componentRef.setInput('canRequest', true);
    fixture.detectChanges();
    return fixture;
  }

  function el(fixture: ComponentFixture<LaunchWizardComponent>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function text(fixture: ComponentFixture<LaunchWizardComponent>): string {
    return el(fixture).textContent ?? '';
  }

  /** Presses the button inside a kit button or a plain button, as the student does. */
  function press(fixture: ComponentFixture<LaunchWizardComponent>, testId: string): void {
    const host = el(fixture).querySelector<HTMLElement>(`[data-testid="${testId}"]`);
    (host?.tagName === 'BUTTON' ? host : host?.querySelector('button'))?.click();
    fixture.detectChanges();
  }

  function pickOs(fixture: ComponentFixture<LaunchWizardComponent>, index: number): void {
    el(fixture)
      .querySelectorAll<HTMLButtonElement>('[data-testid="wizard-os"] button')
      [index]?.click();
    fixture.detectChanges();
  }

  it('shows the cached introduction statement while loading or failed', () => {
    const fixture = render('empty');
    fixture.componentRef.setInput('loading', true);
    fixture.componentRef.setInput('failed', true);
    fixture.componentRef.setInput('introStatement', '<p>Consigna del profesor</p>');
    fixture.detectChanges();

    expect(el(fixture).querySelector('[data-testid="wizard-assignment"]')).not.toBeNull();
    expect(el(fixture).querySelector('[data-testid="wizard-loading"]')).toBeNull();
    expect(el(fixture).querySelector('[data-testid="wizard-detail-failed"]')).toBeNull();

    fixture.componentRef.setInput('introStatement', null);
    fixture.detectChanges();
    expect(el(fixture).querySelector('[data-testid="wizard-loading"]')).not.toBeNull();
  });

  it('opens on the statement with the levels hidden, then walks the three levels', () => {
    const fixture = render('empty');
    expect(text(fixture)).toContain('Resolvé el problema.');
    expect(el(fixture).querySelector('.wz')?.getAttribute('data-step')).toBe('0');
    expect(el(fixture).querySelectorAll('.ws')).toHaveLength(3);
    expect(el(fixture).querySelector('[data-testid="wizard-next"]')?.textContent).toContain(
      'Comenzar',
    );

    press(fixture, 'wizard-next');
    expect(el(fixture).querySelector('[data-testid="stage-computer"]')).not.toBeNull();
    expect(el(fixture).querySelector('[data-testid="level-1"]')?.classList).toContain('cur');

    press(fixture, 'wizard-next');
    expect(el(fixture).querySelector('[data-testid="pull-command"]')?.textContent).toContain(PULL);
    expect(el(fixture).querySelector('[data-testid="level-1"]')?.classList).toContain('done');
    expect(el(fixture).querySelector('[data-testid="level-2"]')?.classList).toContain('spin');

    press(fixture, 'wizard-next');
    expect(el(fixture).querySelector('[data-testid="request-command"]')).not.toBeNull();
    const next = el(fixture).querySelector<HTMLButtonElement>('[data-testid="wizard-next"] button');
    expect(next?.disabled).toBe(true);
  });

  it('goes to any level from its hexagon', () => {
    const fixture = render('empty');
    press(fixture, 'wizard-next');
    press(fixture, 'level-3');

    expect(el(fixture).querySelector('[data-testid="level-3"]')?.getAttribute('aria-current')).toBe(
      'step',
    );
    expect(text(fixture)).toContain('Esperando que la app se conecte');
  });

  it('lands on the link stage when the student already has a code or a connected app', () => {
    for (const state of ['live', 'expired', 'connected', 'closed'] as const) {
      const fixture = render(state, { code: CODE });
      expect(el(fixture).querySelector('.wz')?.getAttribute('data-step')).toBe('3');
      fixture.destroy();
    }
  });

  it('jumps to the link stage with "Ya tengo la app"', () => {
    const fixture = render('empty');
    press(fixture, 'wizard-skip');

    expect(el(fixture).querySelector('.wz')?.getAttribute('data-step')).toBe('3');
    const skip = el(fixture).querySelector<HTMLButtonElement>('[data-testid="wizard-skip"] button');
    expect(skip?.disabled).toBe(true);
  });

  it('shows the requirements and the check command of the chosen system', () => {
    const fixture = render('empty');
    press(fixture, 'wizard-next');
    expect(text(fixture)).toContain('wsl --version');

    pickOs(fixture, 1);
    expect(text(fixture)).toContain('macOS 13 (Ventura)');
    expect(text(fixture)).toContain('sw_vers -productVersion');
    expect(text(fixture)).not.toContain('wsl --version');

    pickOs(fixture, 2);
    expect(text(fixture)).toContain('echo $DISPLAY');
  });

  it('downloads the container on Windows and installs the app on macOS', () => {
    const fixture = render('empty');
    press(fixture, 'wizard-next');
    press(fixture, 'wizard-next');
    expect(el(fixture).querySelector('[data-testid="pull-command"]')?.textContent).toContain(PULL);

    pickOs(fixture, 1);
    expect(el(fixture).querySelector('[data-testid="pull-command"]')?.textContent).toContain(
      INSTALL,
    );
    expect(text(fixture)).toContain('570 MB');
  });

  it('says the macOS app is not published while there is no install command', () => {
    const fixture = render('empty', { platform: 'MacIntel' });
    fixture.componentRef.setInput('macosInstallCommand', null);
    press(fixture, 'wizard-next');
    press(fixture, 'wizard-next');

    expect(el(fixture).querySelector('[data-testid="pull-command"]')).toBeNull();
    expect(el(fixture).querySelector('[data-testid="no-download"]')).not.toBeNull();
  });

  it('waits for the repository before the code can be generated', () => {
    const fixture = render('empty', { repo: 'PROVISIONING' });
    press(fixture, 'wizard-skip');
    const generate = el(fixture).querySelector<HTMLButtonElement>(
      '[data-testid="request-command"] button',
    );
    expect(generate?.disabled).toBe(true);
    expect(text(fixture)).toContain('Esperá a que el repositorio esté listo');

    fixture.componentRef.setInput('repoStatus', 'READY');
    fixture.detectChanges();
    expect(generate?.disabled).toBe(false);
  });

  it('keeps the generate label while the attempt activates and tells the wait below it', () => {
    const fixture = render('empty');
    fixture.componentRef.setInput('waitingForActivation', true);
    press(fixture, 'wizard-skip');

    const generate = el(fixture).querySelector<HTMLButtonElement>(
      '[data-testid="request-command"] button',
    );
    expect(generate?.disabled).toBe(true);
    // The kit button never wraps: a sentence as the label would overflow the stage column.
    expect(generate?.textContent).toContain('Generar código de vinculación');
    expect(generate?.textContent).not.toContain('Esperá a que el intento');
    expect(text(fixture)).toContain('Esperá a que el intento esté listo para generar el código.');
  });

  it('shows the code with the command to paste on Windows', () => {
    const fixture = render('live', { code: CODE });

    expect(el(fixture).querySelector('[data-testid="pairing-code"]')?.textContent).toContain(
      '7KQX-M2XP',
    );
    expect(el(fixture).querySelector('[data-testid="launch-command"]')?.textContent).toContain(
      'run.ps1',
    );
    expect(el(fixture).querySelector('[data-testid="open-app"]')).toBeNull();
  });

  it('opens the app with the code on macOS, with the ready sound', () => {
    const fixture = render('live', { code: CODE, platform: 'MacIntel' });
    const assign = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ assign } as unknown as Location);

    expect(el(fixture).querySelector('[data-testid="launch-command"]')).toBeNull();
    press(fixture, 'open-app');

    expect(assign).toHaveBeenCalledWith(CODE.launchUri);
    expect(sounds.play).toHaveBeenCalledWith('ready');
  });

  it('tells the student to continue in the app once it is linked', () => {
    const fixture = render('connected', { code: CODE });

    expect(el(fixture).querySelector('[data-testid="app-linked"]')).not.toBeNull();
    expect(text(fixture)).toContain('Seguí en la ventana de la app');
    expect(text(fixture)).toContain('Cerré la app: código nuevo');
  });

  it('shows the bar and a phrase only while the repository is being created', () => {
    const fixture = render('empty', { repo: 'PROVISIONING' });
    expect(el(fixture).querySelector('[data-testid="forge-phrase"]')?.textContent?.trim()).not.toBe(
      '',
    );
    // The statement opens at full size: the bar lives under the levels.
    expect(el(fixture).querySelector('[data-testid="forge-bar"]')).toBeNull();
    press(fixture, 'wizard-next');
    expect(el(fixture).querySelector('[data-testid="forge-bar"]')).not.toBeNull();
    expect(el(fixture).querySelector('[data-testid="repo-chip"]')?.textContent).toContain(
      'Creando',
    );

    fixture.componentRef.setInput('repoStatus', 'READY');
    fixture.detectChanges();
    expect(el(fixture).querySelector('[data-testid="forge-phrase"]')?.textContent).toContain(
      'La aventura puede empezar',
    );

    vi.advanceTimersByTime(4_500);
    fixture.detectChanges();
    expect(el(fixture).querySelector('[data-testid="forge-bar"]')).toBeNull();
    expect(el(fixture).querySelector('[data-testid="repo-chip"]')?.textContent).toContain('Listo');
  });

  it('shows no bar when the repository is already ready or unknown', () => {
    const ready = render('empty', { repo: 'READY' });
    press(ready, 'wizard-next');
    expect(el(ready).querySelector('[data-testid="forge-bar"]')).toBeNull();
    ready.destroy();
    const unknown = render('empty');
    press(unknown, 'wizard-next');
    expect(el(unknown).querySelector('[data-testid="forge-bar"]')).toBeNull();
  });

  it('clicks on every button the student presses and never on its own', () => {
    const fixture = render('empty', { repo: 'PROVISIONING' });
    expect(sounds.play).not.toHaveBeenCalled();

    press(fixture, 'wizard-next');
    expect(sounds.play).toHaveBeenLastCalledWith('tab');
    pickOs(fixture, 1);
    expect(sounds.play).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(60_000);
    expect(sounds.play).toHaveBeenCalledTimes(2);
  });

  it('heads the screen with the title and the facts of the challenge, as the mock does', () => {
    const fixture = TestBed.createComponent(LaunchWizardComponent);
    fixture.componentRef.setInput('state', 'preparing');
    fixture.componentRef.setInput('heading', 'Ruta Pampa');
    fixture.componentRef.setInput('chips', [
      { label: 'Java 21', tone: 'neutral', kind: 'language' },
      { label: 'Dificultad: Media', tone: 'gold', kind: 'difficulty' },
      { label: 'Tests automáticos', tone: 'neutral', kind: 'modality' },
    ]);
    fixture.detectChanges();

    expect(el(fixture).querySelector('h1')?.textContent).toContain('Ruta Pampa');
    expect(el(fixture).querySelectorAll('.wz-head .chips li')).toHaveLength(3);
  });

  it('lists language, modality and the rules of the attempt as rows of the summary', () => {
    const fixture = TestBed.createComponent(LaunchWizardComponent);
    fixture.componentRef.setInput('state', 'preparing');
    fixture.componentRef.setInput('chips', [
      { label: 'Java 21', tone: 'neutral', kind: 'language' },
      { label: 'Tests automáticos', tone: 'neutral', kind: 'modality' },
    ]);
    fixture.componentRef.setInput('facts', [
      { key: 'attempts', label: 'Intentos', value: '1 de 3' },
      { key: 'xp', label: 'XP', value: '120 XP' },
    ]);
    fixture.componentRef.setInput('helpers', ['Podés usar ítems']);
    fixture.detectChanges();

    const row = (key: string): string =>
      el(fixture)
        .querySelector(`.side [data-fact="${key}"]`)
        ?.textContent?.replace(/\s+/g, ' ')
        .trim() ?? '';
    expect(row('language')).toContain('Java 21');
    expect(row('modality')).toContain('Tests automáticos');
    expect(row('attempts')).toBe('Intentos1 de 3');
    expect(row('xp')).toBe('XP120 XP');
    expect(el(fixture).querySelector('.helpers')?.textContent).toContain('Podés usar ítems');
  });

  it('opens the README and the help in the drawer', () => {
    const fixture = render('empty');
    expect(el(fixture).querySelector('app-launch-help')).toBeNull();

    press(fixture, 'wizard-help');
    expect(el(fixture).querySelector('app-launch-help')).not.toBeNull();
  });

  describe('selected system', () => {
    it('is driven by the input and not by the browser', () => {
      const fixture = render('empty', { platform: 'MacIntel' });
      fixture.componentRef.setInput('selectedOs', 'linux');
      fixture.detectChanges();

      expect(el(fixture).querySelector('[data-os]')?.getAttribute('data-os')).toBe('linux');
    });

    it('emits osChange on a pick and keeps showing the input until the parent changes it', () => {
      const fixture = render('empty');
      const picked: string[] = [];
      fixture.componentInstance.osChange.subscribe(os => picked.push(os));
      press(fixture, 'wizard-next');

      pickOs(fixture, 1);

      expect(picked).toEqual(['macos']);
      expect(el(fixture).querySelector('[data-os]')?.getAttribute('data-os')).toBe('macos');
    });
  });

  describe('command of a live code', () => {
    it('offers another code next to the countdown and emits the request', () => {
      const fixture = render('live', { code: CODE });
      press(fixture, 'wizard-next');
      press(fixture, 'wizard-next');
      press(fixture, 'wizard-next');
      let requests = 0;
      fixture.componentInstance.requestCode.subscribe(() => requests++);

      press(fixture, 'request-another');

      expect(requests).toBe(1);
    });

    it('keeps the one-liner first and folds the full docker run in a disclosure', () => {
      const fixture = render('live', { code: { ...CODE, desktopImageRef: 'x' } });
      fixture.componentRef.setInput('runCommand', { ok: true, value: 'docker run --rm app' });
      fixture.componentRef.setInput('selectedOs', 'linux');
      press(fixture, 'wizard-next');
      press(fixture, 'wizard-next');
      press(fixture, 'wizard-next');

      expect(el(fixture).querySelector('[data-testid="launch-command"]')?.textContent).toContain(
        'run.sh',
      );
      expect(el(fixture).querySelector('[data-testid="full-command"]')?.textContent).toContain(
        'docker run --rm app',
      );
    });

    it('does not show the full docker run on macOS', () => {
      const fixture = render('live', { code: CODE, platform: 'MacIntel' });
      fixture.componentRef.setInput('runCommand', { ok: true, value: 'docker run --rm app' });
      press(fixture, 'wizard-next');
      press(fixture, 'wizard-next');
      press(fixture, 'wizard-next');

      expect(el(fixture).querySelector('[data-testid="full-command"]')).toBeNull();
    });

    it('falls back to the unix one-liner on Windows when only that one exists', () => {
      const fixture = render('live', { code: { ...CODE, windowsLaunchCommand: null } });
      press(fixture, 'wizard-next');
      press(fixture, 'wizard-next');
      press(fixture, 'wizard-next');

      expect(el(fixture).querySelector('[data-testid="launch-command"]')?.textContent).toContain(
        'run.sh',
      );
      expect(el(fixture).querySelector('[data-testid="short-fallback-note"]')).not.toBeNull();
    });

    it('never applies the fallback on macOS, where the unix command is the installer', () => {
      const fixture = render('live', {
        code: { ...CODE, windowsLaunchCommand: null },
        platform: 'MacIntel',
      });
      press(fixture, 'wizard-next');
      press(fixture, 'wizard-next');
      press(fixture, 'wizard-next');

      expect(el(fixture).querySelector('[data-testid="launch-command"]')).toBeNull();
      expect(el(fixture).querySelector('[data-testid="short-fallback-note"]')).toBeNull();
    });
  });

  describe('phases of the flow', () => {
    function host(
      phase: 'preparing',
      resume: number | null = null,
    ): ComponentFixture<HostComponent> {
      vi.spyOn(window.navigator, 'platform', 'get').mockReturnValue('Win32');
      vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Win32');
      const fixture = TestBed.createComponent(HostComponent);
      fixture.componentInstance.phase.set(phase);
      fixture.componentInstance.resume.set(resume);
      fixture.detectChanges();
      return fixture;
    }

    function root(fixture: ComponentFixture<HostComponent>): HTMLElement {
      return fixture.nativeElement as HTMLElement;
    }

    it('opens the preparing screen on the level it is told and reports every move', () => {
      const fixture = host('preparing', 1);
      expect(root(fixture).querySelector('[data-testid="stage-computer"]')).not.toBeNull();

      root(fixture)
        .querySelector<HTMLElement>('[data-testid="wizard-next"]')
        ?.querySelector('button')
        ?.click();
      fixture.detectChanges();
      expect(fixture.componentInstance.stages).toEqual([2]);
    });

    it('waits for the attempt on the link level instead of offering a code', () => {
      const fixture = host('preparing', 3);

      expect(root(fixture).querySelector('[data-testid="link-pending"]')).not.toBeNull();
      expect(root(fixture).querySelector('[data-testid="request-command"]')).toBeNull();
      expect(root(fixture).querySelector('[data-testid="own-failure"]')).toBeNull();
    });

    it('takes the student to the link level to see why the attempt was refused', () => {
      const fixture = host('preparing', 1);
      fixture.componentInstance.failed.set(true);
      fixture.detectChanges();

      expect(root(fixture).querySelector('.wz')?.getAttribute('data-step')).toBe('3');
      expect(root(fixture).querySelector('[data-testid="own-failure"]')).not.toBeNull();
      expect(root(fixture).querySelector('[data-testid="link-pending"]')).toBeNull();
    });
  });

  it('says the download command comes with the code until the code exists', () => {
    const fixture = render('empty');
    fixture.componentRef.setInput('pullCommand', null);
    press(fixture, 'wizard-next');
    press(fixture, 'wizard-next');

    expect(el(fixture).querySelector('[data-testid="download-later"]')).not.toBeNull();
    expect(el(fixture).querySelector('[data-testid="no-download"]')).toBeNull();
  });

  it('opens the attempt on the level the student reached while it was created', () => {
    vi.spyOn(window.navigator, 'platform', 'get').mockReturnValue('Win32');
    const fixture = TestBed.createComponent(LaunchWizardComponent);
    fixture.componentRef.setInput('state', 'empty');
    fixture.componentRef.setInput('resumeStage', 2);
    fixture.detectChanges();

    expect(el(fixture).querySelector('[data-testid="stage-download"]')).not.toBeNull();
  });

  it('shows the statement of the introduction on the first stage and the README in its drawer', () => {
    const fixture = render('empty');
    fixture.componentRef.setInput('introStatement', '<p>Consigna del profesor</p>');
    fixture.detectChanges();

    expect(el(fixture).querySelector('[data-testid="wizard-assignment"]')?.textContent).toContain(
      'Consigna del profesor',
    );
    expect(el(fixture).querySelector('.wp-body app-attempt-launch-brief')).toBeNull();
  });
});
