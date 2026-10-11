import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import { it, vi } from 'vitest';

import {
  DEFAULT_MASKED_SECRET,
  DiscoveredModel,
  ProviderCredentialSummary,
} from '../../../09-llm-providers/data-access/llm-provider.models';
import { LlmProvidersService } from '../../../09-llm-providers/data-access/llm-providers.service';
import { CreateLlmModelRequest, LlmFunction, LlmModel } from '../../data-access/llm-model.models';
import { LlmModelsService } from '../../data-access/llm-models.service';
import {
  EMPTY_MODEL_REGISTRATION,
  LlmModelsPageComponent,
  MAX_TOKENS_PER_CALL,
  ModelRegistrationForm,
} from './llm-models-page.component';

interface FakeResource<T> {
  value: () => T | undefined;
  isLoading: () => boolean;
  error: () => unknown;
  reload: () => boolean;
  reloadCalls: number;
}

function stubResource<T>(state: {
  value?: T;
  isLoading?: boolean;
  error?: unknown;
}): FakeResource<T> {
  const fake: FakeResource<T> = {
    value: () => state.value,
    isLoading: () => state.isLoading ?? false,
    error: () => state.error,
    reload: () => {
      fake.reloadCalls++;
      return true;
    },
    reloadCalls: 0,
  };
  return fake;
}

const CATALOG: LlmModel[] = [
  {
    id: 'm-1',
    provider: 'openai',
    modelName: 'gpt-4o-mini',
    modelVersion: '2024-07-18',
    function: 'TUTOR',
    temperature: 0.2,
    maxTokens: 800,
    status: 'ACTIVE',
  },
  {
    id: 'm-2',
    provider: 'anthropic',
    modelName: 'claude-sonnet',
    modelVersion: '2026-06',
    function: 'TUTOR',
    temperature: 0.2,
    maxTokens: 800,
    status: 'APPROVED',
  },
  {
    id: 'm-3',
    provider: 'google',
    modelName: 'gemini-pro',
    modelVersion: '1.5',
    function: 'TUTOR',
    temperature: 0.6,
    maxTokens: 2000,
    status: 'RESERVE',
  },
  {
    id: 'm-4',
    provider: 'openai',
    modelName: 'gpt-3.5',
    modelVersion: '2023-11',
    function: 'EVALUATOR',
    temperature: 0.2,
    maxTokens: 800,
    status: 'RETIRED',
  },
];

const CREDENTIALS: ProviderCredentialSummary[] = [
  {
    id: '123e4567-e89b-12d3-a456-426614174000',
    providerKey: 'anthropic',
    displayName: 'Anthropic Prod',
    active: true,
    maskedSecret: DEFAULT_MASKED_SECRET,
  },
  {
    id: '123e4567-e89b-12d3-a456-426614174001',
    providerKey: 'openai',
    displayName: 'OpenAI Old',
    active: false,
    maskedSecret: DEFAULT_MASKED_SECRET,
  },
];

/** A valid registration, as the request the backend receives. */
const VALID_FORM = {
  credentialId: CREDENTIALS[0].id,
  modelName: 'model-x',
  modelVersion: 'v1',
  function: 'TUTOR' as const,
  temperature: 0.5,
  maxTokens: 500,
};

/** The form values of a registration: the numbers as the text typed in the fields. */
function formValues(values: CreateLlmModelRequest): ModelRegistrationForm {
  return {
    ...values,
    temperature: String(values.temperature),
    maxTokens: String(values.maxTokens),
  };
}

describe('LlmModelsPageComponent', () => {
  let fixture: ComponentFixture<LlmModelsPageComponent>;
  let component: LlmModelsPageComponent;
  let resource: FakeResource<LlmModel[]>;
  let credentials: WritableSignal<ProviderCredentialSummary[]>;
  let createSubject: Subject<LlmModel>;
  let activateSubject: Subject<LlmModel>;
  let retireSubject: Subject<void>;
  let createMock: ReturnType<typeof vi.fn>;
  let activateMock: ReturnType<typeof vi.fn>;
  let retireMock: ReturnType<typeof vi.fn>;
  let discoverMock: ReturnType<typeof vi.fn>;

  async function setup(
    state: { value?: LlmModel[]; isLoading?: boolean; error?: unknown } = { value: CATALOG },
    loadCredentials: () => Observable<ProviderCredentialSummary[]> = () => of(CREDENTIALS),
    queryParams: Record<string, string> = {},
    discovered: DiscoveredModel[] = [],
  ): Promise<void> {
    resource = stubResource<LlmModel[]>(state);
    credentials = signal(CREDENTIALS);
    createSubject = new Subject<LlmModel>();
    activateSubject = new Subject<LlmModel>();
    retireSubject = new Subject<void>();
    createMock = vi.fn(() => createSubject.asObservable());
    activateMock = vi.fn(() => activateSubject.asObservable());
    retireMock = vi.fn(() => retireSubject.asObservable());
    discoverMock = vi.fn(() => of(discovered));

    await TestBed.configureTestingModule({
      imports: [LlmModelsPageComponent],
      providers: [
        {
          provide: LlmModelsService,
          useValue: {
            modelsResource: (): HttpResourceRef<LlmModel[] | undefined> =>
              resource as unknown as HttpResourceRef<LlmModel[] | undefined>,
            create: createMock,
            activate: activateMock,
            retire: retireMock,
          },
        },
        {
          provide: LlmProvidersService,
          useValue: {
            credentials,
            loadCredentials: vi.fn(loadCredentials),
            discoverModels: discoverMock,
          },
        },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LlmModelsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function setForm(values: CreateLlmModelRequest): void {
    component.form().value.set(formValues(values));
  }

  function button(label: string, scope: ParentNode = host()): HTMLButtonElement | undefined {
    return Array.from(scope.querySelectorAll<HTMLButtonElement>('generic-button button')).find(b =>
      (b.textContent ?? '').includes(label),
    );
  }

  function cardOf(modelName: string): HTMLElement {
    const card = Array.from(host().querySelectorAll<HTMLElement>('.model-card')).find(c =>
      (c.textContent ?? '').includes(modelName),
    );
    if (!card) {
      throw new Error(`No card for ${modelName}`);
    }
    return card;
  }

  function model(id: string): LlmModel {
    const found = CATALOG.find(candidate => candidate.id === id);
    if (!found) {
      throw new Error(`No model ${id}`);
    }
    return found;
  }

  describe('catalog', () => {
    beforeEach(async () => {
      await setup();
    });

    it('renders the model catalog', () => {
      expect(component.filteredModels().length).toBe(CATALOG.length);
      expect(host().querySelectorAll('.model-card').length).toBe(CATALOG.length);
    });

    it('filters models by function', () => {
      component.onFilterChange('TUTOR');
      fixture.detectChanges();

      expect(component.filteredModels().length).toBe(3);
      expect(component.filteredModels().every(m => m.function === 'TUTOR')).toBe(true);
    });

    it('exposes the current ACTIVE model of the same function', () => {
      const current = component.currentActiveModel(model('m-3'));

      expect(current?.id).toBe('m-1');
    });
  });

  describe('loading and error states', () => {
    it('shows the spinner while the catalog loads and keeps the form available', async () => {
      await setup({ isLoading: true });

      expect(host().querySelector('generic-spinner')).not.toBeNull();
      expect(host().querySelector('form.create-form')).not.toBeNull();
      expect(host().querySelector('.models-list')).toBeNull();
    });

    it('keeps showing the catalog while it reloads with a value', async () => {
      await setup({ isLoading: true, value: CATALOG });

      expect(host().querySelector('generic-spinner')).toBeNull();
      expect(host().querySelectorAll('.model-card').length).toBe(CATALOG.length);
    });

    it('shows the load error with a retry and keeps the form available', async () => {
      await setup({ error: new Error('down') });

      expect(host().textContent).toContain('No se pudo cargar el catálogo de modelos');
      expect(host().querySelector('form.create-form')).not.toBeNull();

      button('Reintentar')?.click();

      expect(resource.reloadCalls).toBe(1);
    });

    it('shows the empty state when no model is registered', async () => {
      await setup({ value: [] });

      expect(host().textContent).toContain('No hay modelos');
      expect(host().textContent).toContain('No hay modelos LLM registrados en el catálogo');
      expect(host().querySelector('.filter')).toBeNull();
    });
  });

  describe('credentials', () => {
    it('offers only the active credentials of screen 09', async () => {
      await setup();

      const options = Array.from(
        host().querySelectorAll('generic-select select')[0].querySelectorAll('option'),
      );

      expect(options.map(option => option.textContent?.trim())).toEqual([
        'Elegí una credencial',
        'Anthropic Prod (anthropic)',
      ]);
    });

    it('explains when there is no active credential', async () => {
      await setup();
      credentials.set([]);
      fixture.detectChanges();

      expect(host().textContent).toContain('No hay credenciales activas');
    });

    it('explains when the credentials could not be loaded', async () => {
      await setup({ value: CATALOG }, () => throwError(() => new Error('down')));

      expect(component.credentialsLoadFailed()).toBe(true);
      expect(host().textContent).toContain('No se pudieron cargar las credenciales');
    });
  });

  describe('register', () => {
    beforeEach(async () => {
      await setup();
    });

    it('registers a model, shows the success and reloads the catalog', () => {
      setForm(VALID_FORM);

      component.submit();
      expect(createMock).toHaveBeenCalledWith(VALID_FORM);
      createSubject.next({
        ...model('m-2'),
        id: 'm-9',
        modelName: 'model-x',
        status: 'PENDING_REVIEW',
      });
      fixture.detectChanges();

      expect(resource.reloadCalls).toBe(1);
      expect(component.successMessage()).toContain('model-x');
      expect(component.form.credentialId().value()).toBe('');
    });

    it('ignores a second submit while the first one is in flight and disables the button', () => {
      setForm(VALID_FORM);

      component.submit();
      component.submit();
      fixture.detectChanges();

      expect(createMock).toHaveBeenCalledTimes(1);
      expect(button('Registrando…')?.disabled).toBe(true);
    });

    it('rejects max tokens above the backend limit without calling it', () => {
      setForm({ ...VALID_FORM, maxTokens: MAX_TOKENS_PER_CALL + 1 });

      component.submit();

      expect(createMock).not.toHaveBeenCalled();
      expect(component.errorMessage()).toContain('credencial');
    });

    it('shows the error banner when the create fails', () => {
      setForm(VALID_FORM);

      component.submit();
      createSubject.error(
        new HttpErrorResponse({ status: 409, error: { message: 'Transition rejected' } }),
      );
      fixture.detectChanges();

      expect(component.errorMessage()).toBe('Transition rejected');
      expect(component.isSubmitting()).toBe(false);
    });

    it('prefers the ProblemDetails detail and falls back to the status', () => {
      setForm(VALID_FORM);
      component.submit();
      createSubject.error(
        new HttpErrorResponse({ status: 400, error: { detail: 'maxTokens fuera de rango' } }),
      );

      expect(component.errorMessage()).toBe('maxTokens fuera de rango');

      createSubject = new Subject<LlmModel>();
      createMock.mockImplementation(() => createSubject.asObservable());
      component.submit();
      createSubject.error(new HttpErrorResponse({ status: 503, error: null }));

      expect(component.errorMessage()).toBe('La solicitud falló (503).');
    });
  });

  describe('activate', () => {
    beforeEach(async () => {
      await setup();
    });

    it('activates an APPROVED model after confirmation and reloads on success', () => {
      component.activate(model('m-2'));
      expect(activateMock).not.toHaveBeenCalled();

      component.confirmActivation();
      expect(activateMock).toHaveBeenCalledWith('m-2');
      activateSubject.next({ ...model('m-2'), status: 'ACTIVE' });

      expect(component.activationTarget()).toBeNull();
      expect(resource.reloadCalls).toBe(1);
      expect(component.successMessage()).toContain('claude-sonnet');
    });

    it('ignores a second confirmation while the switch is in flight', () => {
      component.activate(model('m-2'));

      component.confirmActivation();
      component.confirmActivation();

      expect(activateMock).toHaveBeenCalledTimes(1);
      expect(component.isActivating()).toBe(true);
    });

    it('shows the error in the modal when the activation fails', () => {
      component.activate(model('m-2'));
      component.confirmActivation();
      activateSubject.error(
        new HttpErrorResponse({ status: 409, error: { message: 'Transition rejected' } }),
      );

      expect(component.activationError()).toBe('Transition rejected');
      expect(component.activationTarget()).not.toBeNull();
      expect(component.isActivating()).toBe(false);
    });

    it('clears the modal without switching on cancel', () => {
      component.activate(model('m-2'));

      component.cancelActivation();

      expect(component.activationTarget()).toBeNull();
      expect(activateMock).not.toHaveBeenCalled();
    });
  });

  describe('retire', () => {
    beforeEach(async () => {
      await setup();
    });

    it('disables Retirar for ACTIVE and RETIRED models only', () => {
      expect(button('Retirar', cardOf('gpt-4o-mini'))?.disabled).toBe(true);
      expect(button('Retirar', cardOf('gpt-3.5'))?.disabled).toBe(true);
      expect(button('Retirar', cardOf('claude-sonnet'))?.disabled).toBe(false);
      expect(button('Retirar', cardOf('gemini-pro'))?.disabled).toBe(false);
    });

    it('does not open the confirmation for a model that cannot be retired', () => {
      component.retire(model('m-1'));
      component.retire(model('m-4'));

      expect(component.retireTarget()).toBeNull();
    });

    it('asks for confirmation before retiring and does nothing on cancel', () => {
      component.retire(model('m-3'));
      fixture.detectChanges();

      expect(host().querySelector('generic-modal')).not.toBeNull();
      expect(retireMock).not.toHaveBeenCalled();

      button('Cancelar')?.click();
      fixture.detectChanges();

      expect(component.retireTarget()).toBeNull();
      expect(retireMock).not.toHaveBeenCalled();
    });

    it('retires after confirmation, shows the success and reloads', () => {
      component.retire(model('m-3'));

      component.confirmRetire();
      expect(retireMock).toHaveBeenCalledWith('m-3');
      retireSubject.next();
      retireSubject.complete();

      expect(resource.reloadCalls).toBe(1);
      expect(component.retireTarget()).toBeNull();
      expect(component.retiringModelId()).toBeNull();
      expect(component.successMessage()).toContain('gemini-pro');
    });

    it('ignores a second confirmation and blocks the other Retirar buttons while in flight', () => {
      component.retire(model('m-3'));

      component.confirmRetire();
      component.confirmRetire();
      component.cancelRetire();
      fixture.detectChanges();

      expect(retireMock).toHaveBeenCalledTimes(1);
      expect(component.retireTarget()).not.toBeNull();
      expect(button('Retirar', cardOf('claude-sonnet'))?.disabled).toBe(true);
    });

    it('closes the confirmation and shows the error when the retire fails', () => {
      component.retire(model('m-3'));
      component.confirmRetire();
      retireSubject.error(
        new HttpErrorResponse({ status: 409, error: { message: 'Model in use' } }),
      );

      expect(component.errorMessage()).toBe('Model in use');
      expect(component.retireTarget()).toBeNull();
      expect(component.retiringModelId()).toBeNull();
      expect(resource.reloadCalls).toBe(0);
    });
  });

  describe('connected screen through the DOM (05-T7)', () => {
    beforeEach(async () => {
      await setup();
    });

    function filterSelect(): HTMLSelectElement {
      const select = host().querySelector<HTMLSelectElement>('.filter select');
      if (!select) {
        throw new Error('No filter select');
      }
      return select;
    }

    function fill(selector: string, value: string): void {
      const control = host().querySelector<HTMLInputElement | HTMLSelectElement>(selector);
      if (!control) {
        throw new Error(`No control ${selector}`);
      }
      control.value = value;
      control.dispatchEvent(new Event(control instanceof HTMLSelectElement ? 'change' : 'input'));
      fixture.detectChanges();
    }

    function chooseFilter(value: string): void {
      const select = filterSelect();
      select.value = value;
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    }

    it('filters the cards with the function select and goes back to every model with Todas', () => {
      chooseFilter('EVALUATOR');

      expect(host().querySelectorAll('.model-card').length).toBe(1);
      expect(cardOf('gpt-3.5')).toBeDefined();

      chooseFilter('');

      expect(host().querySelectorAll('.model-card').length).toBe(CATALOG.length);
    });

    it('shows the empty state when the filter leaves no model', () => {
      chooseFilter('MODERATOR');

      expect(host().querySelector('.models-list')).toBeNull();
      expect(host().textContent).toContain('Ningún modelo LLM coincide con el filtro actual.');
    });

    it('enables Activar only for APPROVED and RESERVE models', () => {
      expect(button('Activar', cardOf('claude-sonnet'))?.disabled).toBe(false);
      expect(button('Activar', cardOf('gemini-pro'))?.disabled).toBe(false);
      expect(button('Activar', cardOf('gpt-4o-mini'))?.disabled).toBe(true);
      expect(button('Activar', cardOf('gpt-3.5'))?.disabled).toBe(true);
    });

    it('never offers to activate a model pending review or rejected', () => {
      const pending: LlmModel = { ...model('m-2'), id: 'm-p', status: 'PENDING_REVIEW' };
      const rejected: LlmModel = { ...model('m-2'), id: 'm-r', status: 'REJECTED' };

      expect(component.canActivate(pending)).toBe(false);
      expect(component.canActivate(rejected)).toBe(false);
    });

    it('still lets a model pending review or rejected be retired', () => {
      const pending: LlmModel = { ...model('m-2'), id: 'm-p', status: 'PENDING_REVIEW' };
      const rejected: LlmModel = { ...model('m-2'), id: 'm-r', status: 'REJECTED' };

      expect(component.canRetire(pending)).toBe(true);
      expect(component.canRetire(rejected)).toBe(true);
    });

    it('opens the switch modal from the card with the model it replaces', () => {
      button('Activar', cardOf('gemini-pro'))?.click();
      fixture.detectChanges();

      const switchModal = host().querySelector('app-llm-model-switch-modal');
      expect(switchModal).not.toBeNull();
      expect(switchModal?.querySelector('.model-box:not(.model-box--new)')?.textContent).toContain(
        'gpt-4o-mini',
      );
      expect(switchModal?.querySelector('.model-box--new')?.textContent).toContain('gemini-pro');
    });

    it('closes the switch modal from its Cancelar button without calling the backend', () => {
      button('Activar', cardOf('claude-sonnet'))?.click();
      fixture.detectChanges();

      const switchModal = host().querySelector('app-llm-model-switch-modal');
      if (!switchModal) {
        throw new Error('The switch modal did not open');
      }

      button('Cancelar', switchModal)?.click();
      fixture.detectChanges();

      expect(host().querySelector('app-llm-model-switch-modal')).toBeNull();
      expect(activateMock).not.toHaveBeenCalled();
    });

    it('switches from the modal confirm button', () => {
      button('Activar', cardOf('claude-sonnet'))?.click();
      fixture.detectChanges();

      button('Activar y conmutar')?.click();

      expect(activateMock).toHaveBeenCalledWith('m-2');
    });

    it('has no current model to replace when the function has no ACTIVE model', () => {
      expect(component.currentActiveModel(model('m-4'))).toBeNull();
    });

    it('retires from the confirmation modal button', () => {
      button('Retirar', cardOf('gemini-pro'))?.click();
      fixture.detectChanges();

      expect(host().textContent).toContain('¿Retirar el modelo');
      button('Confirmar retiro')?.click();

      expect(retireMock).toHaveBeenCalledWith('m-3');
    });

    it('renders the success banner', () => {
      component.successMessage.set('Modelo gemini-pro retirado.');
      fixture.detectChanges();

      expect(host().textContent).toContain('Operación exitosa');
      expect(host().textContent).toContain('Modelo gemini-pro retirado.');
    });

    it('renders the error banner', () => {
      component.errorMessage.set('Model in use');
      fixture.detectChanges();

      expect(host().textContent).toContain('No se pudo completar la operación');
      expect(host().textContent).toContain('Model in use');
    });

    it('removes both banners from the DOM when the next action starts', () => {
      component.successMessage.set('Modelo claude-sonnet activado.');
      component.errorMessage.set('Old error');
      fixture.detectChanges();

      button('Retirar', cardOf('gemini-pro'))?.click();
      fixture.detectChanges();

      expect(host().textContent).not.toContain('Operación exitosa');
      expect(host().textContent).not.toContain('No se pudo completar la operación');
    });

    it('render_invalidForm_keepsTheSubmitButtonEnabled', () => {
      // GIVEN
      setForm({ ...VALID_FORM, credentialId: '' });

      // WHEN
      fixture.detectChanges();

      // THEN the kit inputs report no blur, so the button is how the errors show up
      expect(button('Registrar modelo')?.disabled).toBe(false);
    });

    it('submit_clickOnAnInvalidForm_showsTheMissingFieldWithoutCallingTheBackend', () => {
      // GIVEN a form without a credential
      setForm({ ...VALID_FORM, credentialId: '' });
      fixture.detectChanges();

      // WHEN the admin clicks the submit button
      button('Registrar modelo')?.click();
      fixture.detectChanges();

      // THEN nothing is sent and the field says why
      expect(createMock).not.toHaveBeenCalled();
      expect(host().textContent).toContain('Elegí una credencial.');
    });

    it.each([
      ['without a credential', { credentialId: '' }],
      ['with a temperature above 2', { temperature: 2.1 }],
      ['with a negative temperature', { temperature: -0.1 }],
      ['with zero max tokens', { maxTokens: 0 }],
      ['without a model name', { modelName: '' }],
      ['without a model version', { modelVersion: '' }],
    ])('rejects the form %s without calling the backend', (_case, override) => {
      setForm({ ...VALID_FORM, ...override });

      component.submit();

      expect(createMock).not.toHaveBeenCalled();
      expect(component.errorMessage()).toContain(`1 a ${MAX_TOKENS_PER_CALL}`);
    });

    it.each([
      ['the minimum temperature', { temperature: 0 }],
      ['the maximum temperature', { temperature: 2 }],
      ['the minimum max tokens', { maxTokens: 1 }],
    ])('accepts exactly %s', (_case, override) => {
      const values = { ...VALID_FORM, ...override };
      setForm(values);

      component.submit();

      expect(createMock).toHaveBeenCalledWith(values);
    });

    it('accepts exactly the backend limit of max tokens', () => {
      setForm({ ...VALID_FORM, maxTokens: MAX_TOKENS_PER_CALL });

      component.submit();

      expect(createMock).toHaveBeenCalledWith({ ...VALID_FORM, maxTokens: MAX_TOKENS_PER_CALL });
    });

    it('submit_successfulRegistration_resetsTheFormToItsDefaults', () => {
      // GIVEN a registration in flight
      setForm(VALID_FORM);
      component.submit();

      // WHEN the backend answers
      createSubject.next({ ...model('m-2'), id: 'm-9', modelName: 'model-x' });

      // THEN
      expect(component.form().value()).toEqual(EMPTY_MODEL_REGISTRATION);
      expect(component.form().touched()).toBe(false);
    });

    it.each([
      ['temperatureNotANumber', { temperature: 'abc' }],
      ['maxTokensWithDecimals', { maxTokens: '1.5' }],
      ['emptyTemperature', { temperature: '' }],
      ['temperatureOfOnlySpaces', { temperature: '   ' }],
      ['maxTokensOfOnlySpaces', { maxTokens: '   ' }],
      ['maxTokensInExponentNotation', { maxTokens: '1e2' }],
      ['maxTokensInHexadecimal', { maxTokens: '0x10' }],
      ['temperatureInExponentNotation', { temperature: '1e0' }],
      ['modelVersionOfOnlySpaces', { modelVersion: '   ' }],
      ['noFunction', { function: '' as LlmFunction }],
    ])('submit_%s_isRejectedWithoutCallingTheBackend', (_case, override) => {
      // GIVEN
      component.form().value.set({ ...formValues(VALID_FORM), ...override });

      // WHEN
      component.submit();

      // THEN
      expect(createMock).not.toHaveBeenCalled();
      expect(component.form().invalid()).toBe(true);
    });

    it('submit_textsWithSurroundingSpaces_sendsThemTrimmed', () => {
      // GIVEN texts typed with spaces around them
      component.form().value.set({
        ...formValues(VALID_FORM),
        modelName: '  model-x  ',
        modelVersion: ' v1 ',
        temperature: ' 0.5 ',
        maxTokens: ' 500 ',
      });

      // WHEN
      component.submit();

      // THEN
      expect(createMock).toHaveBeenCalledWith(VALID_FORM);
    });

    it('render_invalidFormNotSubmitted_showsNoFieldErrors', () => {
      // GIVEN
      setForm({ ...VALID_FORM, modelVersion: '', temperature: 3 });

      // WHEN
      fixture.detectChanges();

      // THEN
      expect(host().textContent).not.toContain('Ingresá la versión del modelo.');
      expect(host().textContent).not.toContain('La temperatura va de 0 a 2.');
    });

    it('submit_invalidForm_showsTheErrorOfEachInvalidField', () => {
      // GIVEN
      setForm({ ...VALID_FORM, modelVersion: '', temperature: 3 });

      // WHEN
      component.submit();
      fixture.detectChanges();

      // THEN
      expect(host().textContent).toContain('Ingresá la versión del modelo.');
      expect(host().textContent).toContain('La temperatura va de 0 a 2.');
      expect(host().textContent).not.toContain('Elegí una credencial.');
    });

    it('submit_formRootOnTheForm_preventsTheNativeSubmitAndRegistersOnce', () => {
      // GIVEN a valid form
      setForm(VALID_FORM);
      fixture.detectChanges();
      const formElement = host().querySelector<HTMLFormElement>('form.create-form');
      const event = new Event('submit', { bubbles: true, cancelable: true });

      // WHEN the browser submits it
      formElement?.dispatchEvent(event);

      // THEN FormRoot keeps the page and the browser validation out, and the handler runs once
      expect(event.defaultPrevented).toBe(true);
      expect(formElement?.hasAttribute('novalidate')).toBe(true);
      expect(createMock).toHaveBeenCalledTimes(1);
      expect(createMock).toHaveBeenCalledWith(VALID_FORM);
    });

    it('registers through the real controls and the submit button, then shows the success banner', () => {
      fill('.create-form generic-select select', VALID_FORM.credentialId);
      fill(
        '.create-form generic-input input[placeholder="Elegilo de la lista"]',
        VALID_FORM.modelName,
      );
      fill('.create-form generic-input input[placeholder="2026-06"]', VALID_FORM.modelVersion);
      fill('.create-form generic-select:nth-of-type(3) select', VALID_FORM.function);
      fill('.create-form generic-input:nth-of-type(3) input', String(VALID_FORM.temperature));
      fill('.create-form generic-input:nth-of-type(4) input', String(VALID_FORM.maxTokens));

      button('Registrar modelo')?.click();
      expect(createMock).toHaveBeenCalledWith(VALID_FORM);

      createSubject.next({ ...model('m-2'), id: 'm-9', modelName: 'model-x' });
      fixture.detectChanges();

      expect(host().textContent).toContain('Operación exitosa');
      expect(host().textContent).toContain('Modelo model-x registrado');
    });

    it('shows the credential placeholder again after a registration', () => {
      setForm(VALID_FORM);
      fixture.detectChanges();
      component.submit();

      createSubject.next({ ...model('m-2'), id: 'm-9', modelName: 'model-x' });
      fixture.detectChanges();

      const select = host().querySelector<HTMLSelectElement>('.create-form generic-select select');
      expect(select?.selectedIndex).toBe(0);
    });

    it('shows the message of a plain error and a generic one for anything else', () => {
      setForm(VALID_FORM);
      component.submit();
      createSubject.error(new Error('Servicio de LLM caído'));

      expect(component.errorMessage()).toBe('Servicio de LLM caído');

      createSubject = new Subject<LlmModel>();
      createMock.mockImplementation(() => createSubject.asObservable());
      component.submit();
      createSubject.error('boom');

      expect(component.errorMessage()).toBe('Ocurrió un error inesperado.');
    });

    it('reloads the catalog on demand', () => {
      component.reloadModels();

      expect(resource.reloadCalls).toBe(1);
    });
  });

  describe('model picker (FX-09)', () => {
    const DISCOVERED: DiscoveredModel[] = [
      {
        modelId: 'gpt-4o',
        displayName: 'GPT-4o',
        name: 'GPT-4o',
        description: 'Flagship',
        contextWindow: 128000,
        maxOutputTokens: 4096,
      },
    ];

    it('discovers the models of the chosen credential', async () => {
      await setup({ value: CATALOG }, () => of(CREDENTIALS), {}, DISCOVERED);

      component.onCredentialChange(CREDENTIALS[0].id);

      expect(discoverMock).toHaveBeenCalledWith(CREDENTIALS[0].id);
      expect(component.discoveredModels().length).toBe(1);
      expect(component.modelOptions()[0].value).toBe('gpt-4o');
    });

    it('fills the read-only name from the model id and caps the tokens when a model is picked', async () => {
      await setup({ value: CATALOG }, () => of(CREDENTIALS), {}, DISCOVERED);
      component.onCredentialChange(CREDENTIALS[0].id);

      component.onModelChange('gpt-4o');

      // T07 deploys by id: the name is the model id, not the visible label
      expect(component.form.modelName().value()).toBe('gpt-4o');
      // the discovery carries no version, so it stays empty for the admin to fill
      expect(component.form.modelVersion().value()).toBe('');
      expect(component.modelNameLocked()).toBe(true);
      expect(component.maxTokensLimit()).toBe(4096);
    });

    /** The model name input of the registration form. */
    function nameInput(): HTMLInputElement | null {
      return host().querySelector<HTMLInputElement>('input[placeholder="Elegilo de la lista"]');
    }

    it('onCredentialChange_noModelPickedYet_keepsTheNameFieldEnabled', async () => {
      // GIVEN
      await setup({ value: CATALOG }, () => of(CREDENTIALS), {}, DISCOVERED);

      // WHEN a credential is picked and its models are discovered
      component.onCredentialChange(CREDENTIALS[0].id);
      fixture.detectChanges();

      // THEN
      expect(nameInput()?.disabled).toBe(false);
    });

    it('onModelChange_modelPicked_disablesTheNameField', async () => {
      // GIVEN a credential with its models discovered
      await setup({ value: CATALOG }, () => of(CREDENTIALS), {}, DISCOVERED);
      component.onCredentialChange(CREDENTIALS[0].id);
      fixture.detectChanges();

      // WHEN
      component.onModelChange('gpt-4o');
      fixture.detectChanges();

      // THEN
      expect(nameInput()?.disabled).toBe(true);
    });

    it('onModelChange_pickCleared_unlocksAndClearsTheName', async () => {
      // GIVEN a picked model
      await setup({ value: CATALOG }, () => of(CREDENTIALS), {}, DISCOVERED);
      component.onCredentialChange(CREDENTIALS[0].id);
      component.onModelChange('gpt-4o');

      // WHEN
      component.onModelChange('');
      fixture.detectChanges();

      // THEN
      expect(component.selectedModel()).toBeNull();
      expect(component.modelNameLocked()).toBe(false);
      expect(component.form.modelName().value()).toBe('');
      expect(component.maxTokensLimit()).toBe(MAX_TOKENS_PER_CALL);
      expect(nameInput()?.disabled).toBe(false);
    });

    it('maxTokens_aboveTheCeilingOfThePickedModel_isInvalid', async () => {
      // GIVEN a picked model that accepts up to 4096 tokens
      await setup({ value: CATALOG }, () => of(CREDENTIALS), {}, DISCOVERED);
      component.onCredentialChange(CREDENTIALS[0].id);
      component.onModelChange('gpt-4o');

      // WHEN
      component.form.maxTokens().value.set('5000');

      // THEN
      expect(component.form.maxTokens().invalid()).toBe(true);
    });

    it('onCredentialChange_afterAPickedModel_liftsTheTokenCeiling', async () => {
      // GIVEN a picked model (4096 tokens) and a value above its ceiling
      await setup({ value: CATALOG }, () => of(CREDENTIALS), {}, DISCOVERED);
      component.onCredentialChange(CREDENTIALS[0].id);
      component.onModelChange('gpt-4o');
      component.form.maxTokens().value.set('5000');

      // WHEN the credential is picked again, which clears the model
      component.onCredentialChange(CREDENTIALS[0].id);

      // THEN the backend ceiling applies again
      expect(component.maxTokensLimit()).toBe(MAX_TOKENS_PER_CALL);
      expect(component.form.maxTokens().invalid()).toBe(false);
    });

    it('onModelChange_maxTokensAboveTheCeiling_capsTheValue', async () => {
      // GIVEN
      await setup({ value: CATALOG }, () => of(CREDENTIALS), {}, DISCOVERED);
      component.onCredentialChange(CREDENTIALS[0].id);
      component.form.maxTokens().value.set('50000');

      // WHEN
      component.onModelChange('gpt-4o');

      // THEN
      expect(component.form.maxTokens().value()).toBe('800');
    });

    it('resets the picker after a successful registration', async () => {
      await setup({ value: CATALOG }, () => of(CREDENTIALS), {}, DISCOVERED);
      component.onCredentialChange(CREDENTIALS[0].id);
      component.onModelChange('gpt-4o');
      component.form.modelVersion().value.set('2024-08');
      component.form.function().value.set('TUTOR');

      component.submit();
      createSubject.next({ ...model('m-2'), id: 'm-9', modelName: 'gpt-4o' });

      expect(component.selectedModel()).toBeNull();
      expect(component.discoveredModels().length).toBe(0);
      expect(component.modelNameLocked()).toBe(false);
      expect(component.maxTokensLimit()).toBe(MAX_TOKENS_PER_CALL);
    });

    it('preselects the credential and the model from the FX-08 query params', async () => {
      await setup(
        { value: CATALOG },
        () => of(CREDENTIALS),
        { credentialId: CREDENTIALS[0].id, modelId: 'gpt-4o' },
        DISCOVERED,
      );

      expect(component.form.credentialId().value()).toBe(CREDENTIALS[0].id);
      expect(component.form.modelName().value()).toBe('gpt-4o');
      expect(component.selectedModel()?.modelId).toBe('gpt-4o');
    });
  });
});
