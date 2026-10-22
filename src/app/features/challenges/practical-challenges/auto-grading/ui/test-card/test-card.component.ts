import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericCard,
  GenericDropdown,
  GenericMenuItem,
  GenericIcon,
  GenericIconButton,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { CardErrors, countCardErrors } from '../../data-access/cards/card-validation';
import { TestCardMove, TestCardPatch } from '../../data-access/cards/cards.store-slice';
import {
  METHODS_CARD_TYPE_ID,
  SCORING_MODES,
  TestCard,
  TestCardVisibility,
} from '../../data-access/cards/test-card.model';
import { AUTO_GRADING_HELP_TOPICS } from '../../help-topics';
import {
  countClassMethodsErrors,
  validateClassMethods,
} from '../../data-access/test-tree/class-methods-validation';
import { TestClass, TestTreeStatus } from '../../data-access/test-tree/test-tree.models';
import {
  CardServerErrorField,
  ServerFieldError,
} from '../../data-access/validation/grading-validation.models';
import { serverErrorsText } from '../../data-access/validation/server-error-text';
import { ClassMethodsSelectorComponent } from '../class-methods-selector/class-methods-selector.component';
import { ValidationErrorsComponent } from '../validation-errors/validation-errors.component';
import { VisibilitySelectorComponent } from '../visibility-selector/visibility-selector.component';

/** i18n key (under `autoGrading.cards.errors`) of each local field error. */
const ERROR_KEYS: {
  readonly [Field in keyof CardErrors]-?: Readonly<Record<NonNullable<CardErrors[Field]>, string>>;
} = {
  name: { required: 'nameRequired' },
  id: {
    required: 'idRequired',
    tooLong: 'idTooLong',
    format: 'idFormat',
    trailingDot: 'idTrailingDot',
    duplicate: 'idDuplicate',
  },
  points: { required: 'pointsRequired', notInteger: 'pointsNotInteger', min: 'pointsMin' },
  scoring: { required: 'scoringRequired', invalid: 'scoringInvalid' },
  typeId: { unavailable: 'typeUnavailable' },
};

/**
 * Presentational test card of the auto-grading form (HU-8.3-T5): header with position, name, type,
 * points and error count; the fields with their local errors; and the card actions. It only emits:
 * the container applies every change to the store.
 */
@Component({
  selector: 'app-test-card',
  standalone: true,
  imports: [
    ClassMethodsSelectorComponent,
    GenericBadge,
    GenericCard,
    GenericDropdown,
    GenericIcon,
    GenericIconButton,
    GenericInput,
    GenericSelect,
    GenericTitle,
    HelpHintComponent,
    TPipe,
    ValidationErrorsComponent,
    VisibilitySelectorComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './test-card.component.html',
  styleUrl: './test-card.component.css',
})
export class TestCardComponent {
  private readonly i18n = inject(I18nPort);
  protected readonly help = AUTO_GRADING_HELP_TOPICS;

  readonly card = input.required<TestCard>();
  /** 1-based position of the card in the list. */
  readonly position = input(1);
  readonly total = input(1);
  /** Label of the card type in the selected profile. */
  readonly typeLabel = input('');
  readonly errors = input<CardErrors>({});
  readonly canDuplicate = input(true);
  readonly treeStatus = input<TestTreeStatus>('manual');
  readonly classes = input<readonly TestClass[]>([]);
  /** Sandbox validation errors of this card (HU-8.3-T9). */
  readonly serverErrors = input<readonly ServerFieldError[]>([]);
  readonly allTouched = input(false);

  private readonly touchedFields = signal<Set<string>>(new Set());

  markTouched(field: string): void {
    this.touchedFields.update(s => new Set(s).add(field));
  }

  isTouched(field: string): boolean {
    return this.allTouched() || this.touchedFields().has(field);
  }

  readonly patch = output<TestCardPatch>();
  readonly move = output<TestCardMove>();
  readonly duplicate = output<void>();
  readonly remove = output<void>();
  readonly toggleCollapsed = output<void>();
  /** What the student sees of the suite (HU-8.4-T3); the container stores it with `setVisibility`. */
  readonly visibilityChange = output<TestCardVisibility>();

  readonly bodyId = computed(() => `test-card-${this.card().uid}-body`);
  readonly titleId = computed(() => `test-card-${this.card().uid}-title`);
  readonly moveUpId = computed(() => `test-card-${this.card().uid}-move-up`);
  readonly moveDownId = computed(() => `test-card-${this.card().uid}-move-down`);

  readonly selectsMethods = computed(() => this.card().typeId === METHODS_CARD_TYPE_ID);

  private readonly classMethodsErrors = computed(() =>
    validateClassMethods(this.card(), { status: this.treeStatus(), classes: this.classes() }),
  );

  /** Fields whose local error hides the Sandbox one: the local error is the one shown. */
  private readonly localErrorFields = computed(() => {
    const errors = this.errors();
    const classMethods = this.classMethodsErrors();
    const fields = new Set<CardServerErrorField>();
    for (const field of ['name', 'id', 'points', 'scoring'] as const) {
      if (errors[field]) {
        fields.add(field);
      }
    }
    if (classMethods.className) {
      fields.add('classes');
    }
    if (classMethods.methods.length > 0) {
      fields.add('methods');
    }
    return fields;
  });

  /** Sandbox errors that are shown: the ones of a field with a local error are left out. */
  private readonly shownServerErrors = computed(() =>
    this.serverErrors().filter(
      error => error.target.kind !== 'card' || !this.localErrorFields().has(error.target.field),
    ),
  );

  /** Sandbox errors of the whole card or of its selection, shown above the fields. */
  readonly cardServerErrors = computed(() =>
    this.shownServerErrors().filter(
      error =>
        error.target.kind === 'card' &&
        (error.target.field === 'card' || error.target.field === 'select'),
    ),
  );

  readonly errorCount = computed(
    () =>
      countCardErrors(this.errors()) +
      countClassMethodsErrors(this.classMethodsErrors()) +
      this.shownServerErrors().length,
  );

  readonly header = computed(() => {
    this.i18n.lang();
    return this.i18n.t('autoGrading.cards.header', {
      i: this.position(),
      n: this.total(),
      name: this.card().name,
    });
  });

  readonly typeText = computed(() => {
    this.i18n.lang();
    return this.errors().typeId
      ? this.i18n.t('autoGrading.cards.typeUnavailable')
      : this.typeLabel();
  });

  readonly pointsText = computed(() => {
    this.i18n.lang();
    const points = this.card().points;
    return points === null
      ? this.i18n.t('autoGrading.cards.pointsUnset')
      : this.i18n.t('autoGrading.cards.points', { n: points });
  });

  /** Chosen visibility as text for the collapsed header; empty for the default `tests`. */
  readonly visibilitySummary = computed(() => {
    this.i18n.lang();
    const visibility = this.card().visibility;
    return visibility === 'tests' ? '' : this.i18n.t(`grading.visibility.summary.${visibility}`);
  });

  readonly errorCountText = computed(() => {
    this.i18n.lang();
    return this.errorCount() === 1
      ? this.i18n.t('autoGrading.cards.errorCountOne')
      : this.i18n.t('autoGrading.cards.errorCount', { n: this.errorCount() });
  });

  readonly nameError = computed(() => {
    const error = this.errors().name;
    if (error === 'required' && !this.isTouched('name')) {
      return '';
    }
    return this.errorText(ERROR_KEYS.name, error) || this.serverText('name');
  });
  readonly idError = computed(() => {
    const error = this.errors().id;
    if (error === 'required' && !this.isTouched('id')) {
      return '';
    }
    return this.errorText(ERROR_KEYS.id, error) || this.serverText('id');
  });
  readonly pointsError = computed(() => {
    const error = this.errors().points;
    if (error === 'required' && !this.isTouched('points')) {
      return '';
    }
    return this.errorText(ERROR_KEYS.points, error) || this.serverText('points');
  });
  readonly scoringError = computed(() => {
    const error = this.errors().scoring;
    if (error === 'required' && !this.isTouched('scoring')) {
      return '';
    }
    return this.errorText(ERROR_KEYS.scoring, error) || this.serverText('scoring');
  });
  /** Sandbox error texts of the class and methods selector; it shows its local errors first. */
  readonly classServerError = computed(() => this.serverText('classes'));
  readonly methodsServerError = computed(() => this.serverText('methods'));
  readonly visibilityServerError = computed(() => this.serverText('visibility'));

  readonly pointsValue = computed(() => {
    const points = this.card().points;
    return points === null ? '' : String(points);
  });

  readonly scoringOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return SCORING_MODES.map(mode => ({
      value: mode,
      label: this.i18n.t(`autoGrading.cards.scoring.${mode}`),
    }));
  });

  readonly menuItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    return [
      {
        id: 'duplicate',
        label: this.i18n.t('autoGrading.cards.actions.duplicate'),
        disabled: !this.canDuplicate(),
      },
      { id: 'remove', label: this.i18n.t('autoGrading.cards.actions.remove'), danger: true },
    ];
  });

  onNameChange(name: string): void {
    this.markTouched('name');
    this.patch.emit({ name });
  }

  onIdChange(id: string): void {
    this.markTouched('id');
    this.patch.emit({ id });
  }

  /**
   * Emits the typed points: empty is `null`; decimals are kept so validation can reject them.
   * @param value raw text of the points field
   */
  onPointsChange(value: string): void {
    this.markTouched('points');
    const points = value.trim() === '' ? null : Number(value);
    this.patch.emit({ points: points === null || Number.isNaN(points) ? null : points });
  }

  /**
   * Emits the chosen scoring mode.
   * @param value selected option value
   */
  onScoringChange(value: string): void {
    this.markTouched('scoring');
    const scoring = SCORING_MODES.find(mode => mode === value);
    if (scoring) {
      this.patch.emit({ scoring });
    }
  }

  /**
   * Runs the action picked in the card menu.
   * @param item picked menu item
   */
  onMenuSelect(item: GenericMenuItem): void {
    if (item.id === 'duplicate') {
      this.duplicate.emit();
    } else if (item.id === 'remove') {
      this.remove.emit();
    }
  }

  private errorText<Code extends string>(
    keys: Readonly<Record<Code, string>>,
    code?: Code,
  ): string {
    this.i18n.lang();
    return code ? this.i18n.t(`autoGrading.cards.errors.${keys[code]}`) : '';
  }

  private serverText(field: CardServerErrorField): string {
    this.i18n.lang();
    return serverErrorsText(
      this.i18n,
      this.serverErrors().filter(
        error => error.target.kind === 'card' && error.target.field === field,
      ),
    );
  }
}
