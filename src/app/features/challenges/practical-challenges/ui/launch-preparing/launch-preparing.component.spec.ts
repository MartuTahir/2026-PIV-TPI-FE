import { ComponentFixture, TestBed } from '@angular/core/testing';

import { I18nPort } from '../../../../../core/i18n';
import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';

import { LaunchPreparingComponent } from './launch-preparing.component';

describe('LaunchPreparingComponent', () => {
  let fixture: ComponentFixture<LaunchPreparingComponent>;
  let host: HTMLElement;
  let i18n: I18nPort;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LaunchPreparingComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(LaunchPreparingComponent);
    host = fixture.nativeElement as HTMLElement;
    i18n = TestBed.inject(I18nPort);
    fixture.detectChanges();
  });

  it('announces the preparing moment as a busy status region', () => {
    const region = host.querySelector('section');

    expect(region?.getAttribute('aria-busy')).toBe('true');
    expect(region?.getAttribute('aria-labelledby')).toBe('launch-preparing-title');
    expect(host.querySelector('[role="status"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="preparing-status"]')).not.toBeNull();
    expect(host.textContent).toContain(i18n.t('attemptPreparing.statusTitle'));
    expect(host.textContent).toContain(i18n.t('attemptPreparing.statusBody'));
  });

  it('lists the same three steps as the real launch flow', () => {
    const steps = host.querySelectorAll('.preparing-overview li');

    expect(steps.length).toBe(3);
    expect(steps[0].textContent).toContain(i18n.t('attemptLaunch.overview.download'));
    expect(steps[1].textContent).toContain(i18n.t('attemptLaunch.overview.open'));
    expect(steps[2].textContent).toContain(i18n.t('attemptLaunch.overview.connect'));
  });

  it('holds the command place with a skeleton while it is created', () => {
    const command = host.querySelector('[data-testid="preparing-command"]');

    expect(command).not.toBeNull();
    expect(command?.querySelector('generic-skeleton')).not.toBeNull();
    expect(command?.textContent).toContain(i18n.t('attemptPreparing.commandLoading'));
    expect(host.textContent).toContain(i18n.t('attemptPreparing.commandBody'));
  });
});
