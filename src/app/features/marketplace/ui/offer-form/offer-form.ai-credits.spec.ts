import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { BaseTemplate } from '../../data-access/catalog-manage.models';
import { OfferFormComponent } from './offer-form.component';

/** `tpl-ai-credits` as tpi-market lists it while `market.ai-credits.enabled` is on. */
const AI_CREDITS_TEMPLATE: BaseTemplate = {
  templateId: 'tpl-ai-credits',
  itemType: 'AI_CREDITS',
  name: 'Paquete de Créditos de IA',
  description: 'Otorga créditos de IA para realizar consultas a los tutores inteligentes.',
  icon: 'brain',
  defaultCoinPrice: 250,
  parameters: [],
  defaultConfiguration: {
    charges: null,
    applicableChallenges: null,
    multiplier: null,
    boostMode: null,
    durationMinutes: null,
    attempts: null,
    consumptionRule: null,
    livesGranted: null,
    creditsQuantity: 50,
    effectSummary: null,
  },
};

describe('OfferFormComponent with AI credits', () => {
  let fixture: ComponentFixture<OfferFormComponent>;
  let component: OfferFormComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OfferFormComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(OfferFormComponent);
    fixture.componentRef.setInput('cohortEndDate', '2099-11-30');
    fixture.componentRef.setInput('templates', [AI_CREDITS_TEMPLATE]);
    component = fixture.componentInstance;
    fixture.detectChanges();
    component.onTemplateChange('tpl-ai-credits');
    component.customName.set('Créditos x50');
    component.coinPrice.set('250');
  });

  it('starts from the package of the template', () => {
    expect(component.itemType()).toBe('AI_CREDITS');
    expect(component.creditsQuantity()).toBe('50');
    expect(component.isValid()).toBe(true);
  });

  it('accepts only whole multiples of 10', () => {
    for (const value of ['', '0', '15', '10001']) {
      component.creditsQuantity.set(value);
      expect(component.creditsQuantityRawError()).not.toBe('');
      expect(component.isValid()).toBe(false);
    }
    component.creditsQuantity.set('120');
    expect(component.creditsQuantityRawError()).toBe('');
  });

  it('sends the package as the configuration', () => {
    component.creditsQuantity.set('80');

    expect(component.buildConfiguration()).toEqual({ itemType: 'AI_CREDITS', creditsQuantity: 80 });
  });

  it('previews what the package delivers', () => {
    expect(component.previewEffectSummary()).toBe(
      'Cada compra da 50 créditos para consultar a los tutores de IA',
    );
  });

  it('tells in the hint what one purchase gives, with the typed amount once it is valid', () => {
    expect(component.aiCreditsHint()).toBe(
      'Cada compra le da al alumno 50 créditos para consultar a los tutores de IA. Múltiplo de 10, hasta 10000.',
    );

    component.creditsQuantity.set('15');

    expect(component.aiCreditsHint()).toBe(
      'Es lo que recibe el alumno en cada compra, para consultar a los tutores de IA. Múltiplo de 10, hasta 10000.',
    );
  });
});
