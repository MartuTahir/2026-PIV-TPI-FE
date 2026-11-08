import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericSelect,
  GenericSkeleton,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { PersonalKeyRow } from '../../data-access/personal-key-row.models';

/**
 * One use of a teacher's personal key in a course (the tutor, or the theory generator): what it
 * runs with now, the model of one of their keys to turn on, and how to go back to the platform.
 * It lives in the drawer of the function's card.
 */
@Component({
  selector: 'app-personal-key-use',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericSelect,
    GenericSkeleton,
    HelpHintComponent,
    TPipe,
  ],
  templateUrl: './personal-key-use.component.html',
  styleUrl: './personal-key-use.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonalKeyUseComponent {
  readonly row = input.required<PersonalKeyRow>();
  /** Chat models of the teacher's keys, the ones recommended for this use first. */
  readonly options = input<GenericSelectOption[]>([]);
  /** The model picked in the selector (a selector value), or empty. */
  readonly picked = input('');
  /** The model of my key the use runs with today (a selector value), or empty. */
  readonly current = input('');
  /** The teacher has at least one personal key. */
  readonly hasKeys = input(false);
  /** True when the personal keys could not be loaded. */
  readonly keysFailed = input(false);
  readonly busy = input(false);
  /** Translation key of what to say when none of the teacher's models can be turned on. */
  readonly noModelsKey = input('courses.aiSettings.personal.noModels');
  /** The model the platform runs for this use, readable; empty when it is not known here. */
  readonly platformModel = input('');
  /** Models the course runs when this key fails, in order (principal first); empty hides it. */
  readonly fallback = input<readonly string[]>([]);

  /** The models of this use are still being worked out: do not say there are none yet. */
  readonly modelsPending = input(false);

  readonly pick = output<string>();
  readonly activate = output<void>();
  readonly deactivate = output<void>();
  readonly probe = output<void>();
  readonly retryKeys = output<void>();

  /** My key is cut by the platform: "Probar" tries it for real and reopens it. */
  readonly suspended = computed(
    () => this.row().state === 'mine' && this.row().activation?.status === 'SUSPENDED',
  );
  /** My key is the one answering right now (not cut or missing its model). */
  readonly mineLive = computed(
    () =>
      this.row().state === 'mine' &&
      (!this.row().activation || this.row().activation?.status === 'ACTIVE'),
  );
  readonly hasModels = computed(() => this.options().length > 0);

  /** The button that turns my key on, or changes its model, is on screen. */
  readonly showApply = computed(() => this.hasKeys() && this.hasModels() && !this.unchanged());

  /** My key already runs with the picked model: turning it on again would only reload it. */
  readonly unchanged = computed(
    () => this.mineLive() && this.picked() !== '' && this.picked() === this.current(),
  );
}
