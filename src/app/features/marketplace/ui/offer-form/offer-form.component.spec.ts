import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OfferFormComponent } from './offer-form.component';
import { CourseCatalogManageOffer } from '../../data-access/catalog-manage.models';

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
      expect(component.templateIdError()).toContain('template');
    });

    it('flags a decimal typed into an integer field instead of silently rounding it', () => {
      fillCommonFields();
      component.itemType.set('LIFE');
      component.onIntFieldChange('livesGranted', component.livesGranted, '2.5');

      expect(component.livesGranted()).toBe('2.5');
      expect(component.livesGrantedRawError()).toContain('positive integer');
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

      expect(component.totalStockRawError()).toContain('4 units already sold');
    });
  });
});
