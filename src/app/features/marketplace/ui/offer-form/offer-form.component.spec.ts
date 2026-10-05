import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OfferFormComponent } from './offer-form.component';
import { TemplatePickerComponent } from '../template-picker/template-picker.component';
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
    component.customDescription.set('Protege contra un fallo en exámenes prácticos.');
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
      component.customDescription.set('Protege contra un fallo en exámenes prácticos.');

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
      component.customDescription.set('Protege contra un fallo en exámenes prácticos.');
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

  describe('publication duration (US-6518 T01)', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('templates', ALL_TEMPLATES);
      fixture.detectChanges();
      component.onTemplateChange('tpl-shield-base');
    });

    it('sends the duration in minutes', () => {
      component.publicationDays.set('7');

      expect(component.buildPublishRequest().publicationTtlMinutes).toBe(10080);
    });

    it('omits the duration when left empty, so the publication never expires', () => {
      expect(component.buildPublishRequest().publicationTtlMinutes).toBeUndefined();
    });

    it('rejects a non-positive or fractional number of days', () => {
      component.publicationDays.set('0');
      expect(component.publicationDaysRawError()).toContain('entera y positiva');
      component.publicationDays.set('1.5');
      expect(component.publicationDaysRawError()).toContain('entera y positiva');
      expect(component.isValid()).toBe(false);
      component.publicationDays.set('3');
      expect(component.publicationDaysRawError()).toBe('');
    });

    it('caps the duration so the minutes fit the backend Integer', () => {
      component.publicationDays.set('3651');
      expect(component.publicationDaysRawError()).toContain('hasta 3650 días');
      component.publicationDays.set('3650');
      expect(component.publicationDaysRawError()).toBe('');
    });

    it('shows the backend error for publicationTtlMinutes on the field', () => {
      fixture.componentRef.setInput('serverErrors', {
        publicationTtlMinutes: 'debe ser mayor que 0',
      });

      expect(component.visibleError('publicationTtlMinutes', '')).toBe('debe ser mayor que 0');
    });

    it('is not offered when editing: the deadline is set only at publication', () => {
      fixture.componentRef.setInput('mode', 'edit');
      component.publicationDays.set('0');

      expect(component.publicationDaysRawError()).toBe('');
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

  describe('edit mode: expired publication (US-6518 T03)', () => {
    const expiredOffer: CourseCatalogManageOffer = {
      id: 7,
      courseId: 'COURSE_PROG4_2026',
      templateId: 'tpl-shield-base',
      itemType: 'SHIELD',
      customName: 'Escudo de temporada',
      coinPrice: 200,
      unitsSold: 0,
      // tpi-market keeps the stored flag on after the deadline.
      active: true,
      publicationExpiresAt: '2020-01-01T00:00:00',
      configuration: { itemType: 'SHIELD', charges: 1, applicableChallenges: 'ALL' },
    };

    function editExpired(offer: CourseCatalogManageOffer = expiredOffer): void {
      fixture.componentRef.setInput('mode', 'edit');
      fixture.componentRef.setInput('initialValue', offer);
      fixture.detectChanges();
      component.goToStep('pricing');
      fixture.detectChanges();
    }

    it('hides the active switch and explains that the offer cannot be reactivated', () => {
      editExpired();
      const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

      expect(component.isExpired()).toBe(true);
      expect(text).toContain('Publicación vencida');
      expect(text).toContain('no puede reactivarse');
      expect((fixture.nativeElement as HTMLElement).querySelector('generic-switch')).toBeNull();
    });

    it('leaves active out of the update so other edits are not rejected', () => {
      editExpired();
      component.customDescription.set('Nueva descripción');

      const request = component.buildUpdateRequest();
      expect('active' in request).toBe(false);
      expect(request.customDescription).toBe('Nueva descripción');
    });

    it('still sends active and shows the deadline for a publication that has not ended', () => {
      editExpired({ ...expiredOffer, publicationExpiresAt: '2999-12-31T12:00:00' });

      expect(component.isExpired()).toBe(false);
      expect(component.buildUpdateRequest().active).toBe(true);
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Publicada hasta el');
    });

    it('shows the backend error for the active field under the switch', () => {
      fixture.componentRef.setInput('serverErrors', {
        active: 'Una oferta vencida no puede reactivarse; publique una nueva oferta',
      });
      editExpired({ ...expiredOffer, publicationExpiresAt: undefined });

      expect(
        (fixture.nativeElement as HTMLElement).querySelector('.toggle-error')?.textContent,
      ).toContain('no puede reactivarse');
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

  describe('template grid cards selector (US-MARKET-01-T03)', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('mode', 'create');
      fixture.componentRef.setInput('templates', ALL_TEMPLATES);
      component.activeStepId.set('template');
      fixture.detectChanges();
    });

    it('renders a square template card for each available template', () => {
      const el = fixture.nativeElement as HTMLElement;
      const titles = Array.from(el.querySelectorAll('.template-card-title')).map(title =>
        title.textContent?.trim(),
      );
      expect(titles.sort()).toEqual(ALL_TEMPLATES.map(template => template.name).sort());
    });

    it('selects a template when its card is clicked', () => {
      const el = fixture.nativeElement as HTMLElement;
      const card = Array.from(el.querySelectorAll<HTMLElement>('.template-card')).find(c =>
        c.textContent?.includes(LIFE_TEMPLATE.name),
      );

      card?.click();
      fixture.detectChanges();

      expect(component.templateId()).toBe(LIFE_TEMPLATE.templateId);
      expect(component.itemType()).toBe('LIFE');
      expect(el.querySelector('.template-card.selected')?.textContent).toContain(
        LIFE_TEMPLATE.name,
      );
    });

    it('uses one native radio group, so it is a single tab stop with arrow keys', () => {
      component.onTemplateChange(SHIELD_TEMPLATE.templateId);
      fixture.detectChanges();

      const radios = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>(
          '.template-card input[type="radio"]',
        ),
      );
      expect(radios.length).toBe(ALL_TEMPLATES.length);
      expect(new Set(radios.map(radio => radio.name)).size).toBe(1);
      expect(radios.filter(radio => radio.checked).map(radio => radio.value)).toEqual([
        SHIELD_TEMPLATE.templateId,
      ]);
    });

    it('does NOT render app-template-details or configuration suggested panels', () => {
      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('app-template-details')).toBeNull();
      expect(el.textContent).not.toContain('Qué podemos configurar');
      expect(el.textContent).not.toContain('Configuración sugerida');
    });

    it('marks the selected template card with selected class and check indicator', () => {
      component.onTemplateChange('tpl-shield-base');
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      const selectedCard = el.querySelector('.template-card.selected');
      expect(selectedCard).toBeTruthy();
      expect(selectedCard?.textContent).toContain('Escudo Base');
      expect(selectedCard?.querySelector('.template-check-pill')).toBeTruthy();
    });

    it('resolves correct templateIcon and templateTone helpers', () => {
      const picker = TestBed.createComponent(TemplatePickerComponent).componentInstance;
      expect(picker.templateIcon(SHIELD_TEMPLATE)).toBe('lock');
      expect(picker.templateTone(SHIELD_TEMPLATE)).toBe('cyan');
      expect(picker.templateIcon(LIFE_TEMPLATE)).toBe('heart');
      expect(picker.templateTone(LIFE_TEMPLATE)).toBe('green');
      expect(picker.templateIcon(BOOST_XP_TEMPLATE)).toBe('star');
      expect(picker.templateTone(BOOST_XP_TEMPLATE)).toBe('magenta');
      expect(picker.templateIcon(BOOST_COINS_TEMPLATE)).toBe('coin');
      expect(picker.templateTone(BOOST_COINS_TEMPLATE)).toBe('gold');
    });
  });

  describe('mandatory name and description step guards (US-MARKET-01-T04)', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('mode', 'create');
      fixture.componentRef.setInput('templates', ALL_TEMPLATES);
      component.templateId.set('tpl-shield-base');
      component.activeStepId.set('general');
      fixture.detectChanges();
    });

    it('requires customDescription to be non-empty', () => {
      component.customDescription.set('');
      expect(component.customDescriptionRawError()).toBe('La descripción es obligatoria.');

      component.customDescription.set('   ');
      expect(component.customDescriptionRawError()).toBe('La descripción es obligatoria.');

      component.customDescription.set('Descripción adecuada.');
      expect(component.customDescriptionRawError()).toBe('');
    });

    it('blocks advancing to pricing if customName is empty and marks it touched', () => {
      component.customName.set('');
      component.customDescription.set('Descripción completa');

      component.goToStep('pricing');

      expect(component.activeStepId()).toBe('general');
      expect(component.touchedFields().has('customName')).toBe(true);
      expect(component.visibleError('customName', component.customNameRawError())).toBe(
        'El nombre es obligatorio.',
      );
    });

    it('blocks advancing to pricing if customDescription is empty and marks it touched', () => {
      component.customName.set('Ítem Válido');
      component.customDescription.set('');

      component.goToStep('pricing');

      expect(component.activeStepId()).toBe('general');
      expect(component.touchedFields().has('customDescription')).toBe(true);
      expect(
        component.visibleError('customDescription', component.customDescriptionRawError()),
      ).toBe('La descripción es obligatoria.');
    });

    it('blocks jumping to mechanics via onStepClick if general info is invalid', () => {
      component.customName.set('');
      component.customDescription.set('');

      component.onStepClick({ step: { id: 'mechanics', label: 'Mecánica' }, index: 3 });

      expect(component.activeStepId()).toBe('general');
      expect(component.touchedFields().has('customName')).toBe(true);
      expect(component.touchedFields().has('customDescription')).toBe(true);
    });

    it('successfully advances to pricing when both name and description are filled', () => {
      component.customName.set('Escudo Legendario');
      component.customDescription.set('Protección mística en desafíos prácticos.');

      component.goToStep('pricing');

      expect(component.activeStepId()).toBe('pricing');
    });

    it('flags the missing template first when jumping ahead without one', () => {
      component.templateId.set('');
      component.activeStepId.set('template');

      component.goToStep('pricing');

      expect(component.activeStepId()).toBe('template');
      expect(component.touchedFields().has('templateId')).toBe(true);
      expect(component.touchedFields().has('customName')).toBe(false);
    });

    it('lands on the general step when jumping from the template step with empty info', () => {
      component.activeStepId.set('template');
      component.customName.set('');

      component.goToStep('mechanics');

      expect(component.activeStepId()).toBe('general');
      expect(component.touchedFields().has('customName')).toBe(true);
    });

    describe('in edit mode', () => {
      const offerWithoutDescription: CourseCatalogManageOffer = {
        id: 7,
        courseId: 'COURSE_PROG4_2026',
        templateId: 'tpl-shield-base',
        itemType: 'SHIELD',
        customName: 'Escudo Rúnico',
        coinPrice: 350,
        totalStock: 10,
        unitsSold: 0,
        availableStock: 10,
        active: true,
        configuration: { itemType: 'SHIELD', charges: 2, applicableChallenges: 'ALL' },
      };

      beforeEach(() => {
        fixture.componentRef.setInput('mode', 'edit');
        fixture.componentRef.setInput('initialValue', offerWithoutDescription);
        component.activeStepId.set('general');
        fixture.detectChanges();
      });

      it('does not require a description on an offer published without one', () => {
        expect(component.customDescription()).toBe('');
        expect(component.customDescriptionRawError()).toBe('');
        expect(component.isValid()).toBe(true);
      });

      it('lets that offer advance past the general step', () => {
        component.goToStep('pricing');

        expect(component.activeStepId()).toBe('pricing');
      });

      it('still caps the description length', () => {
        component.customDescription.set('x'.repeat(501));

        expect(component.customDescriptionRawError()).toBe(
          'La descripción puede tener hasta 500 caracteres.',
        );
      });
    });
  });

  describe('comboBox / select styling enhancements (US-MARKET-01-T05)', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('mode', 'create');
      fixture.componentRef.setInput('templates', ALL_TEMPLATES);
      component.templateId.set('tpl-shield-base');
      component.customName.set('Escudo Legendario');
      component.customDescription.set('Protección mística.');
      component.coinPrice.set('350');
      component.charges.set('2');
      component.activeStepId.set('mechanics');
      fixture.detectChanges();
    });

    it('renders generic-select for mechanics options with options and labels', () => {
      const el = fixture.nativeElement as HTMLElement;
      const selectComponent = el.querySelector('generic-select');
      expect(selectComponent).toBeTruthy();
      expect(selectComponent?.textContent).toContain('Desafíos donde aplica');

      const nativeSelect = selectComponent?.querySelector('select');
      expect(nativeSelect).toBeTruthy();
      expect(nativeSelect?.options.length).toBeGreaterThan(1);
    });

    it('updates applicableChallenges value and clears validation error on selection', () => {
      component.applicableChallenges.set('');
      expect(component.applicableChallengesRawError()).toBe('Elegí dónde aplica.');

      component.onFieldChange(
        'applicableChallenges',
        component.applicableChallenges,
        'PRACTICAL_ONLY',
      );
      expect(component.applicableChallenges()).toBe('PRACTICAL_ONLY');
      expect(component.applicableChallengesRawError()).toBe('');
    });
  });
});
