import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ParameterCreateDrawerComponent } from './parameter-create-drawer.component';
import { ParametersService } from '../../data-access/parameters.service';
import { MicroserviceCapabilitiesResponse } from '../../data-access/parameter-definition-creation.models';

describe('ParameterCreateDrawerComponent', () => {
  let fixture: ComponentFixture<ParameterCreateDrawerComponent>;
  let component: ParameterCreateDrawerComponent;
  let element: HTMLElement;

  const mockCapabilities = signal<MicroserviceCapabilitiesResponse | undefined>(undefined);
  const mockLoading = signal<boolean>(false);

  const mockParametersService = {
    capabilitiesResource: vi.fn(() => ({
      value: mockCapabilities,
      isLoading: mockLoading,
      hasValue: (): boolean => mockCapabilities() !== undefined,
      error: signal(undefined),
      status: signal('idle'),
      reload: vi.fn(),
    })),
  };

  beforeEach(() => {
    // GIVEN
    mockCapabilities.set(undefined);
    mockLoading.set(false);
    TestBed.configureTestingModule({
      imports: [ParameterCreateDrawerComponent],
      providers: [
        provideSpanishI18n(),
        { provide: ParametersService, useValue: mockParametersService },
      ],
    });

    fixture = TestBed.createComponent(ParameterCreateDrawerComponent);
    component = fixture.componentInstance;
    element = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
  });

  it('renders correctly when open', () => {
    // THEN
    expect(element.querySelector('generic-drawer')).toBeTruthy();
    expect(element.querySelector('.create-form-body')).toBeTruthy();
  });

  it('names the validation rules group by its heading and explains it beside it', () => {
    // GIVEN
    const group = element.querySelector<HTMLElement>('fieldset.rules-fieldset');

    // WHEN
    const nameElement = element.querySelector(`#${group?.getAttribute('aria-labelledby')}`);
    const triggers = Array.from(
      group?.querySelectorAll<HTMLButtonElement>('app-help-hint button[aria-haspopup]') ?? [],
    );

    // THEN: a legend cannot hold the button, so the group takes its name from the heading
    expect(group?.getAttribute('role')).toBe('group');
    expect(group?.querySelector('legend')).toBeNull();
    expect(nameElement?.textContent?.trim()).toBe('Restricciones de validación (opcional)');
    expect(triggers.map(button => button.getAttribute('aria-label'))).toEqual([
      'Ayuda: Restricciones de validación',
    ]);
    expect(nameElement?.contains(triggers[0])).toBe(false);
    expect(triggers[0].closest('h1, h2, h3, [role="heading"]')).toBeNull();
  });

  it('does not render drawer body content when closed', () => {
    // WHEN
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();

    // THEN
    expect(element.querySelector('.create-form-body')).toBeNull();
  });

  it('validates unique key format and length', () => {
    // GIVEN / WHEN
    component.paramKey.set('');
    // THEN
    expect(component.keyError()).toContain('obligatoria');

    // WHEN
    component.paramKey.set('invalid key with spaces');
    // THEN
    expect(component.keyError()).toContain('letras, números');

    // WHEN
    component.paramKey.set('a'.repeat(51));
    // THEN
    expect(component.keyError()).toContain('50');

    // WHEN
    component.paramKey.set('valid.key_123-A');
    // THEN
    expect(component.keyError()).toBe('');
  });

  it('validates name requirement and length', () => {
    // GIVEN / WHEN
    component.name.set('');
    // THEN
    expect(component.nameError()).toContain('obligatorio');

    // WHEN
    component.name.set('a'.repeat(101));
    // THEN
    expect(component.nameError()).toContain('100');

    // WHEN
    component.name.set('Valid Parameter Name');
    // THEN
    expect(component.nameError()).toBe('');
  });

  it('validates default value requirement and types', () => {
    // GIVEN: INTEGER type
    component.valueType.set('INTEGER');

    // WHEN: empty
    component.defaultValue.set('');
    // THEN
    expect(component.defaultValueError()).toContain('obligatorio');

    // WHEN: non-integer
    component.defaultValue.set('12.34');
    // THEN
    expect(component.defaultValueError()).toContain('entero');

    // WHEN: valid integer
    component.defaultValue.set('42');
    // THEN
    expect(component.defaultValueError()).toBe('');

    // GIVEN: BOOLEAN type
    component.valueType.set('BOOLEAN');
    component.defaultValue.set('invalid');
    // THEN
    expect(component.defaultValueError()).toContain('true o false');

    component.defaultValue.set('true');
    expect(component.defaultValueError()).toBe('');

    // GIVEN: OBJECT type
    component.valueType.set('OBJECT');
    component.defaultValue.set('not a json');
    // THEN
    expect(component.defaultValueError()).toContain('inválido');

    component.defaultValue.set('{"enabled": true}');
    expect(component.defaultValueError()).toBe('');
  });

  it('validates numeric min/max bounds on default value', () => {
    // GIVEN
    component.valueType.set('INTEGER');
    component.minVal.set('10');
    component.maxVal.set('50');

    // WHEN: below min
    component.defaultValue.set('5');
    // THEN
    expect(component.defaultValueError()).toContain('rango');

    // WHEN: above max
    component.defaultValue.set('60');
    // THEN
    expect(component.defaultValueError()).toContain('rango');

    // WHEN: within range
    component.defaultValue.set('25');
    // THEN
    expect(component.defaultValueError()).toBe('');
  });

  it('validates numeric min/max range order', () => {
    // GIVEN
    component.valueType.set('INTEGER');
    component.minVal.set('10');
    component.maxVal.set('5');

    // THEN
    expect(component.numericRangeError()).toContain('mínimo no puede ser mayor');

    // WHEN
    component.maxVal.set('20');
    // THEN
    expect(component.numericRangeError()).toBe('');
  });

  it('validates JSON structure rules syntax', () => {
    // GIVEN
    component.valueType.set('OBJECT');
    component.jsonRules.set('{ invalid json');

    // THEN
    expect(component.jsonRulesError()).toContain('objeto válido');

    // WHEN
    component.jsonRules.set('{"required_keys": ["test"]}');
    // THEN
    expect(component.jsonRulesError()).toBe('');
  });

  it('ownerMicroserviceOptions_availableServices_matchesBackendSeeds', () => {
    // GIVEN
    const expectedServices = [
      'T01_USERS',
      'T02_COURSES',
      'T03_CHALLENGES',
      'T05_PRACTICES',
      'T07_LLM',
      'T08_BANK',
      'T09_MARKET',
      'T10_ROADMAP',
      'T12_BACKOFFICE',
    ];

    // WHEN
    const values = component.ownerMicroserviceOptions().map(option => option.value);

    // THEN
    expect(values).toContain('T05_PRACTICES');
    expect(values).toContain('T09_MARKET');
    expect(values).not.toContain('T05_PRACTICALS');
    expect(values).not.toContain('T09_MARKETPLACE');
    expect(values).toEqual(expectedServices);
  });

  describe('STRING rules', () => {
    beforeEach(() => {
      // GIVEN
      component.valueType.set('STRING');
      fixture.detectChanges();
    });

    it('render_stringTypeSelected_displaysStringRulesInputs', () => {
      // GIVEN / WHEN
      const group = element.querySelector('fieldset.rules-fieldset');

      // THEN
      expect(group?.querySelectorAll('generic-input').length).toBe(3);
      expect(group?.querySelector('generic-checkbox')).toBeTruthy();
      expect(group?.querySelector('.rules-hint')).toBeNull();
    });

    it('minLengthAndMaxLength_negativeOrDecimalValues_displaysErrorAndRefusesSubmission', () => {
      // GIVEN / WHEN
      component.minLength.set('-1');
      component.maxLength.set('2.5');

      // THEN
      expect(component.minLengthError()).toContain('entero');
      expect(component.maxLengthError()).toContain('entero');
      expect(component.isValid()).toBe(false);
    });

    it('lengthRangeError_minimumGreaterThanMaximum_displaysRangeError', () => {
      // GIVEN / WHEN
      component.minLength.set('10');
      component.maxLength.set('5');

      // THEN
      expect(component.lengthRangeError()).toContain('largo mínimo');

      // WHEN
      component.maxLength.set('10');

      // THEN
      expect(component.lengthRangeError()).toBe('');
    });

    it('patternError_malformedRegularExpression_displaysPatternError', () => {
      // GIVEN / WHEN
      component.pattern.set('[A-Z');

      // THEN
      expect(component.patternError()).toContain('expresión regular');

      // WHEN
      component.pattern.set('[A-Z]{3}');

      // THEN
      expect(component.patternError()).toBe('');
    });

    it('defaultValueError_defaultValueViolatesStringConstraints_displaysSpecificErrors', () => {
      // GIVEN
      component.minLength.set('3');
      component.maxLength.set('5');
      component.pattern.set('[A-Z]+');

      // WHEN / THEN
      component.defaultValue.set('AB');
      expect(component.defaultValueError()).toContain('más corto');
      component.defaultValue.set('ABCDEF');
      expect(component.defaultValueError()).toContain('supera');
      component.defaultValue.set('abcd');
      expect(component.defaultValueError()).toContain('patrón');
      component.defaultValue.set('ABCD');
      expect(component.defaultValueError()).toBe('');
    });

    it('onSubmit_validStringRules_emitsSnakeCaseRulesPayload', () => {
      // GIVEN
      const createdSpy = vi.fn();
      component.created.subscribe(createdSpy);
      component.paramKey.set('t09.market.code');
      component.name.set('Código');
      component.ownerMicroservice.set('T09_MARKET');
      component.defaultValue.set('ABC-12');
      component.minLength.set('3');
      component.maxLength.set('20');
      component.pattern.set('[A-Z]{3}-[0-9]+');
      component.allowBlank.set(true);

      // WHEN
      component.onSubmit();

      // THEN
      expect(createdSpy).toHaveBeenCalledTimes(1);
      expect(createdSpy.mock.calls[0][0]).toMatchObject({
        owner_microservice: 'T09_MARKET',
        value_type: 'STRING',
        default_value: 'ABC-12',
        validation_rules: {
          min_length: 3,
          max_length: 20,
          pattern: '[A-Z]{3}-[0-9]+',
          allow_blank: true,
        },
      });
    });

    it('onSubmit_patternWithSurroundingSpaces_validatesAndSendsTheTrimmedPattern', () => {
      // GIVEN
      const createdSpy = vi.fn();
      component.created.subscribe(createdSpy);
      component.paramKey.set('t09.market.code');
      component.name.set('Código');
      component.defaultValue.set('ABC');
      component.pattern.set('  [A-Z]+  ');

      // WHEN
      const defaultError = component.defaultValueError();
      component.onSubmit();

      // THEN: the default is checked against the same pattern the backend receives
      expect(component.patternError()).toBe('');
      expect(defaultError).toBe('');
      expect(createdSpy).toHaveBeenCalledWith(
        expect.objectContaining({ validation_rules: { pattern: '[A-Z]+' } }),
      );
    });

    it('defaultValueError_patternAndDefaultWithSpaces_comparesTheTrimmedValues', () => {
      // GIVEN
      component.pattern.set(' [A-Z]+ ');
      component.defaultValue.set(' ABC ');

      // WHEN
      const error = component.defaultValueError();

      // THEN: the spaces around the pattern are not part of it, and the default is trimmed too
      expect(error).toBe('');
      component.defaultValue.set('abc');
      expect(component.defaultValueError()).toContain('patrón');
    });

    it('onSubmit_emptyStringRules_omitsBlankValidationRules', () => {
      // GIVEN
      const createdSpy = vi.fn();
      component.created.subscribe(createdSpy);
      component.paramKey.set('t09.market.label');
      component.name.set('Etiqueta');
      component.defaultValue.set('hola');

      // WHEN
      component.onSubmit();

      // THEN
      expect(createdSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ validation_rules: null }),
      );

      // WHEN: only the minimum length
      createdSpy.mockClear();
      component.minLength.set('2');
      component.onSubmit();

      // THEN
      expect(createdSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ validation_rules: { min_length: 2 } }),
      );
    });

    it('onSubmit_invalidStringRule_doesNotEmitAndMarksTouched', () => {
      // GIVEN
      const createdSpy = vi.fn();
      component.created.subscribe(createdSpy);
      component.paramKey.set('t09.market.label');
      component.name.set('Etiqueta');
      component.defaultValue.set('hola');
      component.minLength.set('10');
      component.maxLength.set('5');

      // WHEN
      component.onSubmit();

      // THEN
      expect(createdSpy).not.toHaveBeenCalled();
      expect(component.touched()).toBe(true);
    });
  });

  describe('ARRAY rules', () => {
    beforeEach(() => {
      // GIVEN
      component.valueType.set('ARRAY');
      fixture.detectChanges();
    });

    it('render_arrayTypeSelected_displaysMinAndMaxItemsInputs', () => {
      // GIVEN / WHEN
      const group = element.querySelector('fieldset.rules-fieldset');

      // THEN
      expect(group?.querySelectorAll('generic-input').length).toBe(2);
      expect(group?.querySelector('generic-textarea')).toBeNull();
    });

    it('minItemsAndMaxItems_negativeOrNonIntegerValues_displaysError', () => {
      // GIVEN / WHEN
      component.minItems.set('-2');
      component.maxItems.set('x');

      // THEN
      expect(component.minItemsError()).toContain('entero');
      expect(component.maxItemsError()).toContain('entero');
    });

    it('itemsRangeError_minItemsGreaterThanMaxItems_displaysRangeError', () => {
      // GIVEN / WHEN
      component.minItems.set('4');
      component.maxItems.set('2');

      // THEN
      expect(component.itemsRangeError()).toContain('mínimo de elementos');
      expect(component.isValid()).toBe(false);
    });

    it('defaultValueError_defaultValueViolatesArrayBounds_displaysError', () => {
      // GIVEN
      component.minItems.set('2');
      component.maxItems.set('3');

      // WHEN / THEN
      component.defaultValue.set('["a"]');
      expect(component.defaultValueError()).toContain('menos elementos');
      component.defaultValue.set('["a","b","c","d"]');
      expect(component.defaultValueError()).toContain('máximo');
      component.defaultValue.set('["a","b"]');
      expect(component.defaultValueError()).toBe('');
    });

    it('onSubmit_validArrayRules_emitsSnakeCaseRulesPayload', () => {
      // GIVEN
      const createdSpy = vi.fn();
      component.created.subscribe(createdSpy);
      component.paramKey.set('t10.unit.allowed_tags');
      component.name.set('Etiquetas permitidas');
      component.defaultValue.set('["a","b"]');
      component.minItems.set('1');
      component.maxItems.set('5');

      // WHEN
      component.onSubmit();

      // THEN
      expect(createdSpy.mock.calls[0][0]).toMatchObject({
        value_type: 'ARRAY',
        default_value: ['a', 'b'],
        validation_rules: { min_items: 1, max_items: 5 },
      });
    });
  });

  it('render_objectTypeSelected_preservesFreeJsonRules', () => {
    // GIVEN
    component.valueType.set('OBJECT');

    // WHEN
    fixture.detectChanges();

    // THEN
    const group = element.querySelector('fieldset.rules-fieldset');
    expect(group?.querySelector('generic-textarea')).toBeTruthy();
  });

  it('onCancel_activeRuleFields_clearsAllRuleSignals', () => {
    // GIVEN
    component.minLength.set('1');
    component.maxLength.set('9');
    component.pattern.set('a+');
    component.allowBlank.set(true);
    component.minItems.set('1');
    component.maxItems.set('2');

    // WHEN
    component.onCancel();

    // THEN
    expect(component.minLength()).toBe('');
    expect(component.maxLength()).toBe('');
    expect(component.pattern()).toBe('');
    expect(component.allowBlank()).toBe(false);
    expect(component.minItems()).toBe('');
    expect(component.maxItems()).toBe('');
  });

  it('emits created payload with parsed default value on valid submit', () => {
    // GIVEN
    const createdSpy = vi.fn();
    component.created.subscribe(createdSpy);

    component.paramKey.set('test.param.v1');
    component.name.set('Test Parameter');
    component.description.set('A test description');
    component.ownerMicroservice.set('T02_COURSES');
    component.parameterType.set('COURSE');
    component.valueType.set('INTEGER');
    component.defaultValue.set('42');
    component.minVal.set('1');
    component.maxVal.set('100');

    // WHEN
    component.onSubmit();

    // THEN
    expect(createdSpy).toHaveBeenCalledWith({
      param_key: 'test.param.v1',
      name: 'Test Parameter',
      description: 'A test description',
      owner_microservice: 'T02_COURSES',
      parameter_type: 'COURSE',
      value_type: 'INTEGER',
      default_value: 42,
      validation_rules: { min: 1, max: 100 },
    });
  });

  it('displays request error callout when requestError input is provided', () => {
    // GIVEN / WHEN
    fixture.componentRef.setInput('requestError', 'Server validation failed');
    fixture.detectChanges();

    // THEN
    const callout = element.querySelector('generic-callout');
    expect(callout).toBeTruthy();
    expect(callout?.textContent).toContain('Server validation failed');
  });

  it('emits cancelled and resets form on cancel', () => {
    // GIVEN
    const cancelSpy = vi.fn();
    component.cancelled.subscribe(cancelSpy);
    component.paramKey.set('temp.key');
    component.defaultValue.set('123');

    // WHEN
    component.onCancel();

    // THEN
    expect(cancelSpy).toHaveBeenCalled();
    expect(component.paramKey()).toBe('');
    expect(component.defaultValue()).toBe('');
  });

  it('initializes classification to defaultClassification input when provided', () => {
    // GIVEN
    fixture.componentRef.setInput('open', false);
    fixture.componentRef.setInput('defaultClassification', 'SYSTEM');
    fixture.detectChanges();

    // WHEN
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    // THEN
    expect(component.parameterType()).toBe('SYSTEM');
  });

  it('leaves submit button enabled on empty form and reveals validation errors on click without submitting', () => {
    // GIVEN
    const createdSpy = vi.fn();
    component.created.subscribe(createdSpy);

    const buttons = element.querySelectorAll('generic-button');
    const submitBtn = buttons[buttons.length - 1];
    expect(submitBtn.getAttribute('disabled')).toBeNull();

    // WHEN
    submitBtn.dispatchEvent(new Event('click'));
    fixture.detectChanges();

    // THEN
    expect(component.touched()).toBe(true);
    expect(createdSpy).not.toHaveBeenCalled();
    expect(component.keyError()).toContain('obligatoria');
    expect(component.nameError()).toContain('obligatorio');
    expect(component.defaultValueError()).toContain('obligatorio');
  });

  it('triggers submission on native form submit event', () => {
    // GIVEN
    const form = element.querySelector('form');
    expect(form).toBeTruthy();
    expect(component.touched()).toBe(false);

    // WHEN
    form?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    // THEN
    expect(component.touched()).toBe(true);
  });

  it('localizes default value placeholders for string and boolean', () => {
    // GIVEN / WHEN
    component.valueType.set('STRING');
    // THEN
    expect(component.defaultValuePlaceholder()).toBe('Texto');

    // WHEN
    component.valueType.set('BOOLEAN');
    // THEN
    expect(component.defaultValuePlaceholder()).toBe('true / false');
  });

  it('resets form fields and touched state when reopened', () => {
    // GIVEN
    component.paramKey.set('PAR-99');
    component.name.set('Nuevo');
    component.defaultValue.set('5');
    component.touched.set(true);
    fixture.detectChanges();

    // WHEN
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    // THEN
    expect(component.paramKey()).toBe('');
    expect(component.name()).toBe('');
    expect(component.defaultValue()).toBe('');
    expect(component.touched()).toBe(false);
  });

  it('shows empty capabilities hint when microservice has no capabilities', () => {
    mockCapabilities.set({
      owner_microservice: 'T12_BACKOFFICE',
      parameters: [],
    });
    fixture.detectChanges();

    expect(element.textContent).toContain('no tiene capacidades declaradas');
  });

  it('renders rejected callout when microservice has rejected capabilities', () => {
    mockCapabilities.set({
      owner_microservice: 'T10_ROADMAP',
      parameters: [],
      rejected: [{ param_key: 't10.bad_key', code: 'INVALID_KEY' }],
    });
    fixture.detectChanges();

    expect(element.textContent).toContain('t10.bad_key');
    expect(element.textContent).toContain('INVALID_KEY');
  });

  it('locks fields and pre-fills values when a READY capability is selected', () => {
    mockCapabilities.set({
      owner_microservice: 'T10_ROADMAP',
      parameters: [
        {
          param_key: 't10.unit.characters_limit',
          name: 'Límite de personajes',
          description: 'Cantidad máxima de personajes',
          parameter_type: 'COURSE',
          value_type: 'INTEGER',
          default_value: 6,
          validation_rules: { min: 1, max: 12 },
          readiness: 'READY',
          status: 'OFFERED',
          drift: false,
        },
      ],
    });
    fixture.detectChanges();

    component.selectedCapabilityKey.set('t10.unit.characters_limit');
    fixture.detectChanges();

    expect(component.paramKey()).toBe('t10.unit.characters_limit');
    expect(component.name()).toBe('Límite de personajes');
    expect(component.defaultValue()).toBe('6');
    expect(component.minVal()).toBe('1');
    expect(component.maxVal()).toBe('12');
    expect(component.isCapabilityLocked()).toBe(true);
  });

  it('shows planned callout when a PLANNED capability is selected', () => {
    mockCapabilities.set({
      owner_microservice: 'T10_ROADMAP',
      parameters: [
        {
          param_key: 't10.unit.characters_limit',
          name: 'Límite de personajes',
          parameter_type: 'COURSE',
          value_type: 'INTEGER',
          default_value: 6,
          readiness: 'PLANNED',
          status: 'OFFERED',
          drift: false,
        },
      ],
    });
    fixture.detectChanges();

    component.selectedCapabilityKey.set('t10.unit.characters_limit');
    fixture.detectChanges();

    expect(component.isCapabilityLocked()).toBe(true);
    expect(element.textContent).toContain('Capacidad planificada');
  });

  it('shows empty capabilities hint when microservice has no capabilities', () => {
    mockCapabilities.set({
      owner_microservice: 'T12_BACKOFFICE',
      parameters: [],
    });
    fixture.detectChanges();

    expect(element.textContent).toContain('no tiene capacidades declaradas');
  });

  it('renders rejected callout when microservice has rejected capabilities', () => {
    mockCapabilities.set({
      owner_microservice: 'T10_ROADMAP',
      parameters: [],
      rejected: [{ param_key: 't10.bad_key', code: 'INVALID_KEY' }],
    });
    fixture.detectChanges();

    expect(element.textContent).toContain('t10.bad_key');
    expect(element.textContent).toContain('INVALID_KEY');
  });

  it('locks fields and pre-fills values when a READY capability is selected', () => {
    mockCapabilities.set({
      owner_microservice: 'T10_ROADMAP',
      parameters: [
        {
          param_key: 't10.unit.characters_limit',
          name: 'Límite de personajes',
          description: 'Cantidad máxima de personajes',
          parameter_type: 'COURSE',
          value_type: 'INTEGER',
          default_value: 6,
          validation_rules: { min: 1, max: 12 },
          readiness: 'READY',
          status: 'OFFERED',
          drift: false,
        },
      ],
    });
    fixture.detectChanges();

    component.selectedCapabilityKey.set('t10.unit.characters_limit');
    fixture.detectChanges();

    expect(component.paramKey()).toBe('t10.unit.characters_limit');
    expect(component.name()).toBe('Límite de personajes');
    expect(component.defaultValue()).toBe('6');
    expect(component.minVal()).toBe('1');
    expect(component.maxVal()).toBe('12');
    expect(component.isCapabilityLocked()).toBe(true);
  });

  it('shows planned callout when a PLANNED capability is selected', () => {
    mockCapabilities.set({
      owner_microservice: 'T10_ROADMAP',
      parameters: [
        {
          param_key: 't10.unit.characters_limit',
          name: 'Límite de personajes',
          parameter_type: 'COURSE',
          value_type: 'INTEGER',
          default_value: 6,
          readiness: 'PLANNED',
          status: 'OFFERED',
          drift: false,
        },
      ],
    });
    fixture.detectChanges();

    component.selectedCapabilityKey.set('t10.unit.characters_limit');
    fixture.detectChanges();

    expect(component.isCapabilityLocked()).toBe(true);
    expect(element.textContent).toContain('Capacidad planificada');
  });
});
