import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CHALLENGE_SETTINGS_DEFAULTS, ChallengeSettings } from '../../types/challenge-settings';
import { ChallengeRulesCardComponent } from './challenge-rules-card.component';

const settings = (overrides: Partial<ChallengeSettings> = {}): ChallengeSettings => ({
  ...CHALLENGE_SETTINGS_DEFAULTS,
  ...overrides,
});

describe('ChallengeRulesCardComponent', () => {
  let fixture: ComponentFixture<ChallengeRulesCardComponent>;
  let component: ChallengeRulesCardComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChallengeRulesCardComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(ChallengeRulesCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings());
    fixture.detectChanges();
  });

  it('translates retries to attempts and back', () => {
    fixture.componentRef.setInput('retries', '2');
    expect(component.attempts()).toBe(3);
    component.updateAttempts(5);
    expect(component.retries()).toBe('4');
  });

  it('keeps an empty time limit as null and clears its action', () => {
    fixture.componentRef.setInput(
      'settings',
      settings({ timeLimitMinutes: 20, onTimeLimit: 'CLOSE' }),
    );
    component.updateTimeLimit(null);
    expect(component.settings().timeLimitMinutes).toBeNull();
    expect(component.settings().onTimeLimit).toBeNull();
  });

  it('clears dependent item settings when store items are turned off', () => {
    fixture.componentRef.setInput(
      'settings',
      settings({ allowedItemEffects: ['SHIELD'], maxItemsPerAttempt: 2 }),
    );
    component.updateItemsAllowed(false);
    expect(component.settings().itemsAllowed).toBe(false);
    expect(component.settings().allowedItemEffects).toEqual([]);
    expect(component.settings().maxItemsPerAttempt).toBeNull();
  });

  it('preserves hidden settings while editing a visible field', () => {
    fixture.componentRef.setInput(
      'settings',
      settings({
        latePolicy: 'REJECT',
        resultsVisibility: 'AFTER_CLOSE',
        allowedItemEffects: ['SHIELD'],
      }),
    );
    component.updateRounding('DOWN');
    expect(component.settings().latePolicy).toBe('REJECT');
    expect(component.settings().resultsVisibility).toBe('AFTER_CLOSE');
    expect(component.settings().allowedItemEffects).toEqual(['SHIELD']);
    expect(component.settings().scoreRounding).toBe('DOWN');
  });

  it('locks theoretical grading at automatic', () => {
    fixture.componentRef.setInput('type', 'THEORETICAL');
    component.updateGradingMode('MANUAL');
    expect(component.gradingLocked()).toBe(true);
    expect(component.settings().gradingMode).toBe('AUTOMATIC');
  });

  it('converts XP points to the engine multiplier and back', () => {
    fixture.componentRef.setInput('context', {
      retries: null,
      approvalThreshold: null,
      baseXp: 200,
    });
    component.updateXp('350');
    expect(component.settings().xpMultiplier).toBe(1.75);
    expect(component.xpPoints()).toBe('350');
  });

  it('reports the same settings ranges and XP precision errors as the former settings form', () => {
    fixture.componentRef.setInput('context', {
      retries: null,
      approvalThreshold: null,
      baseXp: 200,
    });
    fixture.componentRef.setInput(
      'settings',
      settings({ coins: 100001, timeLimitMinutes: 0, xpMultiplier: 1.234 }),
    );

    expect(component.errors()).toEqual({
      coins: 'Ingresá un valor entre 0 y 100000.',
      timeLimitMinutes: 'Ingresá un valor entre 1 y 10080.',
      xpMultiplier: 'Ingresá entre 0 y 2000 puntos.',
    });
    expect(component.hasErrors()).toBe(true);
  });

  it('allows empty settings and null XP multipliers', () => {
    fixture.componentRef.setInput(
      'settings',
      settings({ coins: null, timeLimitMinutes: null, xpMultiplier: null }),
    );

    expect(component.errors()).toEqual({});
    expect(component.hasErrors()).toBe(false);
  });

  it('renders the unavailable AI block inert and does not change any settings', () => {
    const before = component.settings();
    const aiBlock = (fixture.nativeElement as HTMLElement).querySelector('.ai-ctl');
    const switchElement = aiBlock?.querySelector<HTMLButtonElement>('#aiSwitch');
    const chips = aiBlock?.querySelectorAll<HTMLButtonElement>('.ai-chip');

    expect(switchElement?.disabled).toBe(true);
    expect(switchElement?.getAttribute('aria-disabled')).toBe('true');
    expect(chips?.length).toBe(2);
    chips?.forEach(chip => {
      expect(chip.disabled).toBe(true);
      expect(chip.getAttribute('aria-disabled')).toBe('true');
    });
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.visually-hidden')?.textContent,
    ).toContain('Esta función todavía no está disponible.');
    expect(component.settings()).toEqual(before);
  });
});
