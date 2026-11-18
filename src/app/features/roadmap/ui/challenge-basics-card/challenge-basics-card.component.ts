import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  booleanAttribute,
  computed,
  inject,
  input,
  model,
  output,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericInput,
  GenericOptionCards,
  GenericSectionCard,
  GenericTextarea,
  type GenericOptionCard,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type { IconKey } from '../../data-access/roadmap/roadmap.models';
import { Icon3dComponent } from '../icon-3d/icon-3d.component';

/** Challenge kind selected in step 1 of the creation wizard, or empty while unselected. */
export type ChallengeBasicsType = 'THEORETICAL' | 'PRACTICAL' | '';

let nextCardInstanceId = 0;

/**
 * Step 1 card of the challenge creation wizard: collects title, theoretical/practical type,
 * optional prompt instructions, and roadmap icon preview with triggers to pick an existing
 * challenge or change the icon.
 */
@Component({
  selector: 'app-challenge-basics-card',
  imports: [
    GenericButton,
    GenericInput,
    GenericOptionCards,
    GenericSectionCard,
    GenericTextarea,
    TPipe,
    Icon3dComponent,
  ],
  templateUrl: './challenge-basics-card.component.html',
  styleUrl: './challenge-basics-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeBasicsCardComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly uid = `challenge-basics-card-${++nextCardInstanceId}`;

  private readonly titleInput = viewChild<GenericInput>('titleInput');

  readonly headingLevel = input<2 | 3 | 4 | 5 | 6>(3);
  readonly title = model('');
  readonly titleError = input('');
  readonly type = model<ChallengeBasicsType>('');
  readonly typeError = input('');
  readonly typeLocked = input(false, { transform: booleanAttribute });
  readonly description = model('');
  readonly descriptionError = input('');
  readonly iconKey = input<IconKey>('generic_star');
  readonly iconLabel = input('');
  readonly isDefaultIcon = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });

  readonly useExisting = output<void>();
  readonly changeIcon = output<void>();

  protected readonly typeLabelId = `${this.uid}-type-label`;
  protected readonly typeErrorId = `${this.uid}-type-error`;
  protected readonly iconLabelId = `${this.uid}-icon-label`;

  protected readonly typeOptions = computed<GenericOptionCard[]>(() => {
    this.i18n.lang();
    return [
      {
        value: 'THEORETICAL',
        title: this.i18n.t('challengeNodeCreate.basics.theoreticalTitle'),
        description: this.i18n.t('challengeNodeCreate.basics.theoreticalDescription'),
        icon: 'quiz',
      },
      {
        value: 'PRACTICAL',
        title: this.i18n.t('challengeNodeCreate.basics.practicalTitle'),
        description: this.i18n.t('challengeNodeCreate.basics.practicalDescription'),
        icon: 'edit',
      },
    ];
  });

  /**
   * Moves focus to the first invalid required control after a failed step advance:
   * the title input when `titleError()` is set, otherwise the first type option card
   * when `typeError()` is set.
   */
  focusFirstInvalid(): void {
    if (this.titleError()) {
      this.titleInput()?.focus();
      return;
    }
    if (this.typeError()) {
      this.host.nativeElement
        .querySelector<HTMLElement>(
          'generic-option-cards input[type="radio"], generic-option-cards [role="radio"]',
        )
        ?.focus();
    }
  }

  protected onTypeChange(value: string | undefined): void {
    if (this.disabled() || this.typeLocked()) return;
    if (value === 'THEORETICAL' || value === 'PRACTICAL') {
      this.type.set(value);
    } else if (!value) {
      this.type.set('');
    }
  }
}
