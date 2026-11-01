import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ParameterCreateDrawerComponent } from './parameter-create-drawer.component';
import type {
  ParameterCapability,
  ParameterDefinitionRequest,
} from '../../data-access/parameter-definition-creation.models';

describe('ParameterCreateDrawerComponent', () => {
  let fixture: ComponentFixture<ParameterCreateDrawerComponent>;
  let component: ParameterCreateDrawerComponent;
  let element: HTMLElement;

  beforeEach(() => {
    // GIVEN
    TestBed.configureTestingModule({
      imports: [ParameterCreateDrawerComponent],
      providers: [provideSpanishI18n()],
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

  it('asks for the responsible module and catalog option before manual metadata', () => {
    const owner = element.querySelector('generic-select');
    const capability = element.querySelector('generic-combobox');
    const key = element.querySelector('generic-input');

    expect(owner).toBeTruthy();
    expect(capability).toBeTruthy();
    expect(key).toBeTruthy();
    expect(
      owner && key && owner.compareDocumentPosition(key) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      capability &&
        key &&
        capability.compareDocumentPosition(key) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(element.textContent).toContain('¿Qué querés configurar?');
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
    expect(nameElement?.textContent?.trim()).toBe('Límites (opcional)');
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
      'T08_ACCOUNTING',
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
    component.currentStep.set(2);
    fixture.detectChanges();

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

  it('renders locked classification badge and hint when lockClassification is true', () => {
    // GIVEN
    fixture.componentRef.setInput('lockClassification', true);
    fixture.componentRef.setInput('defaultClassification', 'COURSE');
    component.currentStep.set(1);
    fixture.detectChanges();

    // THEN
    const lockedBox = element.querySelector('.classification-locked-box');
    expect(lockedBox).toBeTruthy();
    expect(lockedBox?.textContent).toContain('Curso');
    expect(element.querySelector('generic-select[label="Clasificación"]')).toBeNull();
  });

  it('renders editable classification select when lockClassification is false', () => {
    // GIVEN
    fixture.componentRef.setInput('lockClassification', false);
    component.currentStep.set(1);
    fixture.detectChanges();

    // THEN
    expect(element.querySelector('.classification-locked-box')).toBeNull();
  });

  it('navigates through steps using stepper and buttons', () => {
    // GIVEN
    expect(component.currentStep()).toBe(0);
    expect(component.steps().length).toBe(3);

    // WHEN: step 0 is valid (manual mode default), clicking next goes to step 1
    component.nextStep();
    fixture.detectChanges();
    expect(component.currentStep()).toBe(1);

    // WHEN: previous step goes back to step 0
    component.previousStep();
    fixture.detectChanges();
    expect(component.currentStep()).toBe(0);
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
    const manualCapabilityKey = component.capabilityOptions()[0].value;
    component.paramKey.set('PAR-99');
    component.name.set('Nuevo');
    component.defaultValue.set('5');
    component.selectedCapabilityKey.set('custom.key');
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
    expect(component.selectedCapabilityKey()).toBe(manualCapabilityKey);
    expect(component.touched()).toBe(false);
  });

  it('shows empty capabilities hint when microservice has no capabilities', () => {
    fixture.componentRef.setInput('catalogVersion', 1);
    fixture.componentRef.setInput('capabilities', []);
    fixture.detectChanges();

    expect(element.textContent).toContain('no ofrece ajustes disponibles');
  });

  it('distinguishes a catalog not received yet from an intentionally empty catalog', () => {
    fixture.componentRef.setInput('catalogVersion', null);
    fixture.componentRef.setInput('capabilities', []);
    fixture.detectChanges();

    expect(element.textContent).toContain('Todavía no hay ajustes de esta área en la lista');
    expect(element.textContent).not.toContain('no ofrece ajustes disponibles');
  });

  it('shows a recoverable error instead of the empty state when capabilities fail to load', () => {
    fixture.componentRef.setInput('capabilities', []);
    fixture.componentRef.setInput('capabilitiesFailed', true);
    fixture.detectChanges();

    const errorCallout = element.querySelector('generic-callout');

    expect(errorCallout?.textContent).toContain('No se pudieron cargar los ajustes disponibles');
    expect(errorCallout?.textContent).toContain('Podés volver a intentarlo');
    expect(errorCallout?.textContent).not.toContain('microservicio');
    expect(element.textContent).not.toContain('no ofrece ajustes disponibles');
  });

  it('retries a failed capabilities lookup when requested', () => {
    fixture.componentRef.setInput('capabilitiesFailed', true);
    fixture.detectChanges();
    const retry = vi.fn();
    component.retryCapabilities.subscribe(retry);

    element.querySelector<HTMLButtonElement>('generic-button button')?.click();

    expect(retry).toHaveBeenCalledOnce();
  });

  it('renders rejected callout when microservice has rejected capabilities', () => {
    fixture.componentRef.setInput('rejectedCapabilities', [
      { param_key: 't10.bad_key', code: 'INVALID_KEY' },
    ]);
    fixture.detectChanges();

    expect(element.textContent).toContain('t10.bad_key');
    expect(element.textContent).not.toContain('INVALID_KEY');
    expect(element.textContent).toContain('No se pudo cargar esta definición');
  });

  it('locks fields and pre-fills values when a READY capability is selected', () => {
    fixture.componentRef.setInput('capabilities', [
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
      } satisfies ParameterCapability,
    ]);
    fixture.detectChanges();

    component.onCapabilityChange('t10.unit.characters_limit');
    fixture.detectChanges();

    expect(component.paramKey()).toBe('t10.unit.characters_limit');
    expect(component.name()).toBe('Límite de personajes');
    expect(component.defaultValue()).toBe('6');
    expect(component.minVal()).toBe('1');
    expect(component.maxVal()).toBe('12');
    expect(component.isCapabilityLocked()).toBe(true);
    const declaredDefaultFields = element.querySelectorAll<HTMLInputElement>(
      '.fields-grid > generic-input input',
    );
    expect(declaredDefaultFields.length).toBeGreaterThan(0);
    expect(declaredDefaultFields[declaredDefaultFields.length - 1]?.disabled).toBe(false);
  });

  it('presents declared validation rules as read-only details', () => {
    // GIVEN: capabilities whose rules render different control types
    fixture.componentRef.setInput('capabilities', [
      {
        param_key: 't10.unit.characters_pattern',
        name: 'Patrón de personajes',
        parameter_type: 'COURSE',
        value_type: 'STRING',
        default_value: 'abc',
        validation_rules: {
          min_length: 1,
          max_length: 8,
          pattern: '^[a-z]+$',
          allow_blank: false,
        },
        readiness: 'READY',
        status: 'OFFERED',
        drift: false,
      } satisfies ParameterCapability,
      {
        param_key: 't10.unit.tags',
        name: 'Etiquetas',
        parameter_type: 'COURSE',
        value_type: 'ARRAY',
        default_value: ['uno'],
        validation_rules: { min_items: 1, max_items: 5 },
        readiness: 'READY',
        status: 'OFFERED',
        drift: false,
      } satisfies ParameterCapability,
    ]);
    fixture.detectChanges();

    // WHEN: each capability is selected
    for (const capabilityKey of ['t10.unit.characters_pattern', 't10.unit.tags']) {
      component.onCapabilityChange(capabilityKey);
      fixture.detectChanges();

      // THEN: no declared constraint can be changed independently of its capability
      expect(element.querySelector('.rules-fieldset')).toBeNull();
      expect(element.querySelector('generic-data-list')).toBeTruthy();
    }
  });

  it('explains the selected setting on the first step and keeps its rules fixed', () => {
    const capability: ParameterCapability = {
      param_key: 't07.chat.daily_queries_per_student',
      name: 'Consultas diarias',
      description: 'Cantidad de consultas que puede hacer cada alumno por día.',
      parameter_type: 'COURSE',
      value_type: 'INTEGER',
      default_value: 60,
      validation_rules: { min: 1, max: 10000 },
      readiness: 'READY',
      status: 'OFFERED',
      drift: false,
    };
    fixture.componentRef.setInput('capabilities', [capability]);
    fixture.detectChanges();

    component.onCapabilityChange(capability.param_key);
    fixture.detectChanges();

    expect(element.querySelector('.selected-setting-explanation')?.textContent).toContain(
      capability.description,
    );
    component.goToStep(1);
    fixture.detectChanges();
    expect(element.querySelector('.declared-setting-details')?.textContent).not.toContain(
      capability.description,
    );
    component.goToStep(2);
    fixture.detectChanges();
    expect(element.querySelector('.declared-limits')?.textContent).toContain('10000');
  });

  it('keeps the announcement region ready before a setting is selected', () => {
    const announcement = element.querySelector('.selection-announcement');

    expect(announcement?.getAttribute('aria-live')).toBe('polite');
    expect(announcement?.textContent?.trim()).toBe('');

    const capability: ParameterCapability = {
      param_key: 't07.chat.daily_queries_per_student',
      name: 'Consultas diarias',
      description: 'Cantidad de consultas que puede hacer cada alumno por día.',
      parameter_type: 'COURSE',
      value_type: 'INTEGER',
      default_value: 60,
      readiness: 'READY',
      status: 'OFFERED',
      drift: false,
    };
    fixture.componentRef.setInput('capabilities', [capability]);
    fixture.detectChanges();
    component.onCapabilityChange(capability.param_key);
    fixture.detectChanges();

    expect(element.querySelector('.selection-announcement')).toBe(announcement);
    expect(announcement?.textContent).toContain(capability.description);
    expect(element.querySelector('.selected-setting-explanation h4')).toBeTruthy();
  });

  it('hides the declared limits card when a setting has no rules', () => {
    fixture.componentRef.setInput('capabilities', [
      {
        param_key: 't07.chat.enabled',
        name: 'Activado',
        parameter_type: 'COURSE',
        value_type: 'BOOLEAN',
        default_value: false,
        readiness: 'READY',
        status: 'OFFERED',
        drift: false,
      } satisfies ParameterCapability,
    ]);
    fixture.detectChanges();
    component.onCapabilityChange('t07.chat.enabled');
    component.goToStep(2);
    fixture.detectChanges();

    expect(element.querySelector('.declared-limits')).toBeNull();
  });

  it('starts an own boolean setting at false and lets it be created', () => {
    component.paramKey.set('t07.chat.enabled');
    component.name.set('Activado');
    component.onValueTypeChange('BOOLEAN');
    const created = vi.fn<(payload: ParameterDefinitionRequest) => void>();
    component.created.subscribe(created);

    expect(component.defaultValue()).toBe('false');
    expect(component.defaultValueError()).toBe('');
    component.onSubmit();

    expect(created).toHaveBeenCalledOnce();
    expect(created.mock.calls[0][0].default_value).toBe(false);
    expect(element.querySelector('.rules-fieldset h4')).toBeTruthy();
  });

  it('includes the first step in the overall form validity', () => {
    component.paramKey.set('t07.chat.enabled');
    component.name.set('Activado');
    component.defaultValue.set('1');
    component.ownerMicroservice.set('');

    expect(component.isStep1Valid()).toBe(true);
    expect(component.isStep2Valid()).toBe(true);
    expect(component.isValid()).toBe(false);
  });

  it('lets a person set an own setting range on the final step', () => {
    fixture.detectChanges();
    component.goToStep(1);
    fixture.detectChanges();
    expect(element.querySelector('.step-pane:not([hidden]) .rules-fieldset')).toBeNull();

    component.paramKey.set('t07.chat.daily_queries_per_student');
    component.name.set('Consultas diarias');
    component.goToStep(2);
    fixture.detectChanges();
    expect(element.querySelector('.step-pane:not([hidden]) .rules-fieldset')).not.toBeNull();
  });

  it('names the courses area in everyday language', () => {
    const courses = component
      .ownerMicroserviceOptions()
      .find(option => option.value === 'T02_COURSES');
    expect(courses?.label).toBe('Cursos y Materias');
  });

  it('allows an own setting when the list of available settings cannot load', () => {
    fixture.componentRef.setInput('capabilitiesFailed', true);
    fixture.detectChanges();

    expect(component.isManualMode()).toBe(true);
    expect(component.isStep0Valid()).toBe(true);
    component.nextStep();
    expect(component.currentStep()).toBe(1);
  });

  it('checks an own setting limits on the final step before creating it', () => {
    component.paramKey.set('t07.chat.daily_queries_per_student');
    component.name.set('Consultas diarias');
    component.defaultValue.set('5');
    component.minVal.set('10');
    component.maxVal.set('2');
    component.goToStep(2);
    const created = vi.fn();
    component.created.subscribe(created);

    expect(component.currentStep()).toBe(2);
    expect(component.isStep1Valid()).toBe(true);
    expect(component.isStep2Valid()).toBe(false);
    component.onSubmit();
    expect(created).not.toHaveBeenCalled();
    expect(component.currentStep()).toBe(2);
  });

  describe('classification of the offered capabilities', () => {
    const capability = (
      param_key: string,
      parameter_type: 'COURSE' | 'SYSTEM',
      status = 'OFFERED',
    ): ParameterCapability => ({
      param_key,
      name: param_key,
      parameter_type,
      value_type: 'INTEGER',
      default_value: 1,
      readiness: 'READY',
      status,
      drift: false,
    });

    const offeredKeys = (): string[] =>
      component
        .capabilityOptions()
        .map(option => option.value)
        .slice(1);

    beforeEach(() => {
      fixture.componentRef.setInput('capabilities', [
        capability('t10.course.depth', 'COURSE'),
        capability('t12.system.timeout', 'SYSTEM'),
        capability('t12.system.old', 'SYSTEM', 'DEPRECATED'),
      ]);
    });

    it('offers only the course capabilities on a course screen', () => {
      fixture.componentRef.setInput('defaultClassification', 'COURSE');
      fixture.detectChanges();

      expect(offeredKeys()).toEqual(['t10.course.depth']);
    });

    it('offers only the system capabilities on a system screen', () => {
      fixture.componentRef.setInput('defaultClassification', 'SYSTEM');
      fixture.detectChanges();

      expect(offeredKeys()).toEqual(['t12.system.timeout']);
    });

    it('ignores a capability of the other classification when it is picked', () => {
      fixture.componentRef.setInput('defaultClassification', 'COURSE');
      fixture.detectChanges();

      component.onCapabilityChange('t12.system.timeout');

      expect(component.selectedCapability()).toBeUndefined();
      expect(component.paramKey()).toBe('');
    });

    it('keeps the locked classification of the screen when a capability is picked', () => {
      fixture.componentRef.setInput('defaultClassification', 'SYSTEM');
      fixture.componentRef.setInput('lockClassification', true);
      fixture.detectChanges();

      component.onCapabilityChange('t12.system.timeout');

      expect(component.paramKey()).toBe('t12.system.timeout');
      expect(component.parameterType()).toBe('SYSTEM');
    });
  });

  it('offers only current capabilities through a searchable selector', () => {
    fixture.componentRef.setInput('capabilities', [
      {
        param_key: 't10.rules.max_depth',
        name: 'Profundidad',
        parameter_type: 'COURSE',
        value_type: 'INTEGER',
        default_value: 3,
        readiness: 'READY',
        status: 'OFFERED',
        drift: false,
      },
      {
        param_key: 't10.rules.old_depth',
        name: 'Profundidad anterior',
        parameter_type: 'COURSE',
        value_type: 'INTEGER',
        default_value: 2,
        readiness: 'READY',
        status: 'DEPRECATED',
        drift: false,
      },
    ] satisfies ParameterCapability[]);
    fixture.detectChanges();

    expect(component.capabilityOptions().map(option => option.value)).toEqual([
      component.capabilityOptions()[0].value,
      't10.rules.max_depth',
    ]);
    expect(element.querySelector('generic-combobox')).toBeTruthy();
  });

  it('clears catalog values when switching back to manual entry or another owner', () => {
    fixture.componentRef.setInput('capabilities', [
      {
        param_key: 't10.rules.max_depth',
        name: 'Profundidad',
        parameter_type: 'COURSE',
        value_type: 'INTEGER',
        default_value: 3,
        validation_rules: { min: 1 },
        readiness: 'READY',
        status: 'OFFERED',
        drift: false,
      } satisfies ParameterCapability,
    ]);
    fixture.detectChanges();

    component.onCapabilityChange('t10.rules.max_depth');
    component.onCapabilityChange(component.capabilityOptions()[0].value);
    expect(component.paramKey()).toBe('');
    expect(component.name()).toBe('');
    expect(component.defaultValue()).toBe('');
    expect(component.minVal()).toBe('');

    component.onCapabilityChange('t10.rules.max_depth');
    component.onOwnerMicroserviceChange('T02_COURSES');
    expect(component.paramKey()).toBe('');
    expect(component.defaultValue()).toBe('');
    expect(component.ownerMicroservice()).toBe('T02_COURSES');
  });

  it('does not erase a manual draft when the already selected mode or owner is chosen again', () => {
    component.paramKey.set('t12.custom.limit');
    component.name.set('Límite propio');
    component.defaultValue.set('7');

    component.onCapabilityChange(component.capabilityOptions()[0].value);
    component.onOwnerMicroserviceChange('T12_BACKOFFICE');

    expect(component.paramKey()).toBe('t12.custom.limit');
    expect(component.name()).toBe('Límite propio');
    expect(component.defaultValue()).toBe('7');
  });

  it('submits canonical catalog metadata with only the edited initial value', () => {
    const capability: ParameterCapability = {
      param_key: 't10.rules.max_depth',
      name: 'Profundidad',
      description: 'Máximo del mapa',
      parameter_type: 'COURSE',
      value_type: 'INTEGER',
      default_value: 3,
      validation_rules: { min: 1, max: 10 },
      readiness: 'READY',
      status: 'OFFERED',
      drift: false,
    };
    fixture.componentRef.setInput('capabilities', [capability]);
    fixture.detectChanges();
    component.onOwnerMicroserviceChange('T10_ROADMAP');
    component.onCapabilityChange(capability.param_key);
    component.defaultValue.set('4');
    component.paramKey.set('other.key');
    component.name.set('Changed');
    component.minVal.set('0');
    const created = vi.fn();
    component.created.subscribe(created);

    component.onSubmit();

    expect(created).toHaveBeenCalledWith({
      param_key: capability.param_key,
      name: capability.name,
      description: capability.description,
      owner_microservice: 'T10_ROADMAP',
      parameter_type: capability.parameter_type,
      value_type: capability.value_type,
      default_value: 4,
      validation_rules: capability.validation_rules,
    });
  });

  it('does not create a cataloged parameter outside its declared limits', () => {
    fixture.componentRef.setInput('capabilities', [
      {
        param_key: 't10.rules.max_depth',
        name: 'Profundidad',
        parameter_type: 'COURSE',
        value_type: 'INTEGER',
        default_value: 3,
        validation_rules: { min: 1, max: 10 },
        readiness: 'READY',
        status: 'OFFERED',
        drift: false,
      } satisfies ParameterCapability,
    ]);
    fixture.detectChanges();
    component.onCapabilityChange('t10.rules.max_depth');
    component.defaultValue.set('11');
    const created = vi.fn();
    component.created.subscribe(created);

    component.onSubmit();
    fixture.detectChanges();

    expect(component.isValid()).toBe(false);
    expect(created).not.toHaveBeenCalled();
    expect(element.textContent).toContain('debe respetar los límites declarados');
  });

  it('accepts an empty cataloged string only when its owner permits one', () => {
    fixture.componentRef.setInput('capabilities', [
      {
        param_key: 't10.message.optional',
        name: 'Mensaje',
        parameter_type: 'COURSE',
        value_type: 'STRING',
        default_value: '',
        validation_rules: { allow_blank: true },
        readiness: 'READY',
        status: 'OFFERED',
        drift: false,
      } satisfies ParameterCapability,
    ]);
    fixture.detectChanges();
    component.onCapabilityChange('t10.message.optional');
    const created = vi.fn<(payload: ParameterDefinitionRequest) => void>();
    component.created.subscribe(created);

    component.onSubmit();

    expect(created).toHaveBeenCalledOnce();
    expect(created.mock.calls[0][0].default_value).toBe('');
  });

  it('blocks submission when the selected capability disappears during editing', () => {
    const capability: ParameterCapability = {
      param_key: 't10.rules.max_depth',
      name: 'Profundidad',
      parameter_type: 'COURSE',
      value_type: 'INTEGER',
      default_value: 3,
      readiness: 'READY',
      status: 'OFFERED',
      drift: false,
    };
    fixture.componentRef.setInput('capabilities', [capability]);
    fixture.detectChanges();
    component.onCapabilityChange(capability.param_key);
    fixture.componentRef.setInput('capabilities', []);
    fixture.detectChanges();
    const created = vi.fn();
    component.created.subscribe(created);

    component.onSubmit();

    expect(component.isValid()).toBe(false);
    expect(created).not.toHaveBeenCalled();
  });

  it('uses a checkbox for a cataloged BOOLEAN initial value', () => {
    fixture.componentRef.setInput('capabilities', [
      {
        param_key: 't10.flags.enabled',
        name: 'Activado',
        parameter_type: 'COURSE',
        value_type: 'BOOLEAN',
        default_value: true,
        readiness: 'READY',
        status: 'OFFERED',
        drift: false,
      } satisfies ParameterCapability,
    ]);
    fixture.detectChanges();
    component.onCapabilityChange('t10.flags.enabled');
    fixture.detectChanges();

    expect(element.querySelector('generic-checkbox input[type="checkbox"]')).toBeTruthy();
    expect(element.querySelector('generic-input input[type="text"]')).toBeNull();
  });

  it('shows planned callout when a PLANNED capability is selected', () => {
    fixture.componentRef.setInput('capabilities', [
      {
        param_key: 't10.unit.characters_limit',
        name: 'Límite de personajes',
        parameter_type: 'COURSE',
        value_type: 'INTEGER',
        default_value: 6,
        readiness: 'PLANNED',
        status: 'OFFERED',
        drift: false,
      } satisfies ParameterCapability,
    ]);
    fixture.detectChanges();

    component.onCapabilityChange('t10.unit.characters_limit');
    fixture.detectChanges();

    const plannedCallout = element.querySelector('generic-callout');

    expect(component.isCapabilityLocked()).toBe(true);
    expect(plannedCallout?.textContent).toContain('Ajuste todavía no disponible');
    expect(plannedCallout?.textContent).toContain('no se aplicará hasta que el área lo habilite');
    expect(plannedCallout?.textContent).not.toContain('PLANNED');
    expect(plannedCallout?.textContent).not.toContain('microservicio');
  });

  it('does not describe a missing microservice as a successful empty catalog', () => {
    component.ownerMicroservice.set('');
    fixture.detectChanges();

    expect(element.textContent).toContain('Seleccioná un área');
    expect(element.textContent).not.toContain('no ofrece ajustes disponibles');
  });

  describe('organization mode', () => {
    const capabilityOf = (
      param_key: string,
      scope?: 'PLATFORM' | 'ORGANIZATION',
    ): ParameterCapability => ({
      param_key,
      name: `Name of ${param_key}`,
      parameter_type: 'COURSE',
      ...(scope ? { scope } : {}),
      value_type: 'INTEGER',
      default_value: 6,
      readiness: 'READY',
      status: 'OFFERED',
      drift: false,
    });

    const useOrganizationMode = (): void => {
      fixture.componentRef.setInput('organizationMode', true);
      fixture.componentRef.setInput('defaultClassification', 'COURSE');
      fixture.componentRef.setInput('lockClassification', true);
      fixture.detectChanges();
    };

    const emitted = (): ParameterDefinitionRequest => {
      const created = vi.fn<(payload: ParameterDefinitionRequest) => void>();
      component.created.subscribe(created);
      component.onSubmit();
      expect(created).toHaveBeenCalledOnce();
      return created.mock.calls[0][0];
    };

    it('keeps the first step and offers only the capabilities that admit an organization', () => {
      useOrganizationMode();
      fixture.componentRef.setInput('capabilities', [
        capabilityOf('t10.open'),
        capabilityOf('t10.explicit', 'ORGANIZATION'),
        capabilityOf('t10.platform_only', 'PLATFORM'),
      ]);
      fixture.detectChanges();

      expect(component.steps().map(step => step.id)).toEqual([
        'source',
        'details',
        'initial_value',
      ]);
      expect(element.querySelector('generic-select')).toBeTruthy();
      expect(component.capabilityOptions().map(option => option.value)).toEqual([
        '__manual__',
        't10.open',
        't10.explicit',
      ]);
      expect(component.capabilityOptions()[0].label).toContain('de la organización');
    });

    it('offers the platform-only capabilities again outside organization mode', () => {
      fixture.componentRef.setInput('capabilities', [
        capabilityOf('t10.platform_only', 'PLATFORM'),
      ]);
      fixture.detectChanges();

      expect(component.capabilityOptions().map(option => option.value)).toContain(
        't10.platform_only',
      );
    });

    it('will not pair with a platform-only capability even if asked for it by key', () => {
      useOrganizationMode();
      fixture.componentRef.setInput('capabilities', [
        capabilityOf('t10.platform_only', 'PLATFORM'),
      ]);
      fixture.detectChanges();

      component.onCapabilityChange('t10.platform_only');

      expect(component.isManualMode()).toBe(true);
      expect(component.selectedCapability()).toBeUndefined();
    });

    it('draws the fixed org. prefix before the key and keeps the 50 characters in total', () => {
      useOrganizationMode();
      component.currentStep.set(1);
      fixture.detectChanges();

      expect(component.keyPrefix()).toBe('org.');
      expect(component.keyInputMaxLength()).toBe(46);
      component.paramKey.set('a'.repeat(46));
      expect(component.keyError()).toBe('');
      component.paramKey.set('a'.repeat(47));
      expect(component.keyError()).toContain('50');
      component.paramKey.set('');
      expect(component.keyError()).toContain('obligatoria');
    });

    it('sends a free parameter as org.<key>, COURSE, with no owner microservice', () => {
      useOrganizationMode();
      component.paramKey.set('extra_quota');
      component.name.set('Extra quota');
      component.valueType.set('INTEGER');
      component.defaultValue.set('3');

      const payload = emitted();

      expect(payload).toEqual({
        param_key: 'org.extra_quota',
        name: 'Extra quota',
        description: undefined,
        parameter_type: 'COURSE',
        value_type: 'INTEGER',
        default_value: 3,
        validation_rules: null,
      });
      expect(payload).not.toHaveProperty('owner_microservice');
    });

    it('classifies a free parameter as COURSE even when the screen classification is SYSTEM', () => {
      fixture.componentRef.setInput('organizationMode', true);
      fixture.componentRef.setInput('defaultClassification', 'SYSTEM');
      fixture.componentRef.setInput('lockClassification', true);
      fixture.detectChanges();
      component.paramKey.set('extra_quota');
      component.name.set('Extra quota');
      component.defaultValue.set('3');

      expect(emitted().parameter_type).toBe('COURSE');
    });

    it('pairs with a capability using its own key and the owner that declares it', () => {
      useOrganizationMode();
      component.ownerMicroservice.set('T10_ROADMAP');
      fixture.componentRef.setInput('capabilities', [capabilityOf('t10.open')]);
      fixture.detectChanges();
      component.onCapabilityChange('t10.open');

      const payload = emitted();

      expect(payload.param_key).toBe('t10.open');
      expect(payload.owner_microservice).toBe('T10_ROADMAP');
      expect(payload.parameter_type).toBe('COURSE');
    });

    it('keeps sending the owner and the typed key outside organization mode', () => {
      component.paramKey.set('t10.custom');
      component.name.set('Custom');
      component.defaultValue.set('3');

      const payload = emitted();

      expect(payload.param_key).toBe('t10.custom');
      expect(payload.owner_microservice).toBe('T12_BACKOFFICE');
    });
  });
});
