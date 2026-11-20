import { beforeEach, describe, expect, it } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { LAUNCH_OS_GUIDE } from '../../data-access/launch-os-guide';
import { LaunchOs } from '../launch-short-command/launch-short-command.component';

import { LaunchComputerStageComponent } from './launch-computer-stage.component';
import { es } from '../../../../../core/i18n/dictionaries.testing';

const T = es.attemptLaunch;

describe('LaunchComputerStageComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchComputerStageComponent],
      providers: [provideSpanishI18n()],
    });
  });

  function render(os: LaunchOs): ComponentFixture<LaunchComputerStageComponent> {
    const fixture = TestBed.createComponent(LaunchComputerStageComponent);
    fixture.componentRef.setInput('guide', LAUNCH_OS_GUIDE[os]);
    fixture.detectChanges();
    return fixture;
  }

  function el(fixture: ComponentFixture<LaunchComputerStageComponent>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('keeps the test id the wizard and the pages look for', () => {
    expect(el(render('windows')).dataset['testid']).toBe('stage-computer');
  });

  it('titles its two sections', () => {
    const titles = Array.from(el(render('windows')).querySelectorAll('h3')).map(h =>
      h.textContent?.trim(),
    );

    expect(titles).toEqual([T.wizard.computer.need, T.wizard.computer.verify]);
  });

  it('lists the requirements of Windows in order', () => {
    const items = Array.from(el(render('windows')).querySelectorAll('.req li')).map(li =>
      li.textContent?.trim(),
    );

    expect(items).toEqual([
      T.requirementOs,
      T.requirementDocker,
      T.requirementWsl,
      T.requirementResources,
    ]);
  });

  it('lists the requirements of macOS', () => {
    const items = Array.from(el(render('macos')).querySelectorAll('.req li')).map(li =>
      li.textContent?.trim(),
    );

    expect(items).toEqual([
      T.wizard.os.macos.reqs['0'],
      T.wizard.os.macos.reqs['1'],
      T.wizard.os.macos.reqs['2'],
      T.wizard.os.macos.reqs['3'],
    ]);
  });

  it('draws one icon per requirement', () => {
    const fixture = render('linux');

    expect(el(fixture).querySelectorAll('.req generic-icon')).toHaveLength(
      LAUNCH_OS_GUIDE.linux.requirements.length,
    );
  });

  it('shows the commands that check the computer, in the terminal of the system', () => {
    const block = el(render('windows')).querySelector('[data-testid="diagnostics"]');

    expect(block?.textContent).toContain('docker version');
    expect(block?.textContent).toContain('wsl --version');
    expect(block?.textContent).toContain('PowerShell');
  });

  it('changes the checks when the system changes', () => {
    const fixture = render('windows');

    fixture.componentRef.setInput('guide', LAUNCH_OS_GUIDE.linux);
    fixture.detectChanges();
    const block = el(fixture).querySelector('[data-testid="diagnostics"]');

    expect(block?.textContent).toContain('echo $DISPLAY');
    expect(block?.textContent).not.toContain('wsl --version');
  });

  it('asks for the help when a check fails', () => {
    const fixture = render('windows');
    let asked = 0;
    fixture.componentInstance.openHelp.subscribe(() => asked++);
    const link = Array.from(el(fixture).querySelectorAll('button')).find(button =>
      button.textContent?.includes(T.wizard.computer.errorLink),
    );

    link?.click();

    expect(asked).toBe(1);
  });

  it('explains what the app records, folded by default', () => {
    const text = el(render('windows')).textContent ?? '';

    expect(text).toContain(T.wizard.computer.recordTitle);
  });
});
