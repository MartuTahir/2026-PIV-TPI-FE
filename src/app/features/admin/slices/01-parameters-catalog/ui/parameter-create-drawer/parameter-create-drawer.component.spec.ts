import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ParameterCreateDrawerComponent } from './parameter-create-drawer.component';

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
});
