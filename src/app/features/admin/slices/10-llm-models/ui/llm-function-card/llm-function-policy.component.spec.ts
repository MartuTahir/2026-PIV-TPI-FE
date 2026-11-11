import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';
import { type Mock, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import {
  FunctionMode,
  FunctionPolicy,
  LlmFunction,
} from '../../data-access/function-models.models';
import { FunctionModelsService } from '../../data-access/function-models.service';
import { LlmFunctionPolicyComponent } from './llm-function-policy.component';

const policy = (overrides: Partial<FunctionPolicy> = {}): FunctionPolicy => ({
  function: 'TUTOR',
  mode: 'ORGANIZATION',
  fallbackToOrganization: true,
  fallbackCapUsd: null,
  fallbackCapPeriod: null,
  aiHoldHours: 72,
  pendingMode: null,
  pendingEffectiveAt: null,
  version: 3,
  updatedAt: '2026-11-01T12:00:00Z',
  isDefault: false,
  ...overrides,
});

describe('LlmFunctionPolicyComponent', () => {
  let fixture: ComponentFixture<LlmFunctionPolicyComponent>;
  let cmp: LlmFunctionPolicyComponent;
  let models: {
    savePolicy: Mock<FunctionModelsService['savePolicy']>;
    cancelPendingPolicy: Mock<FunctionModelsService['cancelPendingPolicy']>;
    policyHistoryResource: Mock<(fn: () => LlmFunction, when: () => boolean) => unknown>;
  };
  let allowed: boolean;

  function render(
    fn: LlmFunction,
    current: FunctionPolicy | null = policy({ function: fn }),
  ): HTMLElement {
    TestBed.configureTestingModule({
      imports: [LlmFunctionPolicyComponent],
      providers: [
        provideSpanishI18n(),
        { provide: FunctionModelsService, useValue: models },
        { provide: PermissionsService, useValue: { can: (): boolean => allowed } },
      ],
    });
    fixture = TestBed.createComponent(LlmFunctionPolicyComponent);
    cmp = fixture.componentInstance;
    fixture.componentRef.setInput('fn', fn);
    fixture.componentRef.setInput('policy', current);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (host: HTMLElement): string => host.textContent?.replace(/\s+/g, ' ') ?? '';

  beforeEach(() => {
    allowed = true;
    models = {
      savePolicy: vi.fn<FunctionModelsService['savePolicy']>(),
      cancelPendingPolicy: vi.fn<FunctionModelsService['cancelPendingPolicy']>(),
      policyHistoryResource: vi.fn((_fn: () => LlmFunction, _when: () => boolean): unknown => ({
        value: (): never[] => [],
        error: (): undefined => undefined,
        isLoading: (): boolean => false,
        reload: vi.fn(),
      })),
    };
  });

  it('offersTheThreeModesForAFunction', () => {
    const host = render('TUTOR');

    expect(host.querySelector('generic-segmented')).not.toBeNull();
    expect(text(host)).toContain('Paga la organización.');
    expect(text(host)).toContain('Organización');
    expect(text(host)).toContain('Docente');
    expect(text(host)).toContain('Apagada');
  });

  it('theSegmentedControlChangesTheModeAndExplainsIt', () => {
    const host = render('TUTOR');

    fixture.debugElement
      .query(By.css('generic-segmented'))
      .triggerEventHandler('valueChange', 'OFF');
    fixture.detectChanges();

    expect(cmp.mode()).toBe('OFF');
    expect(text(host)).toContain('Nadie puede usarla, ni con key propia.');
  });

  it('theFallbackSwitchShowsTheCapOnlyWhileItIsOn', () => {
    const host = render('TUTOR');
    expect(host.querySelector('.cap-row')).not.toBeNull();

    fixture.debugElement
      .query(By.css('generic-switch'))
      .triggerEventHandler('checkedChange', false);
    fixture.detectChanges();
    expect(cmp.fallbackYes()).toBe(false);
    expect(host.querySelector('.cap-row')).toBeNull();

    cmp.onMode('OFF');
    fixture.detectChanges();
    expect(host.querySelector('generic-switch')).toBeNull();
  });

  it('theReasonAppearsOnlyWithAChange', () => {
    const host = render('TUTOR');
    expect(host.querySelector('.reason-block')).toBeNull();

    cmp.onMode('TEACHER_KEY_ONLY');
    fixture.detectChanges();
    expect(host.querySelector('.reason-block')).not.toBeNull();

    cmp.onMode('ORGANIZATION');
    fixture.detectChanges();
    expect(host.querySelector('.reason-block')).toBeNull();
  });

  it('theCalibrationNoteOnlyAppearsForTheTeacherMode', () => {
    const host = render('EVALUATOR');
    expect(text(host)).not.toContain('la calibración del curso corre');

    cmp.onMode('TEACHER_KEY_ONLY');
    fixture.detectChanges();
    expect(text(host)).toContain('la calibración del curso corre');
  });

  it('resetFormPutsTheStoredValuesBack', () => {
    render('TUTOR');

    cmp.onMode('OFF');
    cmp.reason.set('Motivo');
    expect(cmp.dirty()).toBe(true);

    cmp.resetForm();

    expect(cmp.dirty()).toBe(false);
    expect(cmp.reason()).toBe('');
  });

  it('reportsTheOutcomeOfASaveSoTheDrawerCanSaveTheModelNext', () => {
    models.savePolicy.mockReturnValue(of(policy({ mode: 'OFF' })));
    render('TUTOR');
    const outcomes: boolean[] = [];
    cmp.saveDone.subscribe(value => outcomes.push(value));

    cmp.onMode('OFF');
    cmp.reason.set('Motivo');
    cmp.save();

    expect(outcomes).toEqual([true]);
  });

  it('reportsARefusedSaveAsNotSaved', () => {
    render('MODERATOR');
    fixture.componentRef.setInput('confirmChange', () =>
      of({ confirmed: false, acknowledgeDependents: false }),
    );
    const outcomes: boolean[] = [];
    cmp.saveDone.subscribe(value => outcomes.push(value));

    cmp.onMode('OFF');
    cmp.reason.set('Motivo');
    cmp.save();

    expect(outcomes).toEqual([false]);
  });

  it('agentInheritsFromTheTutorAndHasNoSelector', () => {
    const host = render('AGENT', policy({ function: 'AGENT', mode: null }));

    expect(text(host)).toContain('Hereda del tutor');
    expect(host.querySelector('input[type="radio"]')).toBeNull();
    expect(host.querySelector('button')).toBeNull();
  });

  it('rendersNothingWithoutManageAiModels', () => {
    allowed = false;
    const host = render('TUTOR');

    expect(host.querySelector('.policy')).toBeNull();
    expect(text(host)).not.toContain('Modo de la función');
  });

  it('showsThePendingChangeAndCancelsItAfterConfirming', () => {
    const pending = policy({
      pendingMode: 'OFF',
      pendingEffectiveAt: '2026-12-05T12:00:00Z',
    });
    models.cancelPendingPolicy.mockReturnValue(of(policy()));
    const host = render('TUTOR', pending);

    expect(text(host)).toContain('Pasa a «Apagada» el 05/12/2026.');

    cmp.askCancelPending();
    expect(cmp.confirmingCancel()).toBe(true);
    expect(models.cancelPendingPolicy).not.toHaveBeenCalled();
    cmp.cancelPending();
    fixture.detectChanges();

    expect(models.cancelPendingPolicy).toHaveBeenCalledWith('TUTOR');
    expect(text(host)).not.toContain('Pasa a «Apagada»');
    expect(text(host)).toContain('Se canceló el cambio programado');
  });

  it('asksForTheEffectiveDateOnlyForTheScheduledModes', () => {
    const host = render('TUTOR');
    expect(host.querySelector('input[name="policy-effective-TUTOR"]')).toBeNull();

    cmp.onMode('TEACHER_KEY_ONLY');
    fixture.detectChanges();

    expect(host.querySelector('input[name="policy-effective-TUTOR"]')).not.toBeNull();
    expect(text(host)).toContain('Ahora');
    cmp.onMode('ORGANIZATION');
    fixture.detectChanges();
    expect(cmp.effectiveLine()).toBe('Rige de inmediato.');
  });

  it('refusesToSaveWithoutAReason', () => {
    const host = render('TUTOR');

    cmp.onMode('OFF');
    cmp.save();
    fixture.detectChanges();

    expect(models.savePolicy).not.toHaveBeenCalled();
    expect(text(host)).toContain('Escribí el motivo del cambio.');
  });

  it('savesTheBodyWithFallbackCapPeriodHoursAndReason', () => {
    models.savePolicy.mockReturnValue(of(policy({ mode: 'TEACHER_KEY_ONLY' })));
    const changed = vi.fn();
    render('TUTOR');
    cmp.policyChanged.subscribe(changed);

    cmp.onMode('TEACHER_KEY_ONLY');
    cmp.fallback.set('yes');
    cmp.capAmount.set('12.5');
    cmp.capPeriod.set('WEEK');
    cmp.holdHours.set('48');
    cmp.reason.set('  Pasamos el costo a los docentes  ');
    cmp.save();

    expect(models.savePolicy).toHaveBeenCalledTimes(1);
    const [fn, body, key] = models.savePolicy.mock.calls[0] ?? [];
    expect(fn).toBe('TUTOR');
    expect(body).toEqual({
      mode: 'TEACHER_KEY_ONLY',
      fallbackToOrganization: true,
      fallbackCapUsd: 12.5,
      fallbackCapPeriod: 'WEEK',
      aiHoldHours: 48,
      reason: 'Pasamos el costo a los docentes',
    });
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(changed).toHaveBeenCalledWith(policy({ mode: 'TEACHER_KEY_ONLY' }));
  });

  it('sendsAScheduledDateAndDropsTheCapWithoutFallback', () => {
    models.savePolicy.mockReturnValue(of(policy()));
    render('EMBEDDING');
    const when = new Date(Date.now() + 3 * 86_400_000);
    const local = `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}-${String(when.getDate()).padStart(2, '0')}T10:30`;

    cmp.onMode('OFF');
    cmp.onEffective('scheduled');
    cmp.scheduledAt.set(local);
    cmp.fallback.set('no');
    cmp.capAmount.set('5');
    cmp.reason.set('Sin presupuesto');
    cmp.save();

    const body = models.savePolicy.mock.calls[0]?.[1];
    expect(body?.effectiveAt).toBe(new Date(local).toISOString());
    expect(body?.fallbackToOrganization).toBe(false);
    expect(body?.fallbackCapUsd).toBeNull();
    expect(body?.fallbackCapPeriod).toBeNull();
  });

  it('rejectsAScheduledDateInThePast', () => {
    const host = render('TUTOR');

    cmp.onMode('OFF');
    cmp.onEffective('scheduled');
    cmp.scheduledAt.set('2020-01-01T10:00');
    cmp.reason.set('Motivo');
    cmp.save();
    fixture.detectChanges();

    expect(models.savePolicy).not.toHaveBeenCalled();
    expect(text(host)).toContain('La fecha tiene que ser futura.');
  });

  it('doesNotSaveWhenTheImpactConfirmationIsRefused', () => {
    render('MODERATOR');
    const confirm = vi.fn((_fn: LlmFunction, _mode: FunctionMode) =>
      of({ confirmed: false, acknowledgeDependents: false }),
    );
    fixture.componentRef.setInput('confirmChange', confirm);
    cmp.onMode('OFF');
    cmp.reason.set('Motivo');
    cmp.save();

    expect(confirm).toHaveBeenCalledWith('MODERATOR', 'OFF');
    expect(models.savePolicy).not.toHaveBeenCalled();
    expect(cmp.saving()).toBe(false);
  });

  it('sendsTheDependentsAcknowledgementTheConfirmationReturns', () => {
    models.savePolicy.mockReturnValue(of(policy()));
    render('MODERATOR');
    fixture.componentRef.setInput('confirmChange', () =>
      of({ confirmed: true, acknowledgeDependents: true }),
    );
    cmp.onMode('OFF');
    cmp.reason.set('Motivo');
    cmp.save();

    expect(models.savePolicy.mock.calls[0]?.[1].acknowledgeDependents).toBe(true);
  });

  const CODES: [string, string][] = [
    ['LLM_FUNCTION_POLICY_INVALID', 'La configuración de esta función no es válida'],
    [
      'LLM_FUNCTION_POLICY_DEPENDENTS_UNACKNOWLEDGED',
      'Esta función tiene otras que dependen de ella',
    ],
  ];
  for (const [code, expected] of CODES) {
    it(`showsTheCardMessageOf${code}`, () => {
      models.savePolicy.mockReturnValue(
        throwError(
          () => new HttpErrorResponse({ status: 422, error: { code, status: 422, detail: 'x' } }),
        ),
      );
      const host = render('TUTOR');

      cmp.reason.set('Motivo');
      cmp.save();
      fixture.detectChanges();

      expect(host.querySelector('[role="alert"]')?.textContent).toContain(expected);
      expect(cmp.saving()).toBe(false);
    });
  }

  it('loadsTheHistoryOnlyOnceItIsOpened', () => {
    const host = render('TUTOR');

    expect(cmp.historyOpen()).toBe(false);
    const when = models.policyHistoryResource.mock.calls[0][1];
    expect(when()).toBe(false);

    cmp.toggleHistory();
    fixture.detectChanges();

    expect(cmp.historyOpen()).toBe(true);
    expect(when()).toBe(true);
    expect(text(host)).toContain('Todavía no hay cambios registrados.');
  });
});
