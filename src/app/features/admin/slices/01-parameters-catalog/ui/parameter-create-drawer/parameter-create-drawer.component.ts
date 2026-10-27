import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericCombobox,
  GenericComboboxOption,
  GenericConfirmModal,
  GenericDataList,
  GenericDrawer,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericStepper,
  type GenericStep,
  GenericTextarea,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';

import {
  OWNER_MICROSERVICE_KEYS,
  PARAMETER_TYPE_KEYS,
  VALUE_TYPE_KEYS,
  type ParameterCapability,
  type ParameterClassification,
  type ParameterDefinitionRequest,
  type ParameterRejection,
  type ParameterValueType,
} from '../../data-access/parameter-definition-creation.models';
import { parseCatalogDefaultValue } from '../../data-access/catalog-default-value';
import {
  isNonNegativeInteger,
  isValidRegex,
  jsonListLength,
  matchesWholePattern,
} from '../../data-access/parameter-rules';
import { PARAMETER_CATALOG_HELP_TOPICS } from '../../help-topics';

const KEY_REGEX = /^[a-zA-Z0-9_.-]+$/;
const MANUAL_CAPABILITY = '__manual__';

function stringifyRuleValue(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
    ? String(value)
    : '';
}

function stringifyDefaultValue(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (typeof value === 'object' && value !== null) {
    return JSON.stringify(value, null, 2);
  }
  return '';
}

/**
 * Drawer form for creating a new dynamic parameter definition (HU18, S3-07).
 *
 * Accessible by keyboard through OverlayFocusDirective, powered by signals,
 * guided by GenericStepper, and composed strictly with @2026-p4-fe/ui GenericDrawer components.
 */
@Component({
  selector: 'app-parameter-create-drawer',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericCombobox,
    GenericConfirmModal,
    GenericDataList,
    GenericDrawer,
    GenericInput,
    GenericSelect,
    GenericSpinner,
    GenericStepper,
    GenericTextarea,
    GenericTitle,
    HelpHintComponent,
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

  /** Help beside the validation rules (HC-05). */
  protected readonly help = PARAMETER_CATALOG_HELP_TOPICS;

  readonly open = input.required<boolean>();
  readonly defaultClassification = input<ParameterClassification>('COURSE');
  readonly lockClassification = input<boolean>(false);
  readonly submitting = input<boolean>(false);
  readonly requestError = input<string | null>(null);
  readonly ownerMicroservice = model('T12_BACKOFFICE');
  readonly capabilities = input<readonly ParameterCapability[]>([]);
  readonly catalogVersion = input<number | null>(null);
  readonly rejectedCapabilities = input<readonly ParameterRejection[]>([]);
  readonly capabilitiesLoading = input(false);
  readonly capabilitiesFailed = input(false);

  readonly created = output<ParameterDefinitionRequest>();
  readonly cancelled = output<void>();
  readonly retryCapabilities = output<void>();

  readonly currentStep = signal<number>(0);

  private readonly drawer = viewChild.required(GenericDrawer);

  /** The "leave without saving?" question is open. */
  readonly confirmingDiscard = signal(false);

  readonly selectedCapabilityKey = signal<string>(MANUAL_CAPABILITY);

  readonly selectedCapability = computed<ParameterCapability | undefined>(() => {
    const key = this.selectedCapabilityKey();
    if (key === MANUAL_CAPABILITY) {
      return undefined;
    }
    return this.capabilities().find(
      capability =>
        capability.param_key === key &&
        capability.status === 'OFFERED' &&
        capability.parameter_type === this.defaultClassification(),
    );
  });

  readonly isManualMode = computed(() => this.selectedCapabilityKey() === MANUAL_CAPABILITY);
  readonly isCatalogMode = computed(() => !this.isManualMode());
  readonly isCapabilityLocked = computed(() => this.selectedCapability() !== undefined);

  readonly capabilityOptions = computed<GenericComboboxOption[]>(() => {
    this.i18n.lang();
    const caps = this.capabilities();
    const options: GenericComboboxOption[] = [
      {
        value: MANUAL_CAPABILITY,
        label: this.i18n.t('admin.backoffice.parameters.create.freeEntryOption'),
      },
    ];
    for (const cap of caps.filter(
      candidate =>
        candidate.status === 'OFFERED' && candidate.parameter_type === this.defaultClassification(),
    )) {
      options.push({
        value: cap.param_key,
        label: cap.name,
        description: cap.description ? `${cap.param_key} · ${cap.description}` : cap.param_key,
        badge:
          cap.readiness === 'PLANNED'
            ? this.i18n.t('admin.backoffice.parameters.create.plannedSuffix')
            : undefined,
      });
    }
    return options;
  });

  onOwnerMicroserviceChange(owner: string): void {
    if (owner === this.ownerMicroservice()) return;
    this.ownerMicroservice.set(owner);
    this.selectedCapabilityKey.set(MANUAL_CAPABILITY);
    this.resetManualFields();
  }

  onCapabilityChange(key: string): void {
    if (key === MANUAL_CAPABILITY) {
      if (this.isManualMode()) return;
      this.selectedCapabilityKey.set(key);
      this.resetManualFields();
      return;
    }
    const capability = this.capabilities().find(
      candidate =>
        candidate.param_key === key &&
        candidate.status === 'OFFERED' &&
        candidate.parameter_type === this.defaultClassification(),
    );
    if (!capability) return;
    this.selectedCapabilityKey.set(key);
    this.applyCapability(capability);
  }

  private applyCapability(capability: ParameterCapability): void {
    this.paramKey.set(capability.param_key);
    this.name.set(capability.name);
    this.description.set(capability.description ?? '');
    if (!this.lockClassification()) {
      this.parameterType.set(capability.parameter_type);
    }
    this.valueType.set(capability.value_type);

    this.minVal.set('');
    this.maxVal.set('');
    this.minLength.set('');
    this.maxLength.set('');
    this.pattern.set('');
    this.allowBlank.set(false);
    this.minItems.set('');
    this.maxItems.set('');
    this.jsonRules.set('');

    const rules = capability.validation_rules;
    if (rules) {
      if (capability.value_type === 'INTEGER' || capability.value_type === 'DECIMAL') {
        if (rules['min'] !== undefined) this.minVal.set(stringifyRuleValue(rules['min']));
        if (rules['max'] !== undefined) this.maxVal.set(stringifyRuleValue(rules['max']));
      } else if (capability.value_type === 'STRING') {
        if (rules['min_length'] !== undefined)
          this.minLength.set(stringifyRuleValue(rules['min_length']));
        if (rules['max_length'] !== undefined)
          this.maxLength.set(stringifyRuleValue(rules['max_length']));
        if (rules['pattern'] !== undefined) this.pattern.set(stringifyRuleValue(rules['pattern']));
        if (rules['allow_blank'] !== undefined) this.allowBlank.set(Boolean(rules['allow_blank']));
      } else if (capability.value_type === 'ARRAY') {
        if (rules['min_items'] !== undefined)
          this.minItems.set(stringifyRuleValue(rules['min_items']));
        if (rules['max_items'] !== undefined)
          this.maxItems.set(stringifyRuleValue(rules['max_items']));
      } else if (capability.value_type === 'OBJECT') {
        this.jsonRules.set(JSON.stringify(rules, null, 2));
      }
    }

    this.defaultValue.set(stringifyDefaultValue(capability.default_value));
    this.catalogBooleanValue.set(capability.default_value === true);
    this.touched.set(false);
  }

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
  readonly parameterType = linkedSignal(() => this.defaultClassification());
  readonly valueType = signal<ParameterValueType>('INTEGER');
  readonly defaultValue = signal('');
  readonly catalogBooleanValue = signal(false);
  readonly catalogAllowsBlank = computed(
    () => this.selectedCapability()?.validation_rules?.['allow_blank'] === true,
  );
  readonly catalogParsedDefault = computed(() => {
    const capability = this.selectedCapability();
    return capability
      ? parseCatalogDefaultValue(
          capability.value_type,
          this.defaultValue(),
          this.catalogBooleanValue(),
          capability.validation_rules,
        )
      : { value: undefined, errorKey: 'courses.parameters.dynamicValue.errors.required' };
  });
  readonly catalogDefaultError = computed(() => {
    const key = this.catalogParsedDefault().errorKey;
    return key ? this.i18n.t(key) : '';
  });
  readonly valueError = computed(() =>
    this.isCatalogMode() ? this.catalogDefaultError() : this.defaultValueError(),
  );
  readonly capabilityDetails = computed(() => {
    this.i18n.lang();
    const capability = this.selectedCapability();
    if (!capability) return [];
    const type = VALUE_TYPE_KEYS.find(option => option.value === capability.value_type);
    return [
      {
        label: this.i18n.t('admin.backoffice.parameters.create.keyLabel'),
        value: capability.param_key,
      },
      {
        label: this.i18n.t('admin.backoffice.parameters.create.nameLabel'),
        value: capability.name,
      },
      {
        label: this.i18n.t('admin.backoffice.parameters.create.descriptionLabel'),
        value:
          capability.description ??
          this.i18n.t('admin.backoffice.parameters.create.catalogNoDescription'),
        wide: true,
      },
      {
        label: this.i18n.t('admin.backoffice.parameters.create.paramTypeLabel'),
        value: this.i18n.t(
          capability.parameter_type === 'COURSE'
            ? 'admin.backoffice.parameters.create.paramTypes.course'
            : 'admin.backoffice.parameters.create.paramTypes.system',
        ),
      },
      {
        label: this.i18n.t('admin.backoffice.parameters.create.valueTypeLabel'),
        value: type ? this.i18n.t(type.labelKey) : capability.value_type,
      },
      {
        label: this.i18n.t('admin.backoffice.parameters.create.rulesTitle'),
        value: this.formatCapabilityRules(capability.validation_rules),
        wide: true,
      },
    ];
  });

  // Rules fields
  readonly minVal = signal('');
  readonly maxVal = signal('');
  readonly jsonRules = signal('');
  readonly minLength = signal('');
  readonly maxLength = signal('');
  readonly pattern = signal('');
  /** The pattern as it is validated and sent: the spaces around it are not part of it. */
  readonly trimmedPattern = computed(() => this.pattern().trim());
  readonly allowBlank = signal(false);
  readonly minItems = signal('');
  readonly maxItems = signal('');

  readonly touched = signal(false);

  /** Something was typed or picked in the three steps that closing the drawer would lose. */
  readonly hasUnsavedWork = computed(
    () =>
      this.currentStep() > 0 ||
      this.selectedCapabilityKey() !== MANUAL_CAPABILITY ||
      this.ownerMicroservice() !== 'T12_BACKOFFICE' ||
      this.parameterType() !== this.defaultClassification() ||
      this.valueType() !== 'INTEGER' ||
      this.allowBlank() ||
      this.catalogBooleanValue() ||
      [
        this.paramKey(),
        this.name(),
        this.description(),
        this.defaultValue(),
        this.minVal(),
        this.maxVal(),
        this.jsonRules(),
        this.minLength(),
        this.maxLength(),
        this.pattern(),
        this.minItems(),
        this.maxItems(),
      ].some(text => text.trim() !== ''),
  );

  // Field type helpers
  readonly isNumericType = computed(
    () => this.valueType() === 'INTEGER' || this.valueType() === 'DECIMAL',
  );

  readonly isStringType = computed(() => this.valueType() === 'STRING');

  readonly isArrayType = computed(() => this.valueType() === 'ARRAY');

  readonly isObjectType = computed(() => this.valueType() === 'OBJECT');

  /** OBJECT and ARRAY take their default value as JSON text. */
  readonly isJsonStructureType = computed(() => this.isObjectType() || this.isArrayType());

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

  readonly defaultValueHint = computed(() => {
    switch (this.valueType()) {
      case 'INTEGER':
        return this.i18n.t('admin.backoffice.parameters.create.defaultValueIntegerHint');
      case 'DECIMAL':
        return this.i18n.t('admin.backoffice.parameters.create.defaultValueDecimalHint');
      case 'STRING':
        return this.i18n.t('admin.backoffice.parameters.create.defaultValueStringHint');
      case 'ARRAY':
        return this.i18n.t('admin.backoffice.parameters.create.defaultValueArrayHint');
      case 'OBJECT':
        return this.i18n.t('admin.backoffice.parameters.create.defaultValueObjectHint');
      default:
        return this.i18n.t('admin.backoffice.parameters.create.defaultValueHint');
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
    if (!this.isNumericType()) {
      return '';
    }
    return this.rangeOrderError(
      this.minVal(),
      this.maxVal(),
      this.minValError() || this.maxValError(),
      'admin.backoffice.parameters.create.validation.numericRangeOrder',
    );
  });

  readonly jsonRulesError = computed(() => {
    if (!this.isObjectType()) {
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

  readonly minLengthError = computed(() => {
    if (!this.isStringType()) return '';
    return this.countError(this.minLength());
  });

  readonly maxLengthError = computed(() => {
    if (!this.isStringType()) return '';
    return this.countError(this.maxLength());
  });

  readonly lengthRangeError = computed(() => {
    if (!this.isStringType()) return '';
    return this.rangeOrderError(
      this.minLength(),
      this.maxLength(),
      this.minLengthError() || this.maxLengthError(),
      'admin.backoffice.parameters.create.validation.lengthRangeOrder',
    );
  });

  readonly patternError = computed(() => {
    if (!this.isStringType()) return '';
    const val = this.trimmedPattern();
    if (val === '' || isValidRegex(val)) return '';
    return this.i18n.t('admin.backoffice.parameters.create.validation.patternInvalid');
  });

  readonly minItemsError = computed(() => {
    if (!this.isArrayType()) return '';
    return this.countError(this.minItems());
  });

  readonly maxItemsError = computed(() => {
    if (!this.isArrayType()) return '';
    return this.countError(this.maxItems());
  });

  readonly itemsRangeError = computed(() => {
    if (!this.isArrayType()) return '';
    return this.rangeOrderError(
      this.minItems(),
      this.maxItems(),
      this.minItemsError() || this.maxItemsError(),
      'admin.backoffice.parameters.create.validation.itemsRangeOrder',
    );
  });

  readonly defaultValueError = computed(() => {
    const raw = this.defaultValue().trim();
    if (!raw && (!this.isStringType() || !this.allowBlank())) {
      return this.i18n.t('admin.backoffice.parameters.create.validation.defaultValueRequired');
    }

    switch (this.valueType()) {
      case 'INTEGER': {
        if (!/^-?\d+$/.test(raw) || !Number.isInteger(Number(raw))) {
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
        return this.stringDefaultError(raw);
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
          return this.arrayDefaultError(raw);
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

  readonly isStep0Valid = computed(() => {
    if (!this.ownerMicroservice()) return false;
    if (this.capabilitiesLoading() || this.capabilitiesFailed()) return false;
    if (this.isCatalogMode()) {
      return this.selectedCapability() !== undefined;
    }
    return true;
  });

  readonly isStep1Valid = computed(() => {
    if (this.isCatalogMode()) {
      return this.selectedCapability() !== undefined;
    }
    return (
      !this.keyError() &&
      !this.nameError() &&
      !this.minValError() &&
      !this.maxValError() &&
      !this.numericRangeError() &&
      !this.jsonRulesError() &&
      !this.minLengthError() &&
      !this.maxLengthError() &&
      !this.lengthRangeError() &&
      !this.patternError() &&
      !this.minItemsError() &&
      !this.maxItemsError() &&
      !this.itemsRangeError()
    );
  });

  readonly isStep2Valid = computed(() => {
    return this.isCatalogMode() ? !this.catalogDefaultError() : !this.defaultValueError();
  });

  readonly steps = computed<GenericStep[]>(() => {
    this.i18n.lang();
    return [
      {
        id: 'source',
        label: this.i18n.t('admin.backoffice.parameters.create.sourceStepTitle'),
        locked: false,
      },
      {
        id: 'details',
        label: this.i18n.t('admin.backoffice.parameters.create.detailsStepTitle'),
        locked: !this.isStep0Valid(),
      },
      {
        id: 'initial_value',
        label: this.i18n.t('admin.backoffice.parameters.create.initialValueStepTitle'),
        locked: !this.isStep0Valid() || !this.isStep1Valid(),
      },
    ];
  });

  readonly isValid = computed(() => {
    if (this.isCatalogMode()) {
      return this.selectedCapability() !== undefined && !this.catalogDefaultError();
    }
    return (
      !this.keyError() &&
      !this.nameError() &&
      !this.defaultValueError() &&
      !this.minValError() &&
      !this.maxValError() &&
      !this.numericRangeError() &&
      !this.jsonRulesError() &&
      !this.minLengthError() &&
      !this.maxLengthError() &&
      !this.lengthRangeError() &&
      !this.patternError() &&
      !this.minItemsError() &&
      !this.maxItemsError() &&
      !this.itemsRangeError()
    );
  });

  constructor() {
    effect(() => {
      if (this.open()) {
        untracked(() => this.resetForm());
      }
    });
  }

  onStepClick(event: { step: GenericStep; index: number }): void {
    if (event.step.locked) return;
    this.goToStep(event.index);
  }

  goToStep(index: number): void {
    if (index < 0 || index > 2) return;
    if (index >= 1 && !this.isStep0Valid()) {
      this.touched.set(true);
      return;
    }
    if (index >= 2 && !this.isStep1Valid()) {
      this.touched.set(true);
      this.focusFirstInvalid();
      return;
    }
    this.currentStep.set(index);
  }

  nextStep(): void {
    if (this.currentStep() === 0) {
      if (!this.isStep0Valid()) {
        this.touched.set(true);
        return;
      }
      this.currentStep.set(1);
    } else if (this.currentStep() === 1) {
      if (!this.isStep1Valid()) {
        this.touched.set(true);
        this.focusFirstInvalid();
        return;
      }
      this.currentStep.set(2);
    }
  }

  previousStep(): void {
    if (this.currentStep() > 0) {
      this.currentStep.set(this.currentStep() - 1);
    }
  }

  /**
   * Cancel, and the drawer's X, Esc and backdrop: closes, or asks first when that would lose what
   * was typed or picked in the three steps.
   */
  onCancel(): void {
    if (this.submitting()) {
      return;
    }
    if (this.hasUnsavedWork()) {
      this.confirmingDiscard.set(true);
      return;
    }
    this.discard();
  }

  /**
   * The kit drawer closes itself on its X, on Esc and on the backdrop. With work to lose it is
   * opened again at once, before it is drawn, and the question decides, as with Cancel.
   */
  protected onDismiss(): void {
    if (!this.submitting() && this.hasUnsavedWork()) {
      // TODO(ui-kit): needs a beforeClose hook; this reopen relies on the kit closing synchronously.
      this.drawer().open.set(true);
    }
    this.onCancel();
  }

  /** "Salir sin guardar": the form is dropped and the drawer closes. */
  discard(): void {
    this.confirmingDiscard.set(false);
    this.resetForm();
    this.cancelled.emit();
  }

  /** "Seguir editando": the drawer stays with everything that was typed. */
  keepEditing(): void {
    this.confirmingDiscard.set(false);
  }

  onSubmit(): void {
    this.touched.set(true);
    if (!this.isStep0Valid()) {
      this.currentStep.set(0);
      return;
    }
    if (!this.isStep1Valid()) {
      this.currentStep.set(1);
      this.focusFirstInvalid();
      return;
    }
    if (!this.isValid() || this.submitting()) {
      this.currentStep.set(2);
      this.focusFirstInvalid();
      return;
    }

    if (this.isCatalogMode()) {
      const capability = this.selectedCapability();
      if (!capability) return;
      this.created.emit({
        param_key: capability.param_key,
        name: capability.name,
        description: capability.description,
        owner_microservice: this.ownerMicroservice(),
        parameter_type: capability.parameter_type,
        value_type: capability.value_type,
        default_value: this.catalogParsedDefault().value,
        validation_rules: capability.validation_rules ?? null,
      });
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
    } else if (this.isStringType()) {
      validationRules = this.stringRules();
    } else if (this.isArrayType()) {
      validationRules = this.arrayRules();
    } else if (this.isObjectType()) {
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
    this.currentStep.set(0);
    this.selectedCapabilityKey.set(MANUAL_CAPABILITY);
    this.ownerMicroservice.set('T12_BACKOFFICE');
    this.resetManualFields();
  }

  private resetManualFields(): void {
    this.paramKey.set('');
    this.name.set('');
    this.description.set('');
    this.parameterType.set(this.defaultClassification());
    this.valueType.set('INTEGER');
    this.defaultValue.set('');
    this.catalogBooleanValue.set(false);
    this.minVal.set('');
    this.maxVal.set('');
    this.jsonRules.set('');
    this.minLength.set('');
    this.maxLength.set('');
    this.pattern.set('');
    this.allowBlank.set(false);
    this.minItems.set('');
    this.maxItems.set('');
    this.touched.set(false);
  }

  private formatCapabilityRules(rules: Record<string, unknown> | null | undefined): string {
    if (!rules || Object.keys(rules).length === 0) {
      return this.i18n.t('admin.backoffice.parameters.create.catalogNoRules');
    }
    const labels: Record<string, string> = {
      min: 'minLabel',
      max: 'maxLabel',
      min_length: 'minLengthLabel',
      max_length: 'maxLengthLabel',
      pattern: 'patternLabel',
      allow_blank: 'allowBlankLabel',
      min_items: 'minItemsLabel',
      max_items: 'maxItemsLabel',
      required_keys: 'catalogRequiredKeys',
      min_properties: 'catalogMinProperties',
      max_properties: 'catalogMaxProperties',
      value_min: 'catalogValueMin',
      value_max: 'catalogValueMax',
    };
    const parts: string[] = [];
    let additional = 0;
    for (const [key, value] of Object.entries(rules)) {
      const label = labels[key];
      if (!label) {
        additional += 1;
        continue;
      }
      const displayValue =
        typeof value === 'boolean'
          ? this.i18n.t(
              value
                ? 'admin.backoffice.parameters.create.catalogYes'
                : 'admin.backoffice.parameters.create.catalogNo',
            )
          : Array.isArray(value)
            ? value.join(', ')
            : String(value);
      parts.push(`${this.i18n.t(`admin.backoffice.parameters.create.${label}`)}: ${displayValue}`);
    }
    if (additional > 0) {
      parts.push(
        this.i18n.t('admin.backoffice.parameters.create.catalogAdditionalRules', {
          count: additional,
        }),
      );
    }
    return parts.join(' · ');
  }

  /** Rules of a STRING: only what the person filled in; blank text is refused by default. */
  private stringRules(): Record<string, unknown> | null {
    const rules: Record<string, unknown> = {};
    const min = this.minLength().trim();
    const max = this.maxLength().trim();
    if (min !== '') {
      rules['min_length'] = Number(min);
    }
    if (max !== '') {
      rules['max_length'] = Number(max);
    }
    const pattern = this.trimmedPattern();
    if (pattern !== '') {
      rules['pattern'] = pattern;
    }
    if (this.allowBlank()) {
      rules['allow_blank'] = true;
    }
    return Object.keys(rules).length > 0 ? rules : null;
  }

  /** Rules of an ARRAY: the minimum and maximum of elements. */
  private arrayRules(): Record<string, unknown> | null {
    const rules: Record<string, unknown> = {};
    const min = this.minItems().trim();
    const max = this.maxItems().trim();
    if (min !== '') {
      rules['min_items'] = Number(min);
    }
    if (max !== '') {
      rules['max_items'] = Number(max);
    }
    return Object.keys(rules).length > 0 ? rules : null;
  }

  /** Error of an optional count (a length or a number of elements); empty when it is valid. */
  private countError(raw: string): string {
    const value = raw.trim();
    if (value === '' || isNonNegativeInteger(value)) {
      return '';
    }
    return this.i18n.t('admin.backoffice.parameters.create.validation.nonNegativeInteger');
  }

  /** Error when the minimum is greater than the maximum; skipped while either one is invalid. */
  private rangeOrderError(minRaw: string, maxRaw: string, fieldError: string, key: string): string {
    const min = minRaw.trim();
    const max = maxRaw.trim();
    if (fieldError || min === '' || max === '' || Number(min) <= Number(max)) {
      return '';
    }
    return this.i18n.t(key);
  }

  /** Checks the default text of a STRING against the length and pattern rules above. */
  private stringDefaultError(raw: string): string {
    const min = this.minLength().trim();
    const max = this.maxLength().trim();
    if (isNonNegativeInteger(min) && raw.length < Number(min)) {
      return this.i18n.t('admin.backoffice.parameters.create.validation.defaultValueTooShort');
    }
    if (isNonNegativeInteger(max) && raw.length > Number(max)) {
      return this.i18n.t('admin.backoffice.parameters.create.validation.defaultValueTooLong');
    }
    const pattern = this.trimmedPattern();
    if (pattern !== '' && isValidRegex(pattern) && !matchesWholePattern(raw, pattern)) {
      return this.i18n.t(
        'admin.backoffice.parameters.create.validation.defaultValuePatternMismatch',
      );
    }
    return '';
  }

  /** Checks the number of elements of the default list of an ARRAY against the rules above. */
  private arrayDefaultError(raw: string): string {
    const size = jsonListLength(raw);
    const min = this.minItems().trim();
    const max = this.maxItems().trim();
    if (size === null) {
      return '';
    }
    if (isNonNegativeInteger(min) && size < Number(min)) {
      return this.i18n.t('admin.backoffice.parameters.create.validation.defaultValueTooFewItems');
    }
    if (isNonNegativeInteger(max) && size > Number(max)) {
      return this.i18n.t('admin.backoffice.parameters.create.validation.defaultValueTooManyItems');
    }
    return '';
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
