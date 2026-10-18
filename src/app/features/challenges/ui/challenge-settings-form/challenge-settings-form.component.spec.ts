import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  CHALLENGE_SETTINGS_DEFAULTS,
  ChallengeSettings,
  EMPTY_SETTINGS_CONTEXT,
  SettingsContext,
} from '../../types/challenge-settings';
import { ChallengeSettingsFormComponent } from './challenge-settings-form.component';
import { provideFakeAuthoringParameters } from '../../data-access/authoring-parameters.testing';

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
      providers: [provideFakeAuthoringParameters(), provideSpanishI18n()],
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

  describe('sections (disclosure layout)', () => {
    it('starts with only the first group open', () => {
      expect(component.isOpen('window')).toBe(true);
      for (const id of ['grading', 'rewards', 'items', 'lives', 'visibility'] as const) {
        expect(component.isOpen(id)).toBe(false);
      }
      expect(component.allOpen()).toBe(false);
    });

    it('opens and closes a group without touching the others', () => {
      component.setOpen('items', true);
      expect(component.isOpen('items')).toBe(true);
      expect(component.isOpen('window')).toBe(true);

      component.setOpen('items', false);
      component.setOpen('window', false);
      expect(component.isOpen('items')).toBe(false);
      expect(component.isOpen('window')).toBe(false);
      expect(component.isOpen('grading')).toBe(false);
    });

    it('expands and collapses every group', () => {
      component.expandAll();
      expect(component.allOpen()).toBe(true);

      component.collapseAll();
      expect(component.allOpen()).toBe(false);
      expect(component.isOpen('window')).toBe(false);
    });

    it('summarizes each group with the values it holds', () => {
      const summaries = component.summaries();

      expect(summaries.window).toContain('Definí cuándo se resuelve el desafío');
      expect(summaries.grading).toContain('Elegí cómo se evalúa el trabajo');
      expect(summaries.rewards).toContain('Configurá las recompensas');
      expect(summaries.items).toContain('Decidí si se pueden usar ítems');
      expect(summaries.lives).toContain('Elegí si el desafío puede ofrecer');
      expect(summaries.visibility).toContain('Definí cuándo pueden ver');
      expect(summaries.window).toContain('Estándar');
    });

    it('follows the settings in the summaries', () => {
      fixture.componentRef.setInput(
        'settings',
        settings({
          timeLimitMinutes: 45,
          latePolicy: 'REJECT',
          coins: 120,
          xpMultiplier: 1.5,
          itemsAllowed: false,
          llmAllowed: false,
          resultsVisibility: 'AFTER_CLOSE',
        }),
      );

      const summaries = component.summaries();
      expect(summaries.window).toContain('Definí cuándo se resuelve el desafío');
      expect(summaries.rewards).toContain('Configurá las recompensas');
      expect(summaries.items).toContain('Decidí si se pueden usar ítems');
      expect(summaries.lives).toContain('Elegí si el desafío puede ofrecer');
      expect(summaries.visibility).toContain('Definí cuándo pueden ver');
      expect(summaries.window).toContain('Personalizado');
    });

    it('counts the allowed effects instead of listing them', () => {
      fixture.componentRef.setInput(
        'settings',
        settings({ allowedItemEffects: ['SHIELD', 'BOOST_XP'] }),
      );

      expect(component.summaries().items).toBe(
        'Decidí si se pueden usar ítems y qué efectos tienen. · Personalizado',
      );
    });

    it('replaces the summary of a group with its error count', () => {
      fixture.componentRef.setInput(
        'settings',
        settings({ timeLimitMinutes: 99999, cooldownMinutes: 99999 }),
      );

      expect(component.summaries().window).toBe(
        'Definí cuándo se resuelve el desafío y cómo se manejan las entregas tardías. · Revisá los campos (2) · Personalizado',
      );
      expect(component.summaries().grading).toBe(
        'Elegí cómo se evalúa el trabajo y se determina el resultado. · Estándar',
      );
    });

    it('reports no group with errors for valid settings', () => {
      expect(component.sectionsWithErrors()).toEqual([]);
      expect(component.revealErrors()).toBeNull();
      expect(component.isOpen('grading')).toBe(false);
    });

    it('lists the groups with errors in display order', () => {
      fixture.componentRef.setInput(
        'settings',
        settings({ xpMultiplier: 99, timeLimitMinutes: 0, maxScore: 5000 }),
      );

      expect(component.sectionsWithErrors()).toEqual(['window', 'grading', 'rewards']);
    });

    it('opens every group with an error and returns the first one', () => {
      fixture.componentRef.setInput('settings', settings({ xpMultiplier: 99, maxScore: 5000 }));
      component.collapseAll();

      const first = component.revealErrors();

      expect(first).toBe('grading');
      expect(component.isOpen('grading')).toBe(true);
      expect(component.isOpen('rewards')).toBe(true);
      expect(component.isOpen('window')).toBe(false);
      expect(component.isOpen('items')).toBe(false);
    });

    it('keeps the groups the professor already had open when revealing errors', () => {
      fixture.componentRef.setInput('settings', settings({ xpMultiplier: 99 }));
      component.setOpen('visibility', true);

      component.revealErrors();

      expect(component.isOpen('visibility')).toBe(true);
      expect(component.isOpen('rewards')).toBe(true);
    });

    it('maps the items errors to the items group', () => {
      fixture.componentRef.setInput(
        'settings',
        settings({ allowedItemEffects: ['NOT_AN_EFFECT'] }),
      );

      expect(component.sectionsWithErrors()).toEqual(['items']);
    });
  });

  describe('standard values and optional fields', () => {
    it('says which value the engine applies when a control is left alone', () => {
      const standards = component.standards();

      expect(standards.latePolicy).toBe('Estándar: Aceptar');
      expect(standards.gradingMode).toBe('Estándar: Automática');
      expect(standards.countedAttempt).toBe('Estándar: Mejor intento');
      expect(standards.resultsVisibility).toBe('Estándar: Al corregir');
      expect(standards.thresholdInclusive).toBe('Estándar: desactivado');
      expect(standards.qualityVariationEnabled).toBe('Estándar: activado');
      expect(standards.itemsAllowed).toBe('Estándar: activado');
      expect(standards.llmAllowed).toBe('Estándar: activado');
    });

    it('does not mark a group as modified while it holds the standard values', () => {
      for (const id of ['window', 'grading', 'rewards', 'items', 'lives', 'visibility'] as const) {
        expect(component.customizedIn(id)).toBe(false);
      }
      expect(component.summaries().window).not.toContain('Modificado');
    });

    it('marks only the group that holds a changed value', () => {
      fixture.componentRef.setInput('settings', settings({ coins: 10 }));

      expect(component.customizedIn('rewards')).toBe(true);
      expect(component.customizedIn('window')).toBe(false);
      expect(component.customizedIn('grading')).toBe(false);
      expect(component.summaries().rewards).toBe(
        'Configurá las recompensas que pueden obtener los estudiantes. · Personalizado',
      );
    });

    it('does not count the order of the allowed effects as a change', () => {
      fixture.componentRef.setInput('settings', settings({ allowedItemEffects: [] }));
      expect(component.customizedIn('items')).toBe(false);

      fixture.componentRef.setInput('settings', settings({ allowedItemEffects: ['BOOST_XP'] }));
      expect(component.customizedIn('items')).toBe(true);
    });

    it('restores a group to the standard values without touching the others', () => {
      fixture.componentRef.setInput(
        'settings',
        settings({
          timeLimitMinutes: 30,
          latePolicy: 'ACCEPT_WITH_PENALTY',
          latePenaltyPercent: 20,
          maxScore: 200,
        }),
      );

      component.resetSection('window');

      const current = component.settings();
      expect(current.timeLimitMinutes).toBeNull();
      expect(current.latePolicy).toBe('ACCEPT');
      expect(current.latePenaltyPercent).toBeNull();
      expect(current.maxScore).toBe(200);
      expect(component.customizedIn('window')).toBe(false);
      expect(component.customizedIn('grading')).toBe(true);
    });

    it('resets the effect list to a fresh empty list, not the shared default one', () => {
      fixture.componentRef.setInput('settings', settings({ allowedItemEffects: ['SHIELD'] }));

      component.resetSection('items');

      expect(component.settings().allowedItemEffects).toEqual([]);
      expect(component.settings().allowedItemEffects).not.toBe(
        CHALLENGE_SETTINGS_DEFAULTS.allowedItemEffects,
      );
    });

    it('does not reset anything while the form is disabled', () => {
      fixture.componentRef.setInput('settings', settings({ coins: 10 }));
      fixture.componentRef.setInput('disabled', true);

      component.resetSection('rewards');

      expect(component.settings().coins).toBe(10);
    });

    it('renders placeholders that say what an empty field means', () => {
      component.expandAll();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;

      const placeholders = [...root.querySelectorAll('input')].map(input =>
        input.getAttribute('placeholder'),
      );
      expect(placeholders).toContain('Sin límite');
      expect(placeholders).toContain('Estándar del motor');
      expect(placeholders).toContain('Ej.: 1.5 agrega un 50 % de experiencia');
      expect(placeholders).toContain('0 (sin espera)');
    });

    it('shows the standard value next to the controls that have one', () => {
      component.expandAll();
      fixture.detectChanges();
      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

      expect(text).toContain('Estándar: Aceptar');
      expect(text).toContain('Estándar: Automática');
      expect(text).toContain('Estándar: Al corregir');
    });

    it('marks the late penalty as required only with the policy that needs it', () => {
      component.expandAll();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const text = (): string => root.textContent ?? '';
      expect(text()).not.toContain('Obligatorio con esta política.');

      fixture.componentRef.setInput(
        'settings',
        settings({ latePolicy: 'ACCEPT_WITH_PENALTY', latePenaltyPercent: 10 }),
      );
      fixture.detectChanges();

      expect(text()).toContain('Obligatorio con esta política.');
    });

    it('shows the reset action only for a modified group', () => {
      component.expandAll();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      expect(root.textContent).not.toContain('Restablecer valores estándar');

      fixture.componentRef.setInput('settings', settings({ retryPenaltyPercent: 15 }));
      fixture.detectChanges();

      const matches = (root.textContent ?? '').split('Restablecer valores estándar').length - 1;
      expect(matches).toBe(1);
    });
  });

  describe('dependencies on the basic fields', () => {
    const context = (overrides: Partial<SettingsContext> = {}): SettingsContext => ({
      ...EMPTY_SETTINGS_CONTEXT,
      ...overrides,
    });

    it('treats a missing context as "more than one attempt"', () => {
      expect(component.singleAttempt()).toBe(false);
      expect(component.isRetryOptionDisabled()).toBe(false);
    });

    it('only retries 0 means a single attempt', () => {
      for (const [retries, single] of [
        [0, true],
        [1, false],
        [2, false],
        [null, false],
      ] as const) {
        fixture.componentRef.setInput('context', context({ retries }));
        expect(component.singleAttempt()).toBe(single);
      }
    });

    it('puts the options that need a second attempt back on standard when retries become 0', () => {
      fixture.componentRef.setInput('context', context({ retries: 2 }));
      fixture.componentRef.setInput(
        'settings',
        settings({
          cooldownMinutes: 30,
          retryPenaltyPercent: 20,
          countedAttempt: 'LAST',
          maxScore: 200,
          coins: 40,
        }),
      );
      fixture.detectChanges();

      fixture.componentRef.setInput('context', context({ retries: 0 }));
      fixture.detectChanges();

      const current = component.settings();
      expect(current.cooldownMinutes).toBe(0);
      expect(current.retryPenaltyPercent).toBe(0);
      expect(current.countedAttempt).toBe('BEST');
      expect(current.maxScore).toBe(200);
      expect(current.coins).toBe(40);
    });

    it('does not touch the values of a challenge that is already loaded with 0 retries', () => {
      fixture.componentRef.setInput(
        'settings',
        settings({ cooldownMinutes: 30, retryPenaltyPercent: 20, countedAttempt: 'LAST' }),
      );
      fixture.componentRef.setInput('context', context({ retries: 0 }));
      fixture.detectChanges();

      expect(component.settings().cooldownMinutes).toBe(30);
      expect(component.settings().retryPenaltyPercent).toBe(20);
      expect(component.settings().countedAttempt).toBe('LAST');
    });

    it('keeps the standard values, and unlocks the controls, when retries come back', () => {
      fixture.componentRef.setInput('context', context({ retries: 2 }));
      fixture.componentRef.setInput('settings', settings({ cooldownMinutes: 30 }));
      fixture.detectChanges();
      fixture.componentRef.setInput('context', context({ retries: 0 }));
      fixture.detectChanges();

      fixture.componentRef.setInput('context', context({ retries: 3 }));
      fixture.detectChanges();

      expect(component.isRetryOptionDisabled()).toBe(false);
      expect(component.settings().cooldownMinutes).toBe(0);
      component.setInteger('cooldownMinutes', '15');
      expect(component.settings().cooldownMinutes).toBe(15);
    });

    it('ignores edits to the retry-only options while there is a single attempt', () => {
      fixture.componentRef.setInput('context', context({ retries: 0 }));

      component.setInteger('cooldownMinutes', '45');
      component.setInteger('retryPenaltyPercent', '10');
      component.setCountedAttempt('LAST');

      expect(component.settings().cooldownMinutes).toBe(0);
      expect(component.settings().retryPenaltyPercent).toBe(0);
      expect(component.settings().countedAttempt).toBe('BEST');
    });

    it('still lets the other options be edited with a single attempt', () => {
      fixture.componentRef.setInput('context', context({ retries: 0 }));

      component.setInteger('maxScore', '200');
      component.setInteger('coins', '30');

      expect(component.settings().maxScore).toBe(200);
      expect(component.settings().coins).toBe(30);
    });

    it('says "single attempt" in the grading summary instead of the counted attempt', () => {
      fixture.componentRef.setInput('context', context({ retries: 0 }));

      expect(component.summaries().grading).toBe(
        'Elegí cómo se evalúa el trabajo y se determina el resultado. · Estándar',
      );

      fixture.componentRef.setInput('context', context({ retries: 1 }));

      expect(component.summaries().grading).toBe(
        'Elegí cómo se evalúa el trabajo y se determina el resultado. · Estándar',
      );
    });

    it('renders the locked controls disabled, each with its reason', () => {
      fixture.componentRef.setInput('context', context({ retries: 0 }));
      component.expandAll();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;

      const cooldown = root.querySelector<HTMLInputElement>('input[placeholder="0 (sin espera)"]');
      const penalty = root.querySelector<HTMLInputElement>(
        'input[placeholder="0 (sin penalización)"]',
      );
      expect(cooldown?.disabled).toBe(true);
      expect(penalty?.disabled).toBe(true);
      const text = root.textContent ?? '';
      expect(text).toContain('Con 0 reintentos hay un solo intento: no hay espera entre intentos.');
      expect(text).toContain('Con 0 reintentos no hay reintentos que penalizar.');
      expect(text).toContain('Con un solo intento, ese es el que cuenta.');
    });

    it('enables them again, with the standard value shown, when there can be retries', () => {
      fixture.componentRef.setInput('context', context({ retries: 2 }));
      component.expandAll();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;

      const cooldown = root.querySelector<HTMLInputElement>('input[placeholder="0 (sin espera)"]');
      expect(cooldown?.disabled).toBe(false);
      expect(root.textContent).not.toContain('Con 0 reintentos');
      expect(root.textContent).toContain('Estándar: Mejor intento');
    });

    it('does not lock them while the form is disabled for a different reason', () => {
      fixture.componentRef.setInput('disabled', true);
      fixture.componentRef.setInput('context', context({ retries: 2 }));
      fixture.detectChanges();

      expect(component.isRetryOptionDisabled()).toBe(true);
      expect(component.singleAttempt()).toBe(false);
    });

    it('names the standard coins after the engine, since the catalog no longer decides it', () => {
      expect(component.coinsPlaceholder()).toBe('Estándar del motor');

      fixture.componentRef.setInput('context', context({ retries: 0 }));

      expect(component.coinsPlaceholder()).toBe('Estándar del motor');
    });

    it('reminds the minimum score scale only when the approval threshold is known', () => {
      expect(component.maxScoreHint()).toBe('');

      fixture.componentRef.setInput('context', context({ approvalThreshold: 70 }));

      expect(component.maxScoreHint()).toBe(
        'Tiene que ser al menos el puntaje de aprobación (70).',
      );
    });
  });

  describe('field help', () => {
    it('gives every advanced option its own help button, with a name that says which', () => {
      component.expandAll();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;

      const names = [...root.querySelectorAll('app-field-help button')].map(button =>
        button.getAttribute('aria-label'),
      );

      expect(names.length).toBe(20);
      expect(new Set(names).size).toBe(20);
      expect(names).toContain('Ayuda sobre: Límite de tiempo (minutos)');
      expect(names).toContain('Ayuda sobre: Multiplicador de experiencia');
    });

    it('gives the effects fieldset its help inside the legend, not as a loose control', () => {
      component.expandAll();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;

      const legend = root.querySelector('fieldset legend');
      expect(legend?.querySelector('app-field-help button')).not.toBeNull();
    });
  });
});
