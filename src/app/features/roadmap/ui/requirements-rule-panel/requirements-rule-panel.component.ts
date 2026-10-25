import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericIcon,
  GenericSegmented,
  type GenericSegmentedOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type { PrerequisiteMode } from '../../data-access/roadmap/roadmap.models';

/** One element of the rule: a node, or a whole unit the student has to complete first. */
export interface RequirementsRuleRow {
  readonly id: string;
  readonly name: string;
  readonly kind: 'node' | 'unit';
  /** Unit the node lives in, printed under its name; empty for a unit. */
  readonly unitName?: string;
}

/**
 * The rule of a node or a unit, painted the way the prerequisites picker paints it: one list of
 * what the student has to complete, the all / any choice when it means something, and the way into
 * the groups. It only paints and reports: the caller owns the rule and decides when to save it.
 * It is read in the selected node's fold and, with `editing`, it is the panel that builds the rule
 * the multi-selection on the map is picking.
 */
@Component({
  selector: 'app-requirements-rule-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericBadge, GenericButton, GenericIcon, GenericSegmented, TPipe],
  styleUrl: './requirements-rule-panel.component.css',
  template: `
    <section
      class="block"
      [attr.aria-label]="
        (editing() ? 'requirementsPicker.editingTitle' : 'requirementsPicker.sideTitle') | t
      "
    >
      <div class="rule-head">
        <p class="block-title">
          {{ (editing() ? 'requirementsPicker.editingLead' : 'requirementsPicker.ruleLead') | t }}
        </p>
        @if (rows().length > 0) {
          <generic-badge size="sm" tone="neutral">
            {{ (mode() === 'OR' ? 'requirementsPicker.opOr' : 'requirementsPicker.opAnd') | t }}
          </generic-badge>
        }
      </div>

      @if (rows().length === 0) {
        <p class="hint">
          {{
            (editing() ? 'requirementsPicker.editingEmpty' : 'requirementsPicker.pickedEmpty') | t
          }}
        </p>
      } @else {
        <ul class="picked-list">
          @for (row of rows(); track row.id; let position = $index) {
            <li class="picked-row">
              @if (editing()) {
                <span class="picked-order" aria-hidden="true">{{ position + 1 }}</span>
              }
              <span class="picked-text">
                <generic-badge size="sm" [tone]="row.kind === 'node' ? 'neutral' : 'primary'">
                  {{
                    (row.kind === 'node'
                      ? 'requirementsPicker.kindNode'
                      : 'requirementsPicker.kindUnit'
                    ) | t
                  }}
                </generic-badge>
                <span class="picked-name">{{ row.name }}</span>
                @if (row.unitName) {
                  <span class="picked-unit">{{ row.unitName }}</span>
                }
              </span>
              <generic-button
                iconOnly
                variant="quiet"
                size="sm"
                [ariaLabel]="'requirementsPicker.removeAria' | t: { name: row.name }"
                (click)="remove.emit(row.id)"
              >
                <generic-icon name="close" [size]="16" />
              </generic-button>
            </li>
          }
        </ul>

        @if (showsMode()) {
          <generic-segmented
            [label]="'requirementsPicker.opLabel' | t"
            [options]="modeOptions()"
            [value]="mode()"
            (valueChange)="onModeChange($event)"
          />
        }
      }

      <!-- The caller owns the label and when it may be pressed: the folded panel shows no action. -->
      @if (submitLabel()) {
        <generic-button
          variant="primary"
          size="sm"
          class="submit"
          [disabled]="submitDisabled()"
          (click)="submitRule.emit()"
        >
          {{ submitLabel() }}
        </generic-button>
      }
    </section>
  `,
})
export class RequirementsRulePanelComponent {
  private readonly i18n = inject(I18nPort);

  readonly rows = input.required<readonly RequirementsRuleRow[]>();
  readonly mode = input<PrerequisiteMode>('AND');
  /**
   * The rule is being built on the map instead of being read in a fold: the panel then numbers
   * the chosen elements and shows the action that saves the rule. Default off, so the folded use
   * keeps its own texts and no action.
   */
  readonly editing = input(false);
  /** Text of the action that saves the rule; empty (the default) hides it. */
  readonly submitLabel = input('');
  readonly submitDisabled = input(false);

  readonly remove = output<string>();
  readonly modeChange = output<PrerequisiteMode>();
  readonly submitRule = output<void>();

  readonly modeOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'AND', label: this.i18n.t('requirementsPicker.opAnd') },
      { value: 'OR', label: this.i18n.t('requirementsPicker.opOr') },
    ];
  });

  /** All / any only means something with two or more elements at the root. */
  readonly showsMode = computed(() => this.rows().length > 1);

  onModeChange(value: string): void {
    this.modeChange.emit(value === 'OR' ? 'OR' : 'AND');
  }
}
