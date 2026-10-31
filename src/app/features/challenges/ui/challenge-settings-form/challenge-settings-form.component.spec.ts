import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  CHALLENGE_SETTINGS_DEFAULTS,
  ChallengeSettings,
  EMPTY_SETTINGS_CONTEXT,
  SettingsContext,
  XpRange,
} from '../../types/challenge-settings';
import { ChallengeSettingsFormComponent } from './challenge-settings-form.component';
import {
  FakeAuthoringParametersService,
  provideFakeAuthoringParameters,
} from '../../data-access/authoring-parameters.testing';
import { AuthoringParametersService } from '../../data-access/authoring-parameters.service';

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

  describe('when the experience values failed to load', () => {
    const fake = (): FakeAuthoringParametersService =>
      TestBed.inject(AuthoringParametersService) as unknown as FakeAuthoringParametersService;
    const notice = (): Element | null =>
      (fixture.nativeElement as HTMLElement).querySelector('.xp-unavailable');

    it('says why the field is blocked and reads the values again', () => {
      fixture.detectChanges();
      expect(notice()).toBeNull();

      fake().failed.set(true);
      fixture.detectChanges();

      expect(notice()?.textContent).toContain('No pudimos cargar los valores de experiencia');
      notice()?.querySelector('button')?.click();
      expect(fake().reloads).toBe(1);
    });

    it('says nothing in a read-only form, where a retry would change nothing', () => {
      fixture.componentRef.setInput('disabled', true);
      fake().failed.set(true);
      fixture.detectChanges();

      expect(notice()).toBeNull();
    });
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

  it('allows every effect when items are turned on', () => {
    component.setBoolean('itemsAllowed', true);

    expect(component.settings().itemsAllowed).toBe(true);
    expect(component.settings().allowedItemEffects).toEqual(['SHIELD', 'BOOST_XP', 'BOOST_COINS']);
    expect(component.hasErrors()).toBe(false);
  });

  it('refuses items without any effect and says so on the items switch', async () => {
    fixture.componentRef.setInput(
      'settings',
      settings({ itemsAllowed: true, allowedItemEffects: [] }),
    );
    await fixture.whenStable();

    const message =
      'Los items necesitan al menos un efecto permitido. Desactivá y volvé a activar el uso de items para permitir todos los efectos.';
    expect(component.hasErrors()).toBe(true);
    expect(component.itemsError()).toBe(message);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.settings-checkbox')?.textContent,
    ).toContain(message);
  });

  it('shows the engine refusal of the items on their switch without blocking the form', () => {
    fixture.componentRef.setInput(
      'settings',
      settings({ itemsAllowed: true, allowedItemEffects: ['SHIELD'] }),
    );
    fixture.componentRef.setInput('refusedFields', ['itemsAllowed']);

    expect(component.itemsError()).toBe(
      'El servidor no aceptó el uso de items sin efectos permitidos. Desactivá y volvé a activar el uso de items para permitir todos los efectos.',
    );
    expect(component.hasErrors()).toBe(false);

    fixture.componentRef.setInput('refusedFields', ['coins']);
    expect(component.itemsError()).toBe('');
  });

  it('keeps an emptied optional integer as null', () => {
    component.setInteger('coins', '');

    expect(component.settings().coins).toBeNull();
  });

  it('accepts the default settings as valid', () => {
    expect(component.hasErrors()).toBe(false);
  });

  describe('experience in points', () => {
    const withBase = (baseXp: number | null, xpRange: XpRange | null = null): void =>
      fixture.componentRef.setInput('context', { ...EMPTY_SETTINGS_CONTEXT, baseXp, xpRange });

    it('stays blank until the difficulty gives a base', () => {
      withBase(null);

      expect(component.xpPoints()).toBe('');
      expect(component.settings().xp).toBeNull();
    });

    it('shows the base of the difficulty as a hint while the professor chooses nothing', () => {
      withBase(202);

      expect(component.xpPoints()).toBe('');
      expect(component.xpPlaceholder()).toBe('202');
      expect(component.settings().xp).toBeNull();
    });

    it('stores the points as the maximum XP the engine expects', () => {
      withBase(80, { min: 0, max: 202 });

      component.setXpPoints('150');
      expect(component.settings().xp).toBe(150);
      expect(component.settings().xpSemantics).toBe('MAX_PROPORTIONAL');
      expect(component.xpPoints()).toBe('150');

      component.setXpPoints('0');
      expect(component.settings().xp).toBe(0);

      component.setXpPoints('');
      expect(component.settings().xp).toBeNull();
      expect(component.settings().xpSemantics).toBe('FLAT');
    });

    it('rejects invalid text without rewriting it into a different XP value', () => {
      withBase(80, { min: 0, max: 202 });
      component.setXpPoints('150');

      for (const value of ['150.5', '-150', '150xp', 150.5]) {
        component.setXpPoints(value);
        expect(component.settings().xp).toBe(150);
        expect(component.xpPoints()).toBe(String(value));
        expect(component.errorFor('xp')).not.toBe('');
      }
    });

    it('keeps a loaded flat award fixed when its value changes and labels it accordingly', () => {
      withBase(202, { min: 202, max: 500 });
      fixture.componentRef.setInput('settings', settings({ xp: 300, xpSemantics: 'FLAT' }));
      fixture.detectChanges();

      expect(component.xpLabel()).toBe('XP a otorgar');
      component.setXpPoints('350');

      expect(component.settings().xp).toBe(350);
      expect(component.settings().xpSemantics).toBe('FLAT');
      expect(component.xpLabel()).toBe('XP a otorgar');
    });

    it('does not reject loaded XP until the professor edits it', () => {
      withBase(300, { min: 202, max: 500 });
      fixture.componentRef.setInput('settings', settings({ xp: 150 }));
      fixture.detectChanges();

      expect(component.errorFor('xp')).toBe('');
      expect(component.hasErrors()).toBe(false);

      component.setXpPoints('150');
      expect(component.errorFor('xp')).toContain('202');
      expect(component.errorFor('xp')).toContain('500');
      expect(component.hasErrors()).toBe(true);
    });

    it('rejects loaded XP when the difficulty window changes, but not when it stays the same', async () => {
      withBase(300, { min: 202, max: 500 });
      fixture.componentRef.setInput('settings', settings({ xp: 500 }));
      fixture.detectChanges();
      await fixture.whenStable();

      withBase(80, { min: 0, max: 202 });
      fixture.detectChanges();
      expect(component.errorFor('xp')).toContain('202');
      expect(component.hasErrors()).toBe(true);

      withBase(300, { min: 202, max: 500 });
      fixture.componentRef.setInput('settings', settings({ xp: 150 }));
      fixture.detectChanges();
      await fixture.whenStable();
      expect(component.errorFor('xp')).toBe('');
      expect(component.hasErrors()).toBe(false);
    });

    it('resets the edited XP state when the loaded challenge changes', () => {
      withBase(300, { min: 202, max: 500 });
      fixture.componentRef.setInput('challengeKey', 'challenge-1');
      fixture.componentRef.setInput('settings', settings({ xp: 150 }));
      fixture.detectChanges();

      component.setXpPoints('150');
      expect(component.errorFor('xp')).not.toBe('');

      fixture.componentRef.setInput('challengeKey', 'challenge-2');
      fixture.componentRef.setInput('settings', settings({ xp: 150 }));
      fixture.detectChanges();

      expect(component.errorFor('xp')).toBe('');
    });

    it('refuses points outside the range of the difficulty', () => {
      withBase(500, { min: 500, max: 50000 });

      component.setXpPoints('499');
      expect(component.errorFor('xp')).toBe('Ingresá un número entero entre 500 y 50000.');

      component.setXpPoints('50001');
      expect(component.errorFor('xp')).toBe('Ingresá un número entero entre 500 y 50000.');

      component.setXpPoints('50000');
      expect(component.errorFor('xp')).toBe('');
    });

    it('keeps the product ceiling when the difficulty range is unknown', () => {
      withBase(202);
      component.setXpPoints('50001');

      expect(component.errorFor('xp')).toContain('50000');
      expect(component.hasErrors()).toBe(true);
    });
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

  it('rejects values outside the ranges the engine validates', () => {
    component.setInteger('timeLimitMinutes', '0');
    component.setInteger('coins', '200000');

    expect(component.errorFor('timeLimitMinutes')).not.toBe('');
    expect(component.errorFor('coins')).not.toBe('');
    expect(component.hasErrors()).toBe(true);
  });

  it('offers only the settings the professor can still choose', async () => {
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Quién corrige');
    expect(text).toContain('Redondeo del puntaje');
    expect(text).not.toContain('Escudo');
    for (const removed of [
      'Espera entre intentos',
      'Entregas tardías',
      'Penalización por entrega tardía',
      'Escala de puntaje',
      'Intento que cuenta',
      'Penalización por reintento',
      'El umbral aprueba con igualdad',
      'PAR-04',
      'PAR-05',
      'items por intento',
      'Uso de IA',
      'Restablecer valores estándar',
    ]) {
      expect(text).not.toContain(removed);
    }
    expect((fixture.nativeElement as HTMLElement).querySelector('details')).toBeNull();
  });

  it('shows the items switch without the list of effects', async () => {
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('Permitir uso de items');
    expect(root.textContent).not.toContain('Permitir items del inventario');
    expect(root.querySelector('fieldset')).toBeNull();
    expect(root.textContent).not.toContain('Efectos permitidos');
  });

  it('toggles the items switch only from its box, not from its text', async () => {
    fixture.componentRef.setInput(
      'settings',
      settings({ itemsAllowed: true, allowedItemEffects: ['SHIELD'] }),
    );
    await fixture.whenStable();
    const field = (fixture.nativeElement as HTMLElement).querySelector('.settings-checkbox')!;
    const box = field.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect(box.checked).toBe(true);

    field.querySelector<HTMLElement>('.tpi-check-text span')!.click();
    await fixture.whenStable();
    expect(box.checked).toBe(true);
    expect(component.settings().itemsAllowed).toBe(true);

    box.click();
    await fixture.whenStable();
    expect(component.settings().itemsAllowed).toBe(false);
  });

  it('splits the settings into two cards, the scoring one taking the projected lead field', async () => {
    await fixture.whenStable();
    const cards = (fixture.nativeElement as HTMLElement).querySelectorAll('generic-card');

    expect(cards.length).toBe(2);
    expect(cards[0].textContent).toContain('Quién corrige');
    expect(cards[1].textContent).toContain('Redondeo del puntaje');
    expect(cards[1].textContent).toContain('XP a otorgar');
  });

  describe('standard values and optional fields', () => {
    it('says which value the engine applies when a control is left alone', () => {
      const standards = component.standards();

      expect(standards.gradingMode).toBe('Estándar: Automática');
    });

    it('renders placeholders that say what an empty field means', async () => {
      await fixture.whenStable();
      const placeholders = [
        ...(fixture.nativeElement as HTMLElement).querySelectorAll('input'),
      ].map(input => input.getAttribute('placeholder'));

      expect(placeholders).toContain('Sin límite');
      expect(placeholders).toContain('Estándar del motor');
      expect(placeholders).toContain('Elegí la dificultad');
    });
  });

  describe('dependencies on the basic fields', () => {
    const context = (overrides: Partial<SettingsContext> = {}): SettingsContext => ({
      ...EMPTY_SETTINGS_CONTEXT,
      ...overrides,
    });

    it('treats a missing context as "more than one attempt"', () => {
      expect(component.singleAttempt()).toBe(false);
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

    it('names the standard coins after the engine, since the catalog no longer decides it', () => {
      expect(component.coinsPlaceholder()).toBe('Estándar del motor');
    });
  });

  describe('field help', () => {
    it('gives every option its own help button, with a name that says which', async () => {
      await fixture.whenStable();
      const names = [
        ...(fixture.nativeElement as HTMLElement).querySelectorAll('app-field-help button'),
      ].map(button => button.getAttribute('aria-label'));

      expect(names.length).toBe(7);
      expect(new Set(names).size).toBe(7);
      expect(names).toContain('Ayuda sobre: Límite de tiempo (minutos)');
      expect(names).toContain('Ayuda sobre: Regla de recompensa de XP');
    });
  });
});
