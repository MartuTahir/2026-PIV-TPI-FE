import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericCallout, GenericCheckbox, GenericCodeBlock } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

import {
  RUBRIC_COMMON_STYLE_CHECKS,
  RUBRIC_STYLE_CHECKS,
  RubricStyleCheck,
} from '../../data-access/rubric-authoring.models';

/** A block of criteria: the usual ones and the optional ones. */
interface StyleGroup {
  /** Key of the group in the dictionary: `rubricAuthoring.style.groups.<id>`. */
  readonly id: 'common' | 'optional';
  readonly checks: readonly RubricStyleCheck[];
}

/**
 * The criteria the Style dimension evaluates, listed in place so the professor chooses them
 * without leaving the panel. They come in two groups (the usual ones and the optional ones) with a
 * checkbox each. The title, description, points and the bad and good example of every criterion
 * are read from the dictionary by its id, because the backend only sends ids. While Style weighs
 * something at least one criterion is required.
 *
 * Presentational: it holds no state of the rubric; every change hands the whole choice back.
 */
@Component({
  selector: 'app-rubric-style-criteria',
  imports: [GenericCallout, GenericCheckbox, GenericCodeBlock, TPipe],
  templateUrl: './rubric-style-criteria.component.html',
  styleUrl: './rubric-style-criteria.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RubricStyleCriteriaComponent {
  /** Criteria that are active. */
  readonly selected = input.required<readonly RubricStyleCheck[]>();
  readonly available = input<readonly RubricStyleCheck[]>(RUBRIC_STYLE_CHECKS);
  readonly defaults = input<readonly RubricStyleCheck[]>(RUBRIC_COMMON_STYLE_CHECKS);
  /** Weight of the Style dimension, in percent: with weight at least one criterion is required. */
  readonly styleWeight = input(0);
  /** Locks the boxes while a save is in flight. */
  readonly disabled = input(false);

  /** The whole choice after a criterion was turned on or off, in catalog order. */
  readonly selectedChange = output<readonly RubricStyleCheck[]>();

  readonly groups = computed<readonly StyleGroup[]>(() => [
    { id: 'common', checks: this.available().filter(check => this.defaults().includes(check)) },
    { id: 'optional', checks: this.available().filter(check => !this.defaults().includes(check)) },
  ]);

  /** Nothing is chosen but Style still weighs something. */
  readonly blocked = computed(() => this.styleWeight() > 0 && this.selected().length === 0);

  isActive(check: RubricStyleCheck): boolean {
    return this.selected().includes(check);
  }

  /**
   * Turns a criterion on or off, keeping the catalog order.
   * @param check the criterion
   * @param enabled whether it applies
   */
  toggle(check: RubricStyleCheck, enabled: boolean): void {
    if (this.disabled() || enabled === this.isActive(check)) return;
    const active = new Set(this.selected());
    if (enabled) active.add(check);
    else active.delete(check);
    this.selectedChange.emit(this.available().filter(item => active.has(item)));
  }
}
