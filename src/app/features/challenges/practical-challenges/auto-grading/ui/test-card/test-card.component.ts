import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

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
import { CardErrors, countCardErrors } from '../../data-access/cards/card-validation';
import { TestCardMove, TestCardPatch } from '../../data-access/cards/cards.store-slice';
import {
  METHODS_CARD_TYPE_ID,
  SCORING_MODES,
  TestCard,
} from '../../data-access/cards/test-card.model';
import {
  countClassMethodsErrors,
  validateClassMethods,
} from '../../data-access/test-tree/class-methods-validation';
import { TestClass, TestTreeStatus } from '../../data-access/test-tree/test-tree.models';
import { ClassMethodsSelectorComponent } from '../class-methods-selector/class-methods-selector.component';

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
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './test-card.component.html',
  styleUrl: './test-card.component.css',
})
export class TestCardComponent {
  private readonly i18n = inject(I18nPort);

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

  readonly patch = output<TestCardPatch>();
  readonly move = output<TestCardMove>();
  readonly duplicate = output<void>();
  readonly remove = output<void>();
  readonly toggleCollapsed = output<void>();

  readonly bodyId = computed(() => `test-card-${this.card().uid}-body`);
  readonly titleId = computed(() => `test-card-${this.card().uid}-title`);
  readonly moveUpId = computed(() => `test-card-${this.card().uid}-move-up`);
  readonly moveDownId = computed(() => `test-card-${this.card().uid}-move-down`);

  readonly selectsMethods = computed(() => this.card().typeId === METHODS_CARD_TYPE_ID);

  readonly errorCount = computed(
    () =>
      countCardErrors(this.errors()) +
      countClassMethodsErrors(
        validateClassMethods(this.card(), { status: this.treeStatus(), classes: this.classes() }),
      ),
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

  readonly errorCountText = computed(() => {
    this.i18n.lang();
    return this.errorCount() === 1
      ? this.i18n.t('autoGrading.cards.errorCountOne')
      : this.i18n.t('autoGrading.cards.errorCount', { n: this.errorCount() });
  });

  readonly nameError = computed(() => this.errorText(ERROR_KEYS.name, this.errors().name));
  readonly idError = computed(() => this.errorText(ERROR_KEYS.id, this.errors().id));
  readonly pointsError = computed(() => this.errorText(ERROR_KEYS.points, this.errors().points));
  readonly scoringError = computed(() => this.errorText(ERROR_KEYS.scoring, this.errors().scoring));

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

  /**
   * Emits the typed points: empty is `null`; decimals are kept so validation can reject them.
   * @param value raw text of the points field
   */
  onPointsChange(value: string): void {
    const points = value.trim() === '' ? null : Number(value);
    this.patch.emit({ points: points === null || Number.isNaN(points) ? null : points });
  }

  /**
   * Emits the chosen scoring mode.
   * @param value selected option value
   */
  onScoringChange(value: string): void {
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
}
