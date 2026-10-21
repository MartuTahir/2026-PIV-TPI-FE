import { ComponentFixture, TestBed } from '@angular/core/testing';

import { By } from '@angular/platform-browser';

import { GenericCodeBlock } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { DockerRunTrouble } from '../../data-access/docker-run-help';

import { LaunchHelpComponent } from './launch-help.component';

const TROUBLES: readonly DockerRunTrouble[] = [
  { symptom: 'command not found', remedy: 'install Docker' },
  { symptom: 'daemon down', remedy: 'open Docker Desktop' },
];
const DIAGNOSTICS = 'docker version\nwsl --version';

describe('LaunchHelpComponent', () => {
  let fixture: ComponentFixture<LaunchHelpComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchHelpComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(LaunchHelpComponent);
    fixture.componentRef.setInput('troubles', TROUBLES);
    fixture.componentRef.setInput('diagnostics', DIAGNOSTICS);
    fixture.detectChanges();
  });

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('lists one symptom and remedy per console error', () => {
    const symptoms = Array.from(host().querySelectorAll('.help__list dt'));
    const remedies = Array.from(host().querySelectorAll('.help__list dd'));

    expect(symptoms.map(item => item.textContent?.trim())).toEqual([
      'command not found',
      'daemon down',
    ]);
    expect(remedies.map(item => item.textContent?.trim())).toEqual([
      'install Docker',
      'open Docker Desktop',
    ]);
  });

  it('folds the three help sections', () => {
    expect(host().querySelectorAll('generic-disclosure').length).toBe(3);
  });

  it('keeps all four requirements readable alongside decorative icons', () => {
    const requirements = host().querySelector('.help-requirements');
    expect(requirements?.querySelectorAll('li').length).toBe(4);
    expect(requirements?.querySelectorAll('generic-icon[aria-hidden="true"]').length).toBe(4);
    expect(requirements?.textContent).toContain('Windows 10');
    expect(requirements?.textContent).toContain('Docker Desktop');
    expect(requirements?.textContent).toContain('WSLg');
    expect(requirements?.textContent).toContain('8 GB');
  });

  it('offers the diagnostics as a copyable code block', () => {
    const codeBlock = fixture.debugElement.query(By.directive(GenericCodeBlock))
      .componentInstance as GenericCodeBlock;

    expect(codeBlock.code()).toBe(DIAGNOSTICS);
  });
});
