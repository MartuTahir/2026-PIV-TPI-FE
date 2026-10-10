import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CHALLENGE_SETTINGS_DEFAULTS, ChallengeSettings } from '../../types/challenge-settings';
import { ChallengeSettingsFormComponent } from './challenge-settings-form.component';

const settings = (overrides: Partial<ChallengeSettings> = {}): ChallengeSettings => ({
  ...CHALLENGE_SETTINGS_DEFAULTS,
  ...overrides,
});

describe('ChallengeSettingsFormComponent', () => {
  let fixture: ComponentFixture<ChallengeSettingsFormComponent>;
  let component: ChallengeSettingsFormComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengeSettingsFormComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(ChallengeSettingsFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings());
  });

  it('normalizes the late penalty when the policy does not penalize', () => {
    fixture.componentRef.setInput(
      'settings',
      settings({ latePolicy: 'ACCEPT_WITH_PENALTY', latePenaltyPercent: 20 }),
    );

    component.setLatePolicy('ACCEPT');

    expect(component.settings().latePenaltyPercent).toBeNull();
  });

  it('drops item options when items are disabled', () => {
    fixture.componentRef.setInput(
      'settings',
      settings({ allowedItemEffects: ['PROTECT_LIFE'], maxItemsPerAttempt: 2 }),
    );

    component.setBoolean('itemsAllowed', false);

    expect(component.settings().allowedItemEffects).toEqual([]);
    expect(component.settings().maxItemsPerAttempt).toBeNull();
  });

  it('drops the LLM complexity when the variant is disabled', () => {
    fixture.componentRef.setInput('settings', settings({ llmComplexity: 'high' }));

    component.setBoolean('llmAllowed', false);

    expect(component.settings().llmComplexity).toBeNull();
  });

  it('falls back to the engine default when a required integer is emptied', () => {
    component.setInteger('maxScore', '');

    expect(component.settings().maxScore).toBe(CHALLENGE_SETTINGS_DEFAULTS.maxScore);
  });

  it('keeps an emptied optional integer as null', () => {
    component.setInteger('coins', '');

    expect(component.settings().coins).toBeNull();
  });

  it('requires the late penalty while the policy penalizes', () => {
    fixture.componentRef.setInput('settings', settings({ latePolicy: 'ACCEPT_WITH_PENALTY' }));

    expect(component.latePenaltyError()).not.toBe('');

    component.setInteger('latePenaltyPercent', '25');

    expect(component.latePenaltyError()).toBe('');
  });

  it('converts the attempt window to instants and back', () => {
    component.setInstant('opensAt', '2026-10-10T12:00');

    expect(component.settings().opensAt).toBe(new Date('2026-10-10T12:00').toISOString());

    component.setInstant('opensAt', '');

    expect(component.settings().opensAt).toBeNull();
  });

  it('keeps the typed effects and reports the invalid names', () => {
    component.setEffects('protect_life, boost_xp, bad effect');

    expect(component.settings().allowedItemEffects).toEqual([
      'PROTECT_LIFE',
      'BOOST_XP',
      'BAD EFFECT',
    ]);
    expect(component.errorFor('allowedItemEffects')).not.toBe('');
    expect(component.hasErrors()).toBe(true);
  });

  it('accepts the default settings as valid', () => {
    expect(component.hasErrors()).toBe(false);
  });

  it('rejects values outside the ranges the engine validates', () => {
    component.setInteger('maxScore', '0');
    component.setInteger('cooldownMinutes', '20000');

    expect(component.errorFor('maxScore')).not.toBe('');
    expect(component.errorFor('cooldownMinutes')).not.toBe('');
    expect(component.hasErrors()).toBe(true);
  });

  it('rejects an XP multiplier with more decimals than the engine stores', () => {
    component.setXpMultiplier('1.005');

    expect(component.errorFor('xpMultiplier')).not.toBe('');

    component.setXpMultiplier('1.05');

    expect(component.errorFor('xpMultiplier')).toBe('');
  });

  it('rejects more effects than the engine admits', () => {
    component.setEffects(Array.from({ length: 21 }, (_, index) => `EFFECT_${index}`).join(', '));

    expect(component.errorFor('allowedItemEffects')).not.toBe('');
  });

  it('keeps the typed separators while the parsed effects do not change', () => {
    component.setEffects('PROTECT_LIFE,');

    expect(component.effectsDraft()).toBe('PROTECT_LIFE,');
  });

  it('reports an out-of-order attempt window', () => {
    fixture.componentRef.setInput(
      'settings',
      settings({ opensAt: '2026-10-11T12:00:00Z', closesAt: '2026-10-10T12:00:00Z' }),
    );

    expect(component.windowError()).not.toBe('');
  });

  it('retains edited values when a settings group is closed and reopened', async () => {
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const grading = root.querySelectorAll('details')[1];
    const toggle = grading.querySelector('summary')!;
    toggle.click();
    await fixture.whenStable();

    const field = Array.from(grading.querySelectorAll('generic-input')).find(input =>
      input.textContent?.includes('Escala de puntaje'),
    )!;
    const input = field.querySelector('input')!;
    input.value = '80';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();

    toggle.click();
    await fixture.whenStable();
    expect(grading.open).toBe(false);
    toggle.click();
    await fixture.whenStable();

    expect(grading.open).toBe(true);
    expect(component.settings().maxScore).toBe(80);
    expect(input.value).toBe('80');
  });

  it('renders the translated field labels', async () => {
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Escala de puntaje');
  });
});
