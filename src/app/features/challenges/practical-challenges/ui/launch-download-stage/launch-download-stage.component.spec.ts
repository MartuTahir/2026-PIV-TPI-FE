import { beforeEach, describe, expect, it } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { LAUNCH_OS_GUIDE } from '../../data-access/launch-os-guide';
import { LaunchOs } from '../launch-short-command/launch-short-command.component';

import { DOWNLOAD_STEPS, LaunchDownloadStageComponent } from './launch-download-stage.component';
import { es } from '../../../../../core/i18n/dictionaries.testing';

const T = es.attemptLaunch.wizard;
const PULL = 'docker pull ghcr.io/example/app@sha256:abc';
const INSTALL = "curl -fsSL 'https://x.test/install-vm.sh' | sh";

describe('LaunchDownloadStageComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchDownloadStageComponent],
      providers: [provideSpanishI18n()],
    });
  });

  function render(
    os: LaunchOs,
    command: string | null,
  ): ComponentFixture<LaunchDownloadStageComponent> {
    const fixture = TestBed.createComponent(LaunchDownloadStageComponent);
    fixture.componentRef.setInput('os', os);
    fixture.componentRef.setInput('guide', LAUNCH_OS_GUIDE[os]);
    fixture.componentRef.setInput('command', command);
    fixture.detectChanges();
    return fixture;
  }

  function el(fixture: ComponentFixture<LaunchDownloadStageComponent>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function find(
    fixture: ComponentFixture<LaunchDownloadStageComponent>,
    id: string,
  ): Element | null {
    return el(fixture).querySelector(`[data-testid="${id}"]`);
  }

  it('keeps the test id the wizard and the pages look for', () => {
    expect(el(render('windows', PULL)).dataset['testid']).toBe('stage-download');
  });

  it('shows the download command when there is one', () => {
    const fixture = render('windows', PULL);

    expect(find(fixture, 'pull-command')?.textContent).toContain(PULL);
    expect(find(fixture, 'download-later')).toBeNull();
    expect(find(fixture, 'no-download')).toBeNull();
  });

  it('shows the macOS installer in the macOS terminal', () => {
    const block = find(render('macos', INSTALL), 'pull-command');

    expect(block?.textContent).toContain(INSTALL);
    expect(block?.textContent).toContain(LAUNCH_OS_GUIDE.macos.terminal);
  });

  it('says the command comes with the code when a container system has none yet', () => {
    const fixture = render('linux', null);

    expect(find(fixture, 'pull-command')).toBeNull();
    expect(find(fixture, 'download-later')?.textContent).toContain(T.download.afterCode);
  });

  it('says the installer is not published when macOS has none', () => {
    const fixture = render('macos', null);

    expect(find(fixture, 'pull-command')).toBeNull();
    expect(find(fixture, 'no-download')?.textContent).toContain(T.download.unavailable);
  });

  it('numbers the three steps of the download', () => {
    const steps = el(render('windows', PULL)).querySelectorAll('.s3c-steps li');

    expect(steps).toHaveLength(DOWNLOAD_STEPS.length);
    expect(Array.from(steps).map(li => li.querySelector('.n')?.textContent?.trim())).toEqual([
      '1',
      '2',
      '3',
    ]);
  });

  it('writes each step with the hint of the picked system', () => {
    const steps = Array.from(el(render('windows', PULL)).querySelectorAll('.s3c-steps li'));

    expect(steps[0].textContent).toContain(T.download.open);
    expect(steps[0].textContent).toContain(T.os.windows.open);
    expect(steps[1].textContent).toContain(T.download.paste);
    expect(steps[2].textContent).toContain(T.download.wait);
  });

  it('changes the hints when the system changes', () => {
    const fixture = render('windows', PULL);

    fixture.componentRef.setInput('os', 'macos');
    fixture.componentRef.setInput('guide', LAUNCH_OS_GUIDE.macos);
    fixture.detectChanges();

    expect(el(fixture).textContent).toContain(T.os.macos.open);
    expect(el(fixture).textContent).not.toContain(T.os.windows.open);
  });

  it('shows a sample of the terminal that ends on its prompt', () => {
    const blocks = el(render('windows', PULL)).querySelectorAll('generic-code-block');
    const sample = blocks[blocks.length - 1];

    expect(sample.textContent).toContain('Pull complete');
    expect(sample.textContent).toContain('PS C:\\> ▌');
    expect(sample.textContent).toContain(T.download.sample);
  });

  it('warns how long the first download takes on the picked system', () => {
    expect(el(render('macos', INSTALL)).textContent).toContain(T.os.macos.dlAlert);
    expect(el(render('windows', PULL)).textContent).toContain(T.os.windows.dlAlert);
  });

  it('adds the note of a system that carries one', () => {
    const noted = (Object.keys(LAUNCH_OS_GUIDE) as LaunchOs[]).find(os => LAUNCH_OS_GUIDE[os].note);
    const plain = render('windows', PULL);

    expect(el(plain).querySelector('generic-callout[tone="warning"]')).toBeNull();
    if (noted) {
      const fixture = render(noted, PULL);
      expect(el(fixture).querySelector('generic-callout[tone="warning"]')).not.toBeNull();
    }
  });
});
