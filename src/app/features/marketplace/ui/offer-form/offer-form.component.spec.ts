import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OfferFormComponent } from './offer-form.component';
import { BaseTemplate, CourseCatalogManageOffer } from '../../data-access/catalog-manage.models';

/**
 * Templates as `GET /api/market/templates` actually returns them: the default
 * configuration carries no `itemType` discriminator and every field that does
 * not apply to the item type comes back as `null`.
 */
const SHIELD_TEMPLATE: BaseTemplate = {
  templateId: 'tpl-shield-base',
  itemType: 'SHIELD',
  name: 'Escudo Base',
  description: 'Protege al alumno cuando falla un desafío.',
  icon: 'shield-rune',
  defaultCoinPrice: 350,
  parameters: [],
  defaultConfiguration: {
    charges: 2,
    applicableChallenges: 'PRACTICAL_ONLY',
    multiplier: null,
    boostMode: null,
    durationMinutes: null,
    attempts: null,
    consumptionRule: null,
    livesGranted: null,
    effectSummary: null,
  },
};

const LIFE_TEMPLATE: BaseTemplate = {
  templateId: 'tpl-life-potion',
  itemType: 'LIFE',
  name: 'Poción de Vida Base',
  defaultCoinPrice: 500,
  parameters: [],
  defaultConfiguration: {
    charges: null,
    applicableChallenges: null,
    multiplier: null,
    boostMode: null,
    durationMinutes: null,
    attempts: null,
    consumptionRule: null,
    livesGranted: 1,
    effectSummary: null,
  },
};

const BOOST_XP_TEMPLATE: BaseTemplate = {
  templateId: 'tpl-boost-xp',
  itemType: 'BOOST_XP',
  name: 'Elixir de Sabiduría (XP)',
  defaultCoinPrice: 400,
  parameters: [],
  defaultConfiguration: {
    charges: null,
    applicableChallenges: null,
    multiplier: 1.5,
    boostMode: 'TTL',
    durationMinutes: 120,
    attempts: null,
    consumptionRule: null,
    livesGranted: null,
    effectSummary: null,
  },
};

const BOOST_COINS_TEMPLATE: BaseTemplate = {
  templateId: 'tpl-boost-coins',
  itemType: 'BOOST_COINS',
  name: 'Imán de Monedas',
  defaultCoinPrice: 300,
  parameters: [],
  defaultConfiguration: {
    charges: null,
    applicableChallenges: null,
    multiplier: 2,
    boostMode: 'PER_EXAM',
    durationMinutes: null,
    attempts: 3,
    consumptionRule: 'CONSUME_ON_PASS_ONLY',
    livesGranted: null,
  },
};

const ALL_TEMPLATES = [SHIELD_TEMPLATE, LIFE_TEMPLATE, BOOST_XP_TEMPLATE, BOOST_COINS_TEMPLATE];

describe('OfferFormComponent', () => {
  let fixture: ComponentFixture<OfferFormComponent>;
  let component: OfferFormComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [OfferFormComponent] }).compileComponents();
    fixture = TestBed.createComponent(OfferFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function fillCommonFields(): void {
    component.templateId.set('tpl-shield-base');
    component.customName.set('Escudo Rúnico');
    component.coinPrice.set('350');
  }

  describe('onTemplateChange: seeding the form from the picked template', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('templates', ALL_TEMPLATES);
      fixture.detectChanges();
    });

    /** Every mechanics field, so a test can assert none of them holds "null". */
    function mechanicsFields(): string[] {
      return [
        component.charges(),
        component.applicableChallenges(),
        component.multiplier(),
        component.boostMode(),
        component.durationMinutes(),
        component.attempts(),
        component.consumptionRule(),
        component.livesGranted(),
      ];
    }

    it('seeds a SHIELD template from its own fields, not from the boost ones', () => {
      component.onTemplateChange('tpl-shield-base');

      expect(component.itemType()).toBe('SHIELD');
      expect(component.coinPrice()).toBe('350');
      expect(component.charges()).toBe('2');
      expect(component.applicableChallenges()).toBe('PRACTICAL_ONLY');
      expect(component.multiplier()).toBe('');
      expect(component.boostMode()).toBe('');
    });

    it('seeds a LIFE template with its granted lives', () => {
      component.onTemplateChange('tpl-life-potion');

      expect(component.itemType()).toBe('LIFE');
      expect(component.livesGranted()).toBe('1');
      expect(component.charges()).toBe('');
    });

    it('seeds a TTL boost with its duration and leaves the per-exam fields empty', () => {
      component.onTemplateChange('tpl-boost-xp');

      expect(component.itemType()).toBe('BOOST_XP');
      expect(component.multiplier()).toBe('1.5');
      expect(component.boostMode()).toBe('TTL');
      expect(component.durationMinutes()).toBe('120');
      expect(component.attempts()).toBe('');
      expect(component.consumptionRule()).toBe('');
    });

    it('seeds a per-exam boost with its attempts and consumption rule', () => {
      component.onTemplateChange('tpl-boost-coins');

      expect(component.itemType()).toBe('BOOST_COINS');
      // The template sends 2; it is shown with one decimal.
      expect(component.multiplier()).toBe('2.0');
      expect(component.attempts()).toBe('3');
      expect(component.consumptionRule()).toBe('CONSUME_ON_PASS_ONLY');
      expect(component.durationMinutes()).toBe('');
    });

    it('never leaves the literal "null" in a field, whichever template is picked', () => {
      for (const template of ALL_TEMPLATES) {
        component.onTemplateChange(template.templateId);

        expect(mechanicsFields()).not.toContain('null');
      }
    });

    it('builds a publish payload with the real template id after seeding', () => {
      component.onTemplateChange('tpl-shield-base');
      component.customName.set('Escudo Rúnico de Laboratorio');

      expect(component.isValid()).toBe(true);
    });
  });

  describe('per-type validation (create mode)', () => {
    it('requires charges and applicableChallenges for SHIELD', () => {
      fillCommonFields();
      component.itemType.set('SHIELD');

      expect(component.isValid()).toBe(false);

      component.charges.set('2');
      component.applicableChallenges.set('ALL');

      expect(component.isValid()).toBe(true);
    });

    it('requires livesGranted for LIFE', () => {
      fillCommonFields();
      component.itemType.set('LIFE');

      expect(component.isValid()).toBe(false);

      component.livesGranted.set('1');

      expect(component.isValid()).toBe(true);
    });

    it('requires multiplier, boostMode, and mode-specific fields for BOOST_XP', () => {
      fillCommonFields();
      component.itemType.set('BOOST_XP');
      component.multiplier.set('1.5');
      component.boostMode.set('TTL');

      expect(component.isValid()).toBe(false);

      component.durationMinutes.set('120');

      expect(component.isValid()).toBe(true);
    });

    it('requires attempts and consumptionRule for a PER_EXAM boost', () => {
      fillCommonFields();
      component.itemType.set('BOOST_COINS');
      component.multiplier.set('2');
      component.boostMode.set('PER_EXAM');

      expect(component.isValid()).toBe(false);

      component.attempts.set('3');
      component.consumptionRule.set('CONSUME_ON_PASS_ONLY');

      expect(component.isValid()).toBe(true);
    });

    it('requires a template to be picked', () => {
      component.customName.set('Escudo Rúnico');
      component.coinPrice.set('350');
      component.itemType.set('SHIELD');
      component.charges.set('2');
      component.applicableChallenges.set('ALL');

      expect(component.isValid()).toBe(false);
      expect(component.templateIdError()).toContain('plantilla');
    });

    it('flags a decimal typed into an integer field instead of silently rounding it', () => {
      fillCommonFields();
      component.itemType.set('LIFE');
      component.onIntFieldChange('livesGranted', component.livesGranted, '2.5');

      expect(component.livesGranted()).toBe('2.5');
      expect(component.livesGrantedRawError()).toContain('entero positivo');
    });
  });

  describe('multiplier minimum from the template (US-3684 T03)', () => {
    /** BOOST_XP template declaring tpi-market's inclusive minimum multiplier. */
    const MIN_BOOST_TEMPLATE: BaseTemplate = {
      ...BOOST_XP_TEMPLATE,
      templateId: 'tpl-boost-xp-min',
      parameters: [
        {
          name: 'multiplier',
          label: 'Multiplicador',
          type: 'DECIMAL',
          required: true,
          minValue: 1.1,
        },
      ],
    };

    beforeEach(() => {
      fixture.componentRef.setInput('templates', [MIN_BOOST_TEMPLATE]);
      fixture.detectChanges();
      component.onTemplateChange('tpl-boost-xp-min');
    });

    it('accepts the minimum itself, since it is inclusive', () => {
      component.onDecimalFieldChange('multiplier', component.multiplier, '1.10');

      expect(component.multiplierRawError()).toBe('');
    });

    it('rejects a value below the minimum and says "al menos"', () => {
      component.onDecimalFieldChange('multiplier', component.multiplier, '1.09');

      expect(component.multiplierRawError()).toBe(
        'El multiplicador tiene que ser de al menos 1.1.',
      );
    });

    it('still rejects 0 when the template declares no minimum', () => {
      fixture.componentRef.setInput('templates', [BOOST_XP_TEMPLATE]);
      component.onTemplateChange('tpl-boost-xp');
      component.multiplier.set('0');

      expect(component.multiplierRawError()).toContain('mayor que 0');
    });
  });

  describe('item validity for LIFE offers (US-3684 T03)', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('templates', ALL_TEMPLATES);
      fixture.detectChanges();
    });

    it('does not send the validity typed under another template once LIFE is picked', () => {
      component.onTemplateChange('tpl-shield-base');
      component.itemValidityDays.set('30');
      component.onTemplateChange('tpl-life-potion');

      expect(component.buildPublishRequest().itemValidityDays).toBeUndefined();
    });

    it('still sends the validity for other item types', () => {
      component.onTemplateChange('tpl-shield-base');
      component.itemValidityDays.set('30');

      expect(component.buildPublishRequest().itemValidityDays).toBe(30);
    });
  });

  describe('multiplier shown with at least one decimal (US-3684 T03)', () => {
    it('adds ".0" to a whole number when leaving the field, not while typing', () => {
      component.onDecimalFieldChange('multiplier', component.multiplier, '2');
      expect(component.multiplier()).toBe('2');

      component.onDecimalFieldBlur(component.multiplier);

      expect(component.multiplier()).toBe('2.0');
    });

    it('leaves values that already have decimals, or no value, unchanged', () => {
      component.multiplier.set('1.25');
      component.onDecimalFieldBlur(component.multiplier);
      expect(component.multiplier()).toBe('1.25');

      component.multiplier.set('');
      component.onDecimalFieldBlur(component.multiplier);
      expect(component.multiplier()).toBe('');
    });

    it('completes a trailing dot', () => {
      component.multiplier.set('3.');
      component.onDecimalFieldBlur(component.multiplier);

      expect(component.multiplier()).toBe('3.0');
    });

    it('formats the leaving of the real input field', () => {
      fixture.componentRef.setInput('templates', ALL_TEMPLATES);
      component.onTemplateChange('tpl-boost-xp');
      component.activeStepId.set('mechanics');
      component.multiplier.set('4');
      fixture.detectChanges();

      const multiplierInput = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('generic-input'),
      ).find(el => el.textContent?.includes('Multiplicador'));
      multiplierInput
        ?.querySelector('input')
        ?.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));

      expect(component.multiplier()).toBe('4.0');
    });

    it('shows the preview with one decimal and still sends a plain number', () => {
      fillCommonFields();
      component.itemType.set('BOOST_COINS');
      component.multiplier.set('2');
      component.boostMode.set('PER_EXAM');

      expect(component.previewEffectSummary()).toContain('x2.0');

      component.onDecimalFieldBlur(component.multiplier);

      const configuration = component.buildConfiguration() as { multiplier?: number };
      expect(configuration.multiplier).toBe(2);
    });
  });

  describe('buildConfiguration', () => {
    it('builds a SHIELD configuration without inventing a consumptionRule fallback', () => {
      component.itemType.set('SHIELD');
      component.charges.set('2');
      component.applicableChallenges.set('ALL');

      expect(component.buildConfiguration()).toEqual({
        itemType: 'SHIELD',
        charges: 2,
        applicableChallenges: 'ALL',
      });
    });

    it('builds a PER_EXAM boost configuration using the real consumptionRule, never FIRST_ATTEMPT', () => {
      component.itemType.set('BOOST_XP');
      component.multiplier.set('1.5');
      component.boostMode.set('PER_EXAM');
      component.attempts.set('3');
      component.consumptionRule.set('CONSUME_ON_PASS_ONLY');

      const config = component.buildConfiguration();

      expect(config).toEqual({
        itemType: 'BOOST_XP',
        multiplier: 1.5,
        boostMode: 'PER_EXAM',
        durationMinutes: undefined,
        attempts: 3,
        consumptionRule: 'CONSUME_ON_PASS_ONLY',
      });
    });

    it('builds a LIFE configuration', () => {
      component.itemType.set('LIFE');
      component.livesGranted.set('2');

      expect(component.buildConfiguration()).toEqual({ itemType: 'LIFE', livesGranted: 2 });
    });
  });

  describe('buildUpdateRequest', () => {
    it('sends "" to clear the description instead of omitting it', () => {
      component.customName.set('Escudo Rúnico');
      component.coinPrice.set('350');
      component.customDescription.set('');

      expect(component.buildUpdateRequest().customDescription).toBe('');
    });

    it('sends unlimitedStock: true when totalStock is left empty', () => {
      component.customName.set('Escudo Rúnico');
      component.coinPrice.set('350');
      component.totalStock.set('');

      expect(component.buildUpdateRequest().unlimitedStock).toBe(true);
    });

    it('sends a finite totalStock with unlimitedStock: false', () => {
      component.customName.set('Escudo Rúnico');
      component.coinPrice.set('350');
      component.totalStock.set('10');

      const request = component.buildUpdateRequest();
      expect(request.totalStock).toBe(10);
      expect(request.unlimitedStock).toBe(false);
    });
  });

  describe('edit mode: total stock floor', () => {
    const offer: CourseCatalogManageOffer = {
      id: 1,
      courseId: 'COURSE_PROG4_2026',
      templateId: 'tpl-shield-base',
      itemType: 'SHIELD',
      customName: 'Escudo Rúnico',
      coinPrice: 350,
      totalStock: 10,
      unitsSold: 4,
      availableStock: 6,
      active: true,
      configuration: { itemType: 'SHIELD', charges: 2, applicableChallenges: 'ALL' },
    };

    it('rejects a totalStock below the units already sold', () => {
      fixture.componentRef.setInput('mode', 'edit');
      fixture.componentRef.setInput('initialValue', offer);
      fixture.detectChanges();

      component.totalStock.set('3');

      expect(component.totalStockRawError()).toContain('4 unidades ya vendidas');
    });
  });

  describe('edit mode: multiplier shown with one decimal (US-3684 T03)', () => {
    it('shows a whole multiplier of the offer being edited as "2.0"', () => {
      const boostOffer: CourseCatalogManageOffer = {
        id: 2,
        courseId: 'COURSE_PROG4_2026',
        templateId: 'tpl-boost-coins',
        itemType: 'BOOST_COINS',
        customName: 'Imán de Monedas',
        coinPrice: 300,
        unitsSold: 0,
        active: true,
        configuration: {
          itemType: 'BOOST_COINS',
          multiplier: 2,
          boostMode: 'PER_EXAM',
          attempts: 3,
          consumptionRule: 'CONSUME_ON_PASS_ONLY',
        },
      };

      fixture.componentRef.setInput('mode', 'edit');
      fixture.componentRef.setInput('initialValue', boostOffer);
      fixture.detectChanges();

      expect(component.multiplier()).toBe('2.0');
    });
  });

  describe('preview and display computeds (US-MARKET-01-T02)', () => {
    it('builds the preview offer for the storefront card from the form state', () => {
      component.itemType.set('LIFE');
      component.customName.set('  Poción  ');
      component.customDescription.set('Recupera una vida.');
      component.coinPrice.set('120');
      component.livesGranted.set('2');
      component.totalStock.set('');

      const offer = component.previewOffer();
      expect(offer.name).toBe('Poción');
      expect(offer.description).toBe('Recupera una vida.');
      expect(offer.coinPrice).toBe(120);
      expect(offer.limitedStock).toBe(false);
      expect(offer.configuration?.effectSummary).toBe('Restaura +2 vida(s) del curso');
    });

    it('discounts units already sold from the preview stock', () => {
      const offerWithSales: CourseCatalogManageOffer = {
        id: 99,
        courseId: 'COURSE_PROG4_2026',
        templateId: 'tpl-shield-base',
        itemType: 'SHIELD',
        customName: 'Escudo',
        coinPrice: 100,
        totalStock: 5,
        unitsSold: 5,
        availableStock: 0,
        active: true,
        configuration: { itemType: 'SHIELD', charges: 1, applicableChallenges: 'ALL' },
      };
      fixture.componentRef.setInput('mode', 'edit');
      fixture.componentRef.setInput('initialValue', offerWithSales);
      fixture.detectChanges();

      const offer = component.previewOffer();
      expect(offer.id).toBe(99);
      expect(offer.limitedStock).toBe(true);
      expect(offer.totalStock).toBe(5);
      expect(offer.availableStock).toBe(0);
      expect(component.previewAdministration()).toEqual({ active: true, unitsSold: 5 });

      component.totalStock.set('8');
      expect(component.previewOffer().availableStock).toBe(3);
    });

    it('renders the real storefront card in the preview', () => {
      component.customName.set('Escudo de prueba');
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('app-offer-preview app-offer-card')?.textContent).toContain(
        'Escudo de prueba',
      );
    });

    it('formats applicableChallenges and boostMode descriptions', () => {
      component.applicableChallenges.set('THEORETICAL_ONLY');
      expect(component.applicableChallengesDisplay()).toBe('Solo teóricos');

      component.boostMode.set('TTL');
      component.durationMinutes.set('90');
      expect(component.boostModeDisplay()).toBe('Por tiempo (90 min)');

      component.boostMode.set('PER_EXAM');
      component.attempts.set('5');
      expect(component.boostModeDisplay()).toBe('Por examen (5 intentos)');

      component.consumptionRule.set('CONSUME_ON_PASS_ONLY');
      expect(component.boostModeDisplay()).toBe(
        'Por examen (5 intentos) · Solo se gasta si el alumno aprueba',
      );
    });

    it('never fills a stored boost mode with made-up defaults', () => {
      component.boostMode.set('TTL');
      component.durationMinutes.set('');
      expect(component.boostModeDisplay()).toBe('Por tiempo');

      component.boostMode.set('PER_EXAM');
      component.attempts.set('');
      component.consumptionRule.set('');
      expect(component.boostModeDisplay()).toBe('Por examen');
    });

    it('renders edit context banner and immutable mechanics panel in edit mode', () => {
      const editOffer: CourseCatalogManageOffer = {
        id: 42,
        courseId: 'COURSE_PROG4_2026',
        templateId: 'tpl-shield-base',
        itemType: 'SHIELD',
        customName: 'Escudo Legendario',
        coinPrice: 600,
        totalStock: 20,
        unitsSold: 8,
        availableStock: 12,
        active: true,
        configuration: { itemType: 'SHIELD', charges: 3, applicableChallenges: 'PRACTICAL_ONLY' },
      };

      fixture.componentRef.setInput('mode', 'edit');
      fixture.componentRef.setInput('initialValue', editOffer);
      component.activeStepId.set('mechanics');
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.edit-context-banner')).toBeTruthy();
      expect(el.querySelector('.context-title')?.textContent).toContain('Escudo Legendario');
      expect(el.querySelector('.immutable-mechanics-panel')).toBeTruthy();
      expect(el.querySelector('.immutable-params-grid')?.textContent).toContain('3 defensas');
    });
  });
});
