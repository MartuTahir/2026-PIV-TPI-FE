import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericCodeBlock,
  GenericDrawer,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../../core/i18n';

import {
  RUBRIC_COMMON_STYLE_CHECKS,
  RUBRIC_STYLE_CHECKS,
  RubricStyleCheck,
} from '../../data-access/rubric-authoring.models';

/** A block of criteria of the popup: the usual ones and the optional ones. */
interface StyleGroup {
  /** Key of the group in the dictionary: `rubricAuthoring.style.groups.<id>`. */
  readonly id: 'common' | 'optional';
  readonly checks: readonly RubricStyleCheck[];
}

/**
 * Right drawer that explains what the Style dimension evaluates and lets the professor
 * choose which criteria apply. The criteria come in two groups (the usual ones
 * and the optional ones) with a checkbox each. The title, description, points
 * and the bad and good example of every criterion are read from the dictionary
 * by its id, because the backend only sends ids.
 *
 * The choice is a draft of the popup: Apply hands it to the page and Cancel
 * throws it away. With the criteria fixed (a preset) it is read-only and only
 * shows what the scheme uses. While the Style dimension weighs something at
 * least one criterion is required.
 *
 * Presentational: it holds no state of the rubric. It is a configuration form, so it opens as a
 * drawer (overlays rule: forms go to a page or a drawer) and keeps the rubric in sight.
 */
@Component({
  selector: 'app-rubric-style-dialog',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericCodeBlock,
    GenericDrawer,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './rubric-style-dialog.component.html',
  styleUrl: './rubric-style-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RubricStyleDialogComponent {
  /** Whether the popup is open. */
  readonly open = input(false);
  /** Criteria that are active in the page. */
  readonly selected = input.required<readonly RubricStyleCheck[]>();
  /** The criteria cannot be changed (the scheme is a preset). */
  readonly readOnly = input(false);
  /** Weight of the Style dimension, in percent: with weight at least one criterion is required. */
  readonly styleWeight = input(0);

  /** The professor applied a new choice. */
  readonly applied = output<readonly RubricStyleCheck[]>();
  /** The popup has to close (Apply, Cancel, Escape or the close button). */
  readonly closed = output<void>();

  readonly available = input<readonly RubricStyleCheck[]>(RUBRIC_STYLE_CHECKS);
  readonly defaults = input<readonly RubricStyleCheck[]>(RUBRIC_COMMON_STYLE_CHECKS);
  readonly groups = computed<readonly StyleGroup[]>(() => [
    { id: 'common', checks: this.available().filter(check => this.defaults().includes(check)) },
    { id: 'optional', checks: this.available().filter(check => !this.defaults().includes(check)) },
  ]);

  /**
   * The choice being edited. It starts over from the page every time the popup opens, not when
   * the page hands a new array while it is open: that would drop the boxes not applied yet.
   */
  readonly draft = linkedSignal<boolean, readonly RubricStyleCheck[]>({
    source: this.open,
    computation: () => untracked(this.selected),
  });

  /** Nothing is chosen but Style still weighs something. */
  readonly blocked = computed(
    () => !this.readOnly() && this.styleWeight() > 0 && this.draft().length === 0,
  );

  isActive(check: RubricStyleCheck): boolean {
    return this.draft().includes(check);
  }

  /**
   * Turns a criterion on or off in the draft, keeping the catalog order.
   * @param check the criterion
   * @param enabled whether it applies
   */
  toggle(check: RubricStyleCheck, enabled: boolean): void {
    if (this.readOnly() || enabled === this.isActive(check)) return;
    this.draft.update(current => {
      const active = new Set(current);
      if (enabled) active.add(check);
      else active.delete(check);
      return this.available().filter(item => active.has(item));
    });
  }

  apply(): void {
    if (this.readOnly() || this.blocked()) return;
    const next = this.draft();
    const current = this.selected();
    if (next.length !== current.length || next.some((check, index) => check !== current[index])) {
      this.applied.emit(next);
    }
    this.closed.emit();
  }

  onOpenChange(open: boolean): void {
    if (!open) this.closed.emit();
  }
}
