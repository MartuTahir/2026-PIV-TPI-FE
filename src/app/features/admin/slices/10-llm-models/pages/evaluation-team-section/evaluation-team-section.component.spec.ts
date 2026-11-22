import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import { fakeHttpResource } from '../../../09-llm-providers/data-access/fake-resource.testing';
import { ProviderCard } from '../../../09-llm-providers/data-access/llm-provider.models';
import { LlmProvidersService } from '../../../09-llm-providers/data-access/llm-providers.service';
import { EvaluationTeam, EvaluationTeamMember } from '../../data-access/evaluation-team.models';
import { EvaluationTeamService } from '../../data-access/evaluation-team.service';
import { choicesOf } from '../../data-access/function-models.models';
import { EvaluationTeamSectionComponent } from './evaluation-team-section.component';

const CARDS: readonly ProviderCard[] = [
  {
    id: 'c1',
    providerKey: 'openai-compatible',
    displayName: 'copilot',
    configuration: {},
    mask: '••••1',
    state: 'ACTIVE',
    createdAt: '2026-11-01T00:00:00Z',
    rotatedAt: null,
    models: [
      { id: 'd-deepseek', modelId: 'deepseek-v4.1-flash', kind: 'chat', limitsCertified: true },
      { id: 'd-qwen', modelId: 'qwen3.8-flash', kind: 'chat', limitsCertified: false },
    ],
    usage: [],
  },
  {
    id: 'c2',
    providerKey: 'openai-compatible',
    displayName: 'copilot luna',
    configuration: {},
    mask: '••••2',
    state: 'ACTIVE',
    createdAt: '2026-11-01T00:00:00Z',
    rotatedAt: null,
    models: [{ id: 'd-luna', modelId: 'gpt-6-luna', kind: 'chat', limitsCertified: false }],
    usage: [],
  },
  {
    id: 'c3',
    providerKey: 'openai-compatible',
    displayName: 'gpt',
    configuration: {},
    mask: '••••3',
    state: 'ACTIVE',
    createdAt: '2026-11-01T00:00:00Z',
    rotatedAt: null,
    models: [{ id: 'd-gpt', modelId: 'gpt-6', kind: 'chat', limitsCertified: true }],
    usage: [],
  },
];

const EMPTY: Omit<EvaluationTeamMember, 'function'> = {
  modelDeploymentId: null,
  credentialId: null,
  credentialName: null,
  providerKey: null,
  modelId: null,
  limitsCertified: false,
  limitsSource: null,
};

function team(
  overrides: Partial<Record<EvaluationTeamMember['function'], Partial<EvaluationTeamMember>>> = {},
  warning = false,
): EvaluationTeam {
  const base: Record<string, EvaluationTeamMember> = {
    evaluator: {
      function: 'evaluator',
      modelDeploymentId: 'd-deepseek',
      credentialId: 'c1',
      credentialName: 'copilot',
      providerKey: 'openai-compatible',
      modelId: 'deepseek-v4.1-flash',
      limitsCertified: true,
      limitsSource: 'MANUAL',
    },
    evaluator_b: { function: 'evaluator_b', ...EMPTY },
    evaluator_arbiter: { function: 'evaluator_arbiter', ...EMPTY },
    calibration_copilot: { function: 'calibration_copilot', ...EMPTY },
  };
  for (const [fn, patch] of Object.entries(overrides)) {
    base[fn] = { ...base[fn], ...patch };
  }
  return {
    members: Object.values(base),
    warning: warning ? { code: 'EVALUATOR_B_SAME_FAMILY' } : null,
  };
}

describe('EvaluationTeamSectionComponent', () => {
  let fixture: ComponentFixture<EvaluationTeamSectionComponent>;
  let section: EvaluationTeamSectionComponent;
  let api: { resource: ReturnType<typeof vi.fn>; assign: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let teamResource: ReturnType<typeof fakeHttpResource<EvaluationTeam | undefined>>;
  let registerModel: ReturnType<typeof vi.fn>;

  function render(current: EvaluationTeam = team(), canWrite = true, cards = CARDS): HTMLElement {
    teamResource = fakeHttpResource<EvaluationTeam | undefined>(current);
    api = { resource: vi.fn(() => teamResource), assign: vi.fn(() => of({})) };
    toast = { success: vi.fn(), error: vi.fn() };
    registerModel = vi.fn(() => of({ id: 'd-new' }));
    TestBed.configureTestingModule({
      imports: [EvaluationTeamSectionComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: EvaluationTeamService, useValue: api },
        {
          provide: LlmProvidersService,
          useValue: { cardsResource: vi.fn(() => fakeHttpResource(cards)), registerModel },
        },
        { provide: PermissionsService, useValue: { can: (): boolean => canWrite } },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(EvaluationTeamSectionComponent);
    section = fixture.componentInstance;
    fixture.detectChanges();
    TestBed.tick();
    return fixture.nativeElement as HTMLElement;
  }

  const row = (fn: string): HTMLElement =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-row="${fn}"]`)!;

  it('lists the four members with their UX names and never shows a technical key or an id', () => {
    const host = render();
    fixture.detectChanges();

    const text = host.textContent ?? '';
    for (const name of [
      'Evaluador principal',
      'Segundo evaluador',
      'Árbitro',
      'Copiloto de calibración',
    ]) {
      expect(text).toContain(name);
    }
    expect(host.querySelectorAll('[data-row]').length).toBe(4);
    for (const technical of [
      'EVALUATOR',
      'CALIBRATION_COPILOT',
      'evaluator_b',
      'evaluator_arbiter',
      'd-deepseek',
      'c1',
    ]) {
      expect(text).not.toContain(technical);
    }
  });

  it('shows the main evaluator as read only, with the way to change it', () => {
    render();

    const principal = row('evaluator');
    expect(principal.querySelector('generic-select')).toBeNull();
    expect(principal.textContent).toContain('deepseek-v4.1-flash');
    expect(principal.textContent).toContain('las calibraciones que lo certificaron se suspenden');
  });

  it('offers only the models of the credential picked', () => {
    render();

    section.pickCredential('evaluator_b', 'c1');

    const options = section.rows().find(item => item.fn === 'evaluator_b')?.modelOptions ?? [];
    expect(options.map(option => option.label)).toEqual(['deepseek-v4.1-flash', 'qwen3.8-flash']);
  });

  for (const fn of ['evaluator_b', 'evaluator_arbiter', 'calibration_copilot'] as const) {
    it(`offers a discovered model and registers it before assigning ${fn}`, () => {
      render();
      fixture.componentRef.setInput(
        'choices',
        choicesOf(
          CARDS,
          {
            c1: [{ modelId: 'new-chat', kind: 'chat' }],
          },
          'platform',
        ),
      );
      fixture.detectChanges();
      section.pickCredential(fn, 'c1');
      expect(
        section
          .rows()
          .find(item => item.fn === fn)
          ?.modelOptions.map(option => option.label),
      ).toContain('new-chat');
      section.pickModel(fn, 'c1|new-chat');
      section.requestSave(fn);
      if (fn !== 'calibration_copilot') section.confirmChange();
      expect(registerModel).toHaveBeenCalledWith({ kind: 'global' }, 'c1', 'new-chat', 'chat');
      expect(api.assign.mock.calls[0].slice(0, 2)).toEqual([fn, 'd-new']);
    });
  }

  it('does not assign a model when its registration fails and keeps the selection', () => {
    render();
    fixture.componentRef.setInput(
      'choices',
      choicesOf(
        CARDS,
        {
          c1: [{ modelId: 'new-chat', kind: 'chat' }],
        },
        'platform',
      ),
    );
    fixture.detectChanges();
    registerModel.mockReturnValueOnce(throwError(() => new Error('network')));
    section.pickCredential('calibration_copilot', 'c1');
    section.pickModel('calibration_copilot', 'c1|new-chat');
    section.requestSave('calibration_copilot');
    expect(api.assign).not.toHaveBeenCalled();
    expect(section.rows().find(item => item.fn === 'calibration_copilot')?.deploymentId).toBe(
      'c1|new-chat',
    );
    expect(toast.error).toHaveBeenCalled();
  });

  it('explains the provider model limit when registration is rejected', () => {
    render();
    fixture.componentRef.setInput(
      'choices',
      choicesOf(
        CARDS,
        {
          c1: [{ modelId: 'new-chat', kind: 'chat' }],
        },
        'platform',
      ),
    );
    fixture.detectChanges();
    registerModel.mockReturnValueOnce(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { error: 'model_limit' },
          }),
      ),
    );
    section.pickCredential('calibration_copilot', 'c1');
    section.pickModel('calibration_copilot', 'c1|new-chat');
    section.requestSave('calibration_copilot');
    expect(api.assign).not.toHaveBeenCalled();
    expect(toast.error.mock.calls[0][1]).toContain('3 modelos registrados');
  });

  it('offers a new active credential with discovered models even when none is registered', () => {
    const fresh = { ...CARDS[0], models: [] };
    render(team(), true, [fresh]);
    fixture.componentRef.setInput(
      'choices',
      choicesOf(
        [fresh],
        {
          c1: [{ modelId: 'new-chat', kind: 'chat' }],
        },
        'platform',
      ),
    );
    fixture.detectChanges();
    expect(
      section
        .rows()
        .find(item => item.fn === 'evaluator_b')
        ?.credentialOptions.some(option => option.value === 'c1'),
    ).toBe(true);
    section.pickCredential('evaluator_b', 'c1');
    expect(section.rows().find(item => item.fn === 'evaluator_b')?.deploymentId).toBe(
      'c1|new-chat',
    );
  });

  it('chooses the only model of a credential right away', () => {
    render();

    section.pickCredential('calibration_copilot', 'c2');

    const copilot = section.rows().find(item => item.fn === 'calibration_copilot');
    expect(copilot?.deploymentId).toBe('d-luna');
    expect(copilot?.dirty).toBe(true);
  });

  it('asks to confirm a change of the second evaluator, and saves it once confirmed', () => {
    render();
    section.pickCredential('evaluator_b', 'c2');

    section.requestSave('evaluator_b');
    expect(api.assign).not.toHaveBeenCalled();
    expect(section.confirmOpen()).toBe(true);
    expect(section.pendingName()).toBe('Segundo evaluador');

    section.confirmChange();

    expect(api.assign.mock.calls[0].slice(0, 2)).toEqual(['evaluator_b', 'd-luna']);
    expect(teamResource.reload).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalled();
  });

  it('asks to confirm a change of the arbiter, telling teachers will be asked to recalibrate', () => {
    const host = render();
    section.pickCredential('evaluator_arbiter', 'c1');
    section.pickModel('evaluator_arbiter', 'd-qwen');
    fixture.detectChanges();

    section.requestSave('evaluator_arbiter');
    fixture.detectChanges();

    expect(section.confirmOpen()).toBe(true);
    expect(host.textContent).toContain('van a recibir un aviso para recalibrar');
  });

  it('saves the copilot without asking anything', () => {
    render();
    section.pickCredential('calibration_copilot', 'c2');

    section.requestSave('calibration_copilot');

    expect(section.confirmOpen()).toBe(false);
    expect(api.assign.mock.calls[0].slice(0, 2)).toEqual(['calibration_copilot', 'd-luna']);
  });

  it('tells a failed save once and keeps what was picked', () => {
    render();
    api.assign.mockReturnValue(throwError(() => new Error('boom')));
    section.pickCredential('calibration_copilot', 'c2');

    section.requestSave('calibration_copilot');

    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(teamResource.reload).not.toHaveBeenCalled();
    expect(section.busy()).toBeNull();
    expect(section.rows().find(item => item.fn === 'calibration_copilot')?.dirty).toBe(true);
  });

  it('does nothing when the person can only read', () => {
    render(team(), false);
    section.pickCredential('calibration_copilot', 'c2');

    section.requestSave('calibration_copilot');

    expect(api.assign).not.toHaveBeenCalled();
  });

  it('says whether the model has its limits and links to load them when it does not', () => {
    render(
      team({
        evaluator_b: {
          modelDeploymentId: 'd-luna',
          credentialId: 'c2',
          credentialName: 'copilot luna',
          modelId: 'gpt-6-luna',
          limitsCertified: false,
        },
      }),
    );

    const principal = row('evaluator');
    expect(principal.textContent).toContain('Límites cargados');
    const second = row('evaluator_b');
    expect(second.textContent).toContain('Sin límites cargados');
    expect(second.querySelector('a[href="/admin/llm/providers"]')).not.toBeNull();
  });

  it('warns, in plain words, when the second evaluator picked is of the main evaluator family', () => {
    const host = render(
      team({
        evaluator: {
          modelDeploymentId: 'd-gpt',
          credentialId: 'c3',
          credentialName: 'gpt',
          modelId: 'gpt-6',
        },
      }),
    );
    expect(host.textContent).not.toContain('Misma familia');

    section.pickCredential('evaluator_b', 'c2');
    fixture.detectChanges();

    const second = row('evaluator_b');
    expect(second.textContent).toContain('Misma familia que el evaluador principal');
    expect(second.textContent).not.toContain('EVALUATOR_B_SAME_FAMILY');
  });

  it('keeps showing the warning llm-service reports for the saved second evaluator', () => {
    render(
      team(
        {
          evaluator_b: {
            modelDeploymentId: 'd-qwen',
            credentialId: 'c1',
            credentialName: 'copilot',
            modelId: 'qwen3.8-flash',
          },
        },
        true,
      ),
    );

    expect(row('evaluator_b').textContent).toContain('Misma familia que el evaluador principal');
  });

  it('brings the Evaluator card into view from the main evaluator row', () => {
    render();
    const target = document.createElement('div');
    target.id = 'function-EVALUATOR';
    target.scrollIntoView = vi.fn();
    document.body.appendChild(target);

    section.goToEvaluatorCard();

    expect(target.scrollIntoView).toHaveBeenCalled();
    target.remove();
  });
});
