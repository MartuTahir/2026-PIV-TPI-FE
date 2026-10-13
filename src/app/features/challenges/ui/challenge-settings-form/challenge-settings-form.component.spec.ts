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
      settings({ allowedItemEffects: ['SHIELD'], maxItemsPerAttempt: 2 }),
    );

    component.setBoolean('itemsAllowed', false);

    expect(component.settings().allowedItemEffects).toEqual([]);
    expect(component.settings().maxItemsPerAttempt).toBeNull();
  });

  it('toggles the LLM assistant variant', () => {
    fixture.componentRef.setInput('settings', settings({ llmAllowed: true }));

    component.setBoolean('llmAllowed', false);

    expect(component.settings().llmAllowed).toBe(false);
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

  it('allows and forbids each effect with its checkbox', () => {
    component.setEffect('SHIELD', true);
    component.setEffect('BOOST_XP', true);

    expect(component.settings().allowedItemEffects).toEqual(['SHIELD', 'BOOST_XP']);
    expect(component.effectChecked('SHIELD')).toBe(true);
    expect(component.effectChecked('BOOST_COINS')).toBe(false);

    component.setEffect('SHIELD', false);

    expect(component.settings().allowedItemEffects).toEqual(['BOOST_XP']);
  });

  it('treats an effect saved with its Accounting code as the same effect and keeps its name', () => {
    fixture.componentRef.setInput('settings', settings({ allowedItemEffects: ['XP_MULTIPLIER'] }));

    expect(component.effectChecked('BOOST_XP')).toBe(true);

    component.setEffect('SHIELD', true);

    expect(component.settings().allowedItemEffects).toEqual(['XP_MULTIPLIER', 'SHIELD']);

    component.setEffect('BOOST_XP', false);

    expect(component.settings().allowedItemEffects).toEqual(['SHIELD']);
  });

  describe('effects saved before the engine restricted them', () => {
    it('reports them and blocks saving instead of quietly allowing every effect', async () => {
      fixture.componentRef.setInput('settings', settings({ allowedItemEffects: ['PROTECT_LIFE'] }));
      await fixture.whenStable();

      const message =
        'Este desafío limitaba los items a efectos que ya no existen (PROTECT_LIFE). Marcá los efectos que querés permitir para poder guardar.';
      expect(component.effectsError()).toBe(message);
      expect(component.hasErrors()).toBe(true);
      const effects = (fixture.nativeElement as HTMLElement).querySelector<HTMLFieldSetElement>(
        'fieldset.settings-effects',
      );
      expect(effects?.getAttribute('aria-invalid')).toBe('true');
      expect(effects?.getAttribute('aria-describedby')).toContain(component.effectsErrorId);
      expect(effects?.querySelector('#' + component.effectsErrorId)?.textContent?.trim()).toBe(
        message,
      );
    });

    it('drops them once the professor checks an effect', () => {
      fixture.componentRef.setInput(
        'settings',
        settings({ allowedItemEffects: ['PROTECT_LIFE', 'XP_MULTIPLIER'] }),
      );

      component.setEffect('SHIELD', true);

      expect(component.settings().allowedItemEffects).toEqual(['XP_MULTIPLIER', 'SHIELD']);
      expect(component.hasErrors()).toBe(false);
    });

    it('allows every effect only when the professor unchecks the last one', () => {
      fixture.componentRef.setInput(
        'settings',
        settings({ allowedItemEffects: ['PROTECT_LIFE', 'SHIELD'] }),
      );

      component.setEffect('SHIELD', false);

      expect(component.settings().allowedItemEffects).toEqual([]);
      expect(component.hasErrors()).toBe(false);
    });
  });

  it('allows at most three items per attempt, as the engine does', () => {
    component.setInteger('maxItemsPerAttempt', '4');

    expect(component.errorFor('maxItemsPerAttempt')).toBe('Ingresá un valor entre 0 y 3.');

    component.setInteger('maxItemsPerAttempt', '3');

    expect(component.errorFor('maxItemsPerAttempt')).toBe('');
    expect(component.hasErrors()).toBe(false);
  });

  it('no longer offers the options the engine stopped applying', async () => {
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).not.toContain('Apertura de intentos');
    expect(text).not.toContain('Vida en juego');
    expect(text).not.toContain('desafío de recuperación');
    expect(text).not.toContain('Visible antes de la apertura');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('input[type="datetime-local"]'),
    ).toBeNull();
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

  it('disables onTimeLimit and applies control-disabled when timeLimitMinutes has no value', async () => {
    fixture.componentRef.setInput('settings', settings({ timeLimitMinutes: null }));
    await fixture.whenStable();

    expect(component.isTimeLimitDisabled()).toBe(true);

    const root = fixture.nativeElement as HTMLElement;
    const onTimeLimitSelect = Array.from(root.querySelectorAll('generic-select')).find(el =>
      el.textContent?.includes('Al vencer el tiempo'),
    );
    expect(onTimeLimitSelect).not.toBeNull();
    expect(onTimeLimitSelect?.classList.contains('control-disabled')).toBe(true);
    const nativeSelect = onTimeLimitSelect?.querySelector('select');
    expect(nativeSelect?.disabled).toBe(true);

    component.setTimeLimitAction('CLOSE');
    expect(component.settings().onTimeLimit).toBeNull();
  });

  it('enables onTimeLimit when timeLimitMinutes has a valid value', async () => {
    fixture.componentRef.setInput(
      'settings',
      settings({ timeLimitMinutes: 60, onTimeLimit: 'SUBMIT' }),
    );
    await fixture.whenStable();

    expect(component.isTimeLimitDisabled()).toBe(false);

    const root = fixture.nativeElement as HTMLElement;
    const onTimeLimitSelect = Array.from(root.querySelectorAll('generic-select')).find(el =>
      el.textContent?.includes('Al vencer el tiempo'),
    );
    expect(onTimeLimitSelect?.classList.contains('control-disabled')).toBe(false);
    const nativeSelect = onTimeLimitSelect?.querySelector('select');
    expect(nativeSelect?.disabled).toBe(false);

    component.setTimeLimitAction('CLOSE');
    expect(component.settings().onTimeLimit).toBe('CLOSE');
  });

  it('disables latePenaltyPercent when latePolicy is not ACCEPT_WITH_PENALTY', async () => {
    fixture.componentRef.setInput('settings', settings({ latePolicy: 'ACCEPT' }));
    await fixture.whenStable();

    expect(component.isLatePenaltyDisabled()).toBe(true);

    const root = fixture.nativeElement as HTMLElement;
    const latePenaltyInput = Array.from(root.querySelectorAll('generic-input')).find(el =>
      el.textContent?.includes('Penalización por entrega tardía'),
    );
    expect(latePenaltyInput).not.toBeNull();
    expect(latePenaltyInput?.classList.contains('control-disabled')).toBe(true);
    const nativeInput = latePenaltyInput?.querySelector('input');
    expect(nativeInput?.disabled).toBe(true);
  });

  it('enables latePenaltyPercent only when latePolicy is ACCEPT_WITH_PENALTY', async () => {
    fixture.componentRef.setInput(
      'settings',
      settings({ latePolicy: 'ACCEPT_WITH_PENALTY', latePenaltyPercent: 20 }),
    );
    await fixture.whenStable();

    expect(component.isLatePenaltyDisabled()).toBe(false);

    const root = fixture.nativeElement as HTMLElement;
    const latePenaltyInput = Array.from(root.querySelectorAll('generic-input')).find(el =>
      el.textContent?.includes('Penalización por entrega tardía'),
    );
    expect(latePenaltyInput?.classList.contains('control-disabled')).toBe(false);
    const nativeInput = latePenaltyInput?.querySelector('input');
    expect(nativeInput?.disabled).toBe(false);
  });

  it('disables item fields when itemsAllowed is false', async () => {
    fixture.componentRef.setInput(
      'settings',
      settings({ itemsAllowed: false, allowedItemEffects: [], maxItemsPerAttempt: null }),
    );
    await fixture.whenStable();

    expect(component.isItemsDisabled()).toBe(true);

    const root = fixture.nativeElement as HTMLElement;
    const effects = root.querySelector<HTMLFieldSetElement>('fieldset.settings-effects');
    const maxItemsInput = Array.from(root.querySelectorAll('generic-input')).find(el =>
      el.textContent?.includes('items por intento'),
    );

    expect(effects?.classList.contains('control-disabled')).toBe(true);
    const effectBoxes = Array.from(effects?.querySelectorAll('input[type="checkbox"]') ?? []);
    expect(effectBoxes.length).toBe(3);
    expect(effectBoxes.every(box => (box as HTMLInputElement).disabled)).toBe(true);
    expect(maxItemsInput?.classList.contains('control-disabled')).toBe(true);
    expect(maxItemsInput?.querySelector('input')?.disabled).toBe(true);

    component.setEffect('SHIELD', true);
    expect(component.settings().allowedItemEffects).toEqual([]);

    component.setInteger('maxItemsPerAttempt', 2);
    expect(component.settings().maxItemsPerAttempt).toBeNull();
  });

  it('enables item fields when itemsAllowed is true', async () => {
    fixture.componentRef.setInput(
      'settings',
      settings({ itemsAllowed: true, allowedItemEffects: ['SHIELD'], maxItemsPerAttempt: 2 }),
    );
    await fixture.whenStable();

    expect(component.isItemsDisabled()).toBe(false);

    const root = fixture.nativeElement as HTMLElement;
    const effects = root.querySelector<HTMLFieldSetElement>('fieldset.settings-effects');
    const maxItemsInput = Array.from(root.querySelectorAll('generic-input')).find(el =>
      el.textContent?.includes('items por intento'),
    );

    expect(effects?.classList.contains('control-disabled')).toBe(false);
    expect(effects?.textContent).toContain('Escudo');
    const shield = Array.from(effects?.querySelectorAll('generic-checkbox') ?? []).find(box =>
      box.textContent?.includes('Escudo'),
    );
    expect(shield?.querySelector('input')?.checked).toBe(true);
    expect(shield?.querySelector('input')?.disabled).toBe(false);
    expect(maxItemsInput?.classList.contains('control-disabled')).toBe(false);
    expect(maxItemsInput?.querySelector('input')?.disabled).toBe(false);

    component.setInteger('maxItemsPerAttempt', 3);
    expect(component.settings().maxItemsPerAttempt).toBe(3);
  });

  it('does not render the complexity field in the lives section', async () => {
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const complexityField = Array.from(root.querySelectorAll('generic-input')).find(el =>
      el.textContent?.toLowerCase().includes('complejidad'),
    );
    expect(complexityField).toBeUndefined();
  });
});
