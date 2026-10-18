import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { textOf } from '../../../../testing/dom.testing';
import { BaseTemplate, CourseCatalogManageOffer } from '../../data-access/catalog-manage.models';
import { GoalProfessorView } from '../../data-access/course-goals-manage.models';
import { GoalFormComponent } from './goal-form.component';

describe('GoalFormComponent', () => {
  let component: GoalFormComponent;
  let fixture: ComponentFixture<GoalFormComponent>;

  const mockTemplates: BaseTemplate[] = [
    {
      templateId: 'tpl-shield',
      name: 'Escudo Base',
      itemType: 'SHIELD',
      defaultCoinPrice: 100,
      parameters: [],
      defaultConfiguration: {},
    },
    {
      templateId: 'tpl-boost-exam',
      name: 'Boost Examen',
      itemType: 'BOOST_XP',
      defaultCoinPrice: 200,
      parameters: [],
      defaultConfiguration: { boostMode: 'PER_EXAM' },
    },
    {
      templateId: 'tpl-boost-ttl',
      name: 'Boost Tiempo',
      itemType: 'BOOST_XP',
      defaultCoinPrice: 150,
      parameters: [],
      defaultConfiguration: { boostMode: 'TTL' },
    },
    {
      templateId: 'tpl-life',
      name: 'Poción de Vida',
      itemType: 'LIFE',
      defaultCoinPrice: 300,
      parameters: [],
      defaultConfiguration: {},
    },
  ];

  const mockOffers: CourseCatalogManageOffer[] = [
    {
      id: 1,
      courseId: 'C1',
      templateId: 'tpl-shield',
      itemType: 'SHIELD',
      customName: 'Escudo Oferta',
      coinPrice: 50,
      unitsSold: 0,
      active: true,
      configuration: { itemType: 'SHIELD', charges: 1, applicableChallenges: 'ALL' },
    },
    {
      id: 2,
      courseId: 'C1',
      templateId: 'tpl-boost-ttl',
      itemType: 'BOOST_XP',
      customName: 'Boost TTL Oferta',
      coinPrice: 80,
      unitsSold: 0,
      active: true,
      configuration: { itemType: 'BOOST_XP', multiplier: 2, boostMode: 'TTL' },
    },
    {
      id: 3,
      courseId: 'C1',
      templateId: 'tpl-life',
      itemType: 'LIFE',
      customName: 'Vida Oferta',
      coinPrice: 150,
      unitsSold: 0,
      active: true,
      configuration: { itemType: 'LIFE', livesGranted: 1 },
    },
  ];

  afterEach(() => vi.useRealTimers());

  beforeEach(async () => {
    // Deadlines in these specs are relative to this fixed "today" (max two months ahead).
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-18T12:00:00') });
    await TestBed.configureTestingModule({
      imports: [GoalFormComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(GoalFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('courseId', 'C1');
    fixture.componentRef.setInput('templates', mockTemplates);
    fixture.componentRef.setInput('courseOffers', mockOffers);
    fixture.detectChanges();
  });

  it('filters reward items to only SHIELD and PER_EXAM boosts (CA2, D28)', () => {
    expect(component.eligibleTemplates()).toHaveLength(2);
    expect(component.eligibleTemplates().map(t => t.templateId)).toEqual([
      'tpl-shield',
      'tpl-boost-exam',
    ]);

    expect(component.eligibleOffers()).toHaveLength(1);
    expect(component.eligibleOffers()[0].id).toBe(1);
  });

  it('recognizes create mode when initialGoal is null', () => {
    expect(component.isEdit()).toBe(false);
    expect(component.hasContributions()).toBe(false);
  });

  it('recognizes edit mode and populates values', () => {
    const goal: GoalProfessorView = {
      goalId: 10,
      title: 'Meta en edición',
      description: 'Descripción de prueba',
      status: 'OPEN',
      benefitType: 'EXTERNAL',
      externalBenefit: { title: 'Puntos extra' },
      contributionMode: 'FIXED',
      fixedAmount: 50,
      onFailure: 'REFUND',
      targetAmount: 500,
      confirmedAmount: 100,
      committedAmount: 150,
      progressPercent: 20,
      contributorsCount: 2,
      closesAt: '2026-12-01T23:59:59',
      remainingSeconds: 3600,
      hasContributions: true,
    };

    fixture.componentRef.setInput('initialGoal', goal);
    fixture.detectChanges();

    expect(component.isEdit()).toBe(true);
    expect(component.hasContributions()).toBe(true);
    expect(component.title()).toBe('Meta en edición');
    expect(component.targetAmountStr()).toBe('500');
    expect(component.fixedAmountStr()).toBe('50');
    expect(component.externalBenefitTitle()).toBe('Puntos extra');
  });

  it('emits saveDraft on submitCreate with publish=false', () => {
    let emitted: unknown = null;
    component.saveDraft.subscribe(val => (emitted = val));

    component.title.set('Meta borrador');
    component.targetAmountStr.set('1000');
    component.benefitType.set('EXTERNAL');
    component.externalBenefitTitle.set('Beneficio prueba');
    component.contributionMode.set('FREE');
    component.closesAt.set('2026-12-01T12:00:00');

    component.submitCreate(false);

    expect(emitted).not.toBeNull();
    const req = emitted as Record<string, unknown>;
    expect(req['title']).toBe('Meta borrador');
    expect(req['publish']).toBe(false);
  });

  it('emits publishGoal on submitCreate with publish=true', () => {
    let emitted: unknown = null;
    component.publishGoal.subscribe(val => (emitted = val));

    component.title.set('Meta para publicar');
    component.targetAmountStr.set('500');
    component.benefitType.set('EXTERNAL');
    component.externalBenefitTitle.set('Beneficio');
    component.contributionMode.set('FIXED');
    component.fixedAmountStr.set('100');
    component.closesAt.set('2026-12-01T12:00:00');

    component.submitCreate(true);

    expect(emitted).not.toBeNull();
    const req = emitted as Record<string, unknown>;
    expect(req['publish']).toBe(true);
  });

  it('emits saveChanges on submitUpdate', () => {
    const goal: GoalProfessorView = {
      goalId: 10,
      title: 'Meta en edición',
      status: 'OPEN',
      benefitType: 'EXTERNAL',
      externalBenefit: { title: 'Puntos extra' },
      contributionMode: 'FREE',
      onFailure: 'REFUND',
      targetAmount: 500,
      confirmedAmount: 0,
      committedAmount: 0,
      progressPercent: 0,
      contributorsCount: 0,
      closesAt: '2026-12-01T23:59:59',
      remainingSeconds: 3600,
      hasContributions: false,
    };

    fixture.componentRef.setInput('initialGoal', goal);
    fixture.detectChanges();

    let emitted: unknown = null;
    component.saveChanges.subscribe(val => (emitted = val));

    component.title.set('Meta con nuevo título');
    component.submitUpdate();

    expect(emitted).not.toBeNull();
    const req = emitted as Record<string, unknown>;
    expect(req['title']).toBe('Meta con nuevo título');
  });

  it('displays server-side field errors with priority', () => {
    fixture.componentRef.setInput('serverFieldErrors', {
      title: 'El título ya está en uso',
    });
    fixture.detectChanges();

    expect(component.fieldError('title')).toBe('El título ya está en uso');
  });

  it('emits cancelled when cancel action is triggered', () => {
    let cancelled = false;
    component.cancelled.subscribe(() => (cancelled = true));
    component.cancelled.emit();
    expect(cancelled).toBe(true);
  });

  it('displays FORFEIT warning callout when onFailure is FORFEIT', () => {
    component.onFailure.set('FORFEIT');
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Atención: política sin reembolso');
  });

  it('displays student favor help text under restricted fields when hasContributions is true', () => {
    const goal: GoalProfessorView = {
      goalId: 10,
      title: 'Meta en edición',
      status: 'OPEN',
      benefitType: 'EXTERNAL',
      contributionMode: 'FREE',
      minContribution: 10,
      maxPerStudent: 100,
      onFailure: 'FORFEIT',
      targetAmount: 500,
      confirmedAmount: 50,
      committedAmount: 50,
      progressPercent: 10,
      contributorsCount: 1,
      closesAt: '2026-12-01T23:59:59',
      remainingSeconds: 3600,
      hasContributions: true,
    };

    fixture.componentRef.setInput('initialGoal', goal);
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Solo podés cambiarlo a favor de los alumnos');
  });

  describe('reward policy round trip (R1-6)', () => {
    const templateGoal: GoalProfessorView = {
      goalId: 50,
      title: 'Meta con escudo',
      status: 'DRAFT',
      benefitType: 'ITEM',
      rewardItem: {
        templateId: 'tpl-shield',
        itemType: 'SHIELD',
        customName: 'Escudo Pro',
        customDescription: 'Protege en teóricos',
        configuration: {
          charges: 3,
          applicableChallenges: 'THEORETICAL_ONLY',
          consumptionRule: 'CONSUME_ON_PASS_ONLY',
        },
      },
      contributionMode: 'FREE',
      onFailure: 'REFUND',
      targetAmount: 300,
      confirmedAmount: 0,
      committedAmount: 0,
      progressPercent: 0,
      contributorsCount: 0,
      closesAt: '2026-12-01T23:59:00',
      remainingSeconds: 3600,
      hasContributions: false,
    };

    function emittedPatch(): Record<string, unknown> | null {
      let emitted: Record<string, unknown> | null = null;
      component.saveChanges.subscribe(patch => (emitted = patch as Record<string, unknown>));
      component.submitUpdate();
      return emitted;
    }

    it('omits an unchanged reward from a title-only PATCH', () => {
      fixture.componentRef.setInput('initialGoal', templateGoal);
      fixture.detectChanges();

      component.title.set('Meta con escudo renombrada');
      const patch = emittedPatch();

      expect(patch?.['title']).toBe('Meta con escudo renombrada');
      expect(patch?.['rewardItem']).toBeUndefined();
    });

    it('keeps the non-default applicability and consumption when the mechanics change', () => {
      fixture.componentRef.setInput('initialGoal', templateGoal);
      fixture.detectChanges();

      component.rewardChargesStr.set('4');
      const reward = emittedPatch()?.['rewardItem'] as { configuration: Record<string, unknown> };

      expect(reward.configuration['charges']).toBe(4);
      expect(reward.configuration['applicableChallenges']).toBe('THEORETICAL_ONLY');
      expect(reward.configuration['consumptionRule']).toBe('CONSUME_ON_PASS_ONLY');
    });
  });

  it('serializes offer-based reward item as sourceOfferId alone (Finding 2)', () => {
    component.benefitType.set('ITEM');
    component.rewardItemSource.set('offer');
    component.selectedOfferIdStr.set('1');

    const payload = component.currentCreatePayload();
    expect(payload.rewardItem).toEqual({
      sourceOfferId: 1,
    });
  });

  it('resets and omits mutually exclusive fields when toggling contribution modes (Finding 4)', () => {
    component.contributionMode.set('FREE');
    component.minContributionStr.set('25');
    component.maxPerStudentStr.set('100');

    let payload = component.currentCreatePayload();
    expect(payload.contributionMode).toBe('FREE');
    expect(payload.minContribution).toBe(25);
    expect(payload.maxPerStudent).toBe(100);
    expect(payload.fixedAmount).toBeUndefined();

    // Switch to FIXED
    component.onContributionModeChange('FIXED');
    component.fixedAmountStr.set('50');

    payload = component.currentCreatePayload();
    expect(payload.contributionMode).toBe('FIXED');
    expect(payload.fixedAmount).toBe(50);
    expect(payload.minContribution).toBeUndefined();
    expect(payload.maxPerStudent).toBeUndefined();
  });

  it('populates reward template configuration on edit initialization (Finding 6)', () => {
    const goal: GoalProfessorView = {
      goalId: 20,
      title: 'Meta con plantilla',
      status: 'DRAFT',
      benefitType: 'ITEM',
      rewardItem: {
        templateId: 'tpl-shield',
        itemType: 'SHIELD',
        customName: 'Escudo Pro',
        configuration: {
          charges: 3,
        },
      },
      contributionMode: 'FREE',
      targetAmount: 300,
      confirmedAmount: 0,
      committedAmount: 0,
      progressPercent: 0,
      contributorsCount: 0,
      closesAt: '2026-12-01T23:59:59',
      remainingSeconds: 3600,
      onFailure: 'REFUND',
      hasContributions: false,
    };

    fixture.componentRef.setInput('initialGoal', goal);
    fixture.detectChanges();

    expect(component.rewardItemSource()).toBe('template');
    expect(component.selectedTemplateId()).toBe('tpl-shield');
    expect(component.rewardCustomName()).toBe('Escudo Pro');
    expect(component.rewardChargesStr()).toBe('3');
  });

  it('builds effective patch and prevents invalid restricted updates (Finding 1 & 3)', () => {
    const goal: GoalProfessorView = {
      goalId: 30,
      title: 'Meta con contribuciones',
      status: 'OPEN',
      benefitType: 'ITEM',
      rewardItem: { sourceOfferId: 1 },
      contributionMode: 'FREE',
      targetAmount: 500,
      confirmedAmount: 200,
      committedAmount: 200,
      progressPercent: 40,
      contributorsCount: 2,
      closesAt: '2026-12-01T23:59:59',
      remainingSeconds: 3600,
      onFailure: 'REFUND',
      hasContributions: true,
    };

    fixture.componentRef.setInput('initialGoal', goal);
    fixture.detectChanges();

    let emittedPatch: unknown = null;
    component.saveChanges.subscribe(val => (emittedPatch = val));

    // Attempting to increase targetAmount with contributions
    component.targetAmountStr.set('800');
    component.submitUpdate();
    expect(emittedPatch).toBeNull(); // Should fail validation

    // Valid downward reduction
    component.targetAmountStr.set('400');
    component.submitUpdate();
    expect(emittedPatch).not.toBeNull();
    const patch = emittedPatch as Record<string, unknown>;
    expect(patch['targetAmount']).toBe(400);
    expect(patch['benefitType']).toBeUndefined(); // Immutable field omitted
    expect(patch['rewardItem']).toBeUndefined(); // Immutable field omitted
  });
});
