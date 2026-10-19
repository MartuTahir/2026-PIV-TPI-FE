import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericDrawer,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';

import {
  OWNER_MICROSERVICE_KEYS,
  PARAMETER_TYPE_KEYS,
  ParameterClassification,
  ParameterDefinitionRequest,
  ParameterValueType,
  VALUE_TYPE_KEYS,
} from '../../data-access/parameter-definition-creation.models';

const KEY_REGEX = /^[a-zA-Z0-9_.-]+$/;

/**
 * Drawer form for creating a new dynamic parameter definition (HU18, S3-07).
 *
 * Accessible by keyboard through OverlayFocusDirective, powered by signals,
 * and composed strictly with @2026-p4-fe/ui GenericDrawer components.
 */
@Component({
  selector: 'app-parameter-create-drawer',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericInput,
    GenericSelect,
    GenericTextarea,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './parameter-create-drawer.component.html',
  styleUrl: './parameter-create-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParameterCreateDrawerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly open = input.required<boolean>();
  readonly defaultClassification = input<ParameterClassification>('COURSE');
  readonly submitting = input<boolean>(false);
  readonly requestError = input<string | null>(null);

  readonly created = output<ParameterDefinitionRequest>();
  readonly cancelled = output<void>();

  // Options for selectors with dynamic reactive localization
  readonly ownerMicroserviceOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return OWNER_MICROSERVICE_KEYS.map(opt => ({
      value: opt.value,
      label: this.i18n.t(opt.labelKey),
    }));
  });

  readonly parameterTypeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return PARAMETER_TYPE_KEYS.map(opt => ({
      value: opt.value,
      label: this.i18n.t(opt.labelKey),
    }));
  });

  readonly valueTypeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return VALUE_TYPE_KEYS.map(opt => ({
      value: opt.value,
      label: this.i18n.t(opt.labelKey),
    }));
  });

  // Form field signals
  readonly paramKey = signal('');
  readonly name = signal('');
  readonly description = signal('');
  readonly ownerMicroservice = signal('T12_BACKOFFICE');
  readonly parameterType = signal<ParameterClassification>('COURSE');
  readonly valueType = signal<ParameterValueType>('INTEGER');
  readonly defaultValue = signal('');

  // Rules fields
  readonly minVal = signal('');
  readonly maxVal = signal('');
  readonly jsonRules = signal('');

  readonly touched = signal(false);

  // Field type helpers
  readonly isNumericType = computed(
    () => this.valueType() === 'INTEGER' || this.valueType() === 'DECIMAL',
  );

  readonly isJsonStructureType = computed(
    () => this.valueType() === 'OBJECT' || this.valueType() === 'ARRAY',
  );

  readonly defaultValueInputType = computed(() =>
    this.valueType() === 'INTEGER' || this.valueType() === 'DECIMAL' ? 'number' : 'text',
  );

  readonly defaultValuePlaceholder = computed(() => {
    switch (this.valueType()) {
      case 'INTEGER':
        return this.i18n.t('admin.backoffice.parameters.create.defaultValuePlaceholder');
      case 'DECIMAL':
        return '10.5';
      case 'BOOLEAN':
        return this.i18n.t('admin.backoffice.parameters.create.placeholderBoolean');
      case 'STRING':
        return this.i18n.t('admin.backoffice.parameters.create.placeholderString');
      case 'OBJECT':
        return '{"key": "value"}';
      case 'ARRAY':
        return '["item1", "item2"]';
      default:
        return '';
    }
  });

  // Validations
  readonly keyError = computed(() => {
    const val = this.paramKey().trim();
    if (!val) {
      return this.i18n.t('admin.backoffice.parameters.create.validation.keyRequired');
    }
    if (val.length > 50) {
      return this.i18n.t('admin.backoffice.parameters.create.validation.keyMaxLength');
    }
    if (!KEY_REGEX.test(val)) {
      return this.i18n.t('admin.backoffice.parameters.create.validation.keyPattern');
    }
    return '';
  });

  readonly nameError = computed(() => {
    const val = this.name().trim();
    if (!val) {
      return this.i18n.t('admin.backoffice.parameters.create.validation.nameRequired');
    }
    if (val.length > 100) {
      return this.i18n.t('admin.backoffice.parameters.create.validation.nameMaxLength');
    }
    return '';
  });

  readonly minValError = computed(() => {
    if (!this.isNumericType()) {
      return '';
    }
    const min = this.minVal().trim();
    if (min === '') {
      return '';
    }
    if (!Number.isFinite(Number(min))) {
      return this.i18n.t('admin.backoffice.parameters.create.validation.numericMinInvalid');
    }
    if (
      this.valueType() === 'INTEGER' &&
      (!/^-?\d+$/.test(min) || !Number.isInteger(Number(min)))
    ) {
      return this.i18n.t(
        'admin.backoffice.parameters.create.validation.defaultValueInvalidInteger',
      );
    }
    return '';
  });

  readonly maxValError = computed(() => {
    if (!this.isNumericType()) {
      return '';
    }
    const max = this.maxVal().trim();
    if (max === '') {
      return '';
    }
    if (!Number.isFinite(Number(max))) {
      return this.i18n.t('admin.backoffice.parameters.create.validation.numericMaxInvalid');
    }
    if (
      this.valueType() === 'INTEGER' &&
      (!/^-?\d+$/.test(max) || !Number.isInteger(Number(max)))
    ) {
      return this.i18n.t(
        'admin.backoffice.parameters.create.validation.defaultValueInvalidInteger',
      );
    }
    return '';
  });

  readonly numericRangeError = computed(() => {
    if (!this.isNumericType() || this.minValError() || this.maxValError()) {
      return '';
    }
    const min = this.minVal().trim();
    const max = this.maxVal().trim();
    if (min !== '' && max !== '' && Number(min) > Number(max)) {
      return this.i18n.t('admin.backoffice.parameters.create.validation.numericRangeOrder');
    }
    return '';
  });

  readonly jsonRulesError = computed(() => {
    if (!this.isJsonStructureType()) {
      return '';
    }
    const val = this.jsonRules().trim();
    if (!val) {
      return '';
    }
    try {
      const parsed: unknown = JSON.parse(val);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return this.i18n.t('admin.backoffice.parameters.create.validation.jsonRulesInvalid');
      }
      return '';
    } catch {
      return this.i18n.t('admin.backoffice.parameters.create.validation.jsonRulesInvalid');
    }
  });

  readonly defaultValueError = computed(() => {
    const raw = this.defaultValue().trim();
    if (!raw) {
      return this.i18n.t('admin.backoffice.parameters.create.validation.defaultValueRequired');
    }
    switch (this.valueType()) {
      case 'INTEGER': {
        if (!/^-?\d+$/.test(raw)) {
          return this.i18n.t(
            'admin.backoffice.parameters.create.validation.defaultValueInvalidInteger',
          );
        }
        const n = Number(raw);
        const min = this.minVal().trim();
        const max = this.maxVal().trim();
        if (min !== '' && Number.isFinite(Number(min)) && n < Number(min)) {
          return this.i18n.t(
            'admin.backoffice.parameters.create.validation.defaultValueOutOfRange',
          );
        }
        if (max !== '' && Number.isFinite(Number(max)) && n > Number(max)) {
          return this.i18n.t(
            'admin.backoffice.parameters.create.validation.defaultValueOutOfRange',
          );
        }
        return '';
      }
      case 'DECIMAL': {
        if (!/^-?\d+(\.\d+)?$/.test(raw) || !Number.isFinite(Number(raw))) {
          return this.i18n.t(
            'admin.backoffice.parameters.create.validation.defaultValueInvalidDecimal',
          );
        }
        const n = Number(raw);
        const min = this.minVal().trim();
        const max = this.maxVal().trim();
        if (min !== '' && Number.isFinite(Number(min)) && n < Number(min)) {
          return this.i18n.t(
            'admin.backoffice.parameters.create.validation.defaultValueOutOfRange',
          );
        }
        if (max !== '' && Number.isFinite(Number(max)) && n > Number(max)) {
          return this.i18n.t(
            'admin.backoffice.parameters.create.validation.defaultValueOutOfRange',
          );
        }
        return '';
      }
      case 'BOOLEAN': {
        const lower = raw.toLowerCase();
        if (lower !== 'true' && lower !== 'false') {
          return this.i18n.t(
            'admin.backoffice.parameters.create.validation.defaultValueInvalidBoolean',
          );
        }
        return '';
      }
      case 'STRING':
        return '';
      case 'OBJECT': {
        try {
          const parsed: unknown = JSON.parse(raw);
          if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
            return this.i18n.t(
              'admin.backoffice.parameters.create.validation.defaultValueInvalidJson',
            );
          }
          return '';
        } catch {
          return this.i18n.t(
            'admin.backoffice.parameters.create.validation.defaultValueInvalidJson',
          );
        }
      }
      case 'ARRAY': {
        try {
          const parsed: unknown = JSON.parse(raw);
          if (!Array.isArray(parsed)) {
            return this.i18n.t(
              'admin.backoffice.parameters.create.validation.defaultValueInvalidJson',
            );
          }
          return '';
        } catch {
          return this.i18n.t(
            'admin.backoffice.parameters.create.validation.defaultValueInvalidJson',
          );
        }
      }
      default:
        return '';
    }
  });

  readonly isValid = computed(
    () =>
      !this.keyError() &&
      !this.nameError() &&
      !this.defaultValueError() &&
      !this.minValError() &&
      !this.maxValError() &&
      !this.numericRangeError() &&
      !this.jsonRulesError(),
  );

  constructor() {
    let wasOpen = false;
    effect(() => {
      const isOpen = this.open();
      if (isOpen && !wasOpen) {
        untracked(() => {
          this.parameterType.set(this.defaultClassification());
        });
      } else if (!isOpen && wasOpen) {
        untracked(() => this.resetForm());
      }
      wasOpen = isOpen;
    });
  }

  onCancel(): void {
    if (this.submitting()) {
      return;
    }
    this.resetForm();
    this.cancelled.emit();
  }

  onSubmit(): void {
    this.touched.set(true);
    if (!this.isValid() || this.submitting()) {
      this.focusFirstInvalid();
      return;
    }

    let validationRules: Record<string, unknown> | null = null;

    if (this.isNumericType()) {
      const min = this.minVal().trim();
      const max = this.maxVal().trim();
      const rules: Record<string, unknown> = {};
      if (min !== '') {
        rules['min'] = Number(min);
      }
      if (max !== '') {
        rules['max'] = Number(max);
      }
      if (Object.keys(rules).length > 0) {
        validationRules = rules;
      }
    } else if (this.isJsonStructureType()) {
      const json = this.jsonRules().trim();
      if (json) {
        try {
          const parsed: unknown = JSON.parse(json);
          if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
            validationRules = parsed as Record<string, unknown>;
          } else {
            return;
          }
        } catch {
          return;
        }
      }
    }

    let parsedDefaultValue: unknown = this.defaultValue().trim();
    switch (this.valueType()) {
      case 'INTEGER':
        parsedDefaultValue = parseInt(this.defaultValue().trim(), 10);
        break;
      case 'DECIMAL':
        parsedDefaultValue = parseFloat(this.defaultValue().trim());
        break;
      case 'BOOLEAN':
        parsedDefaultValue = this.defaultValue().trim().toLowerCase() === 'true';
        break;
      case 'STRING':
        parsedDefaultValue = this.defaultValue().trim();
        break;
      case 'OBJECT':
      case 'ARRAY':
        try {
          const parsed: unknown = JSON.parse(this.defaultValue().trim());
          parsedDefaultValue = parsed;
        } catch {
          return;
        }
        break;
    }

    const payload: ParameterDefinitionRequest = {
      param_key: this.paramKey().trim(),
      name: this.name().trim(),
      description: this.description().trim() || undefined,
      owner_microservice: this.ownerMicroservice(),
      parameter_type: this.parameterType(),
      value_type: this.valueType(),
      default_value: parsedDefaultValue,
      validation_rules: validationRules,
    };

    this.created.emit(payload);
  }

  private resetForm(): void {
    this.paramKey.set('');
    this.name.set('');
    this.description.set('');
    this.ownerMicroservice.set('T12_BACKOFFICE');
    this.parameterType.set(this.defaultClassification());
    this.valueType.set('INTEGER');
    this.defaultValue.set('');
    this.minVal.set('');
    this.maxVal.set('');
    this.jsonRules.set('');
    this.touched.set(false);
  }

  protected onFormKeydown(event: Event): void {
    const target = event.target as HTMLElement | null;
    if (target?.tagName?.toLowerCase() === 'textarea') {
      return;
    }
    event.preventDefault();
    this.onSubmit();
  }

  protected focusFirstInvalid(): void {
    setTimeout(() => {
      const hostEl: HTMLElement = this.host.nativeElement;
      const invalid = hostEl.querySelector<HTMLElement>(
        '[aria-invalid="true"], input[aria-invalid="true"], select[aria-invalid="true"], textarea[aria-invalid="true"]',
      );
      invalid?.focus();
    }, 0);
  }
}
