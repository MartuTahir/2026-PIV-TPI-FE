import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericCheckbox } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  isRequirementSelectable,
  requirementBlockReason,
  type RequirementBlockReason,
  type RequirementItem,
  type RequirementTarget,
  type RequirementUnit,
} from '../../domain/requirement-picker';

/** What a click on a target asks the page to do. */
export interface RequirementPick {
  readonly id: string;
  readonly name: string;
  /** State the target should have after the pick. */
  readonly selected: boolean;
  /** Ctrl/Cmd+click: it only adds, never removes what was already marked. */
  readonly additive?: boolean;
}

/**
 * Canvas of the requirements picker: one card per unit, with a check box for the whole unit and,
 * indented below it, one for each of its nodes. Each box marks or unmarks only its own element,
 * so several can be marked without any modifier key. It draws and reports changes only; the rule
 * belongs to the page.
 *
 * The boxes are the kit's `GenericCheckbox`: keyboard, focus and the checked state come from it. A
 * target that cannot be picked (the owner itself, its own unit, an optional node, a cycle) is a
 * disabled box with the reason as its description, so the reason is read with the name and the box
 * can never be ticked.
 */
@Component({
  selector: 'app-requirements-canvas',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericCheckbox, TPipe],
  template: `
    <div class="canvas" role="group" [attr.aria-label]="'requirementsPicker.canvas.label' | t">
      @for (unit of units(); track unit.id) {
        <section class="unit" [attr.aria-label]="unit.name">
          <!-- The whole unit is one choice of its own: it leads the card. -->
          <div class="unit-row">
            <generic-checkbox
              class="unit-check"
              [label]="unit.name"
              [description]="unitDescription(unit)"
              [disabled]="isBlocked(unit)"
              [checked]="isPicked(unit)"
              (checkedChange)="onChecked(unit, $event)"
            />
          </div>

          @if (unit.items.length > 0) {
            <!-- The nodes hang from the unit: indented, each a separate choice. -->
            <div class="nodes" role="group" [attr.aria-label]="nodesLabel(unit)">
              @for (item of unit.items; track item.id) {
                <generic-checkbox
                  [label]="item.name"
                  [description]="itemNote(item)"
                  [disabled]="isBlocked(item)"
                  [checked]="isPicked(item)"
                  (checkedChange)="onChecked(item, $event)"
                />
              }
            </div>
          }
        </section>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .canvas {
      display: grid;
      gap: var(--space-3);
      min-width: 0;
    }
    /* One card per unit: the unit on top, its nodes inside, so the hierarchy reads at a glance. */
    .unit {
      display: grid;
      gap: var(--space-3);
      min-width: 0;
      padding: var(--space-3);
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-card);
      background: var(--tpi-surface);
    }
    .unit-row {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      min-width: 0;
    }
    .unit-check {
      min-width: 0;
    }
    .nodes {
      display: grid;
      gap: var(--space-2);
      min-width: 0;
      /* The guide line hangs from the unit's box and the node boxes line up with the unit's name. */
      margin-inline-start: var(--space-4);
      padding-inline-start: var(--space-3);
      border-inline-start: 2px solid var(--tpi-border);
    }
  `,
})
export class RequirementsCanvasComponent {
  private readonly i18n = inject(I18nPort);

  /** Units to draw, in course order, each with the nodes the rule may name. */
  readonly units = input.required<readonly RequirementUnit[]>();
  /** Ids picked as prerequisites. */
  readonly selected = input<readonly string[]>([]);

  /** A target was picked: pick it or take it out of the rule. */
  readonly toggled = output<RequirementPick>();

  protected readonly pickedIds = computed(() => new Set(this.selected()));

  /** Whether the target cannot be marked: the owner itself, or anything that comes after it. */
  protected isBlocked(target: RequirementTarget): boolean {
    return !isRequirementSelectable(target);
  }

  /** Whether the target shows as picked. A blocked target never does, even if the rule names it. */
  protected isPicked(target: RequirementTarget & { readonly id: string }): boolean {
    return isRequirementSelectable(target) && this.pickedIds().has(target.id);
  }

  /** What ticking the unit means ("the whole unit, n nodes"), or why it cannot be ticked. */
  protected unitDescription(unit: RequirementUnit): string {
    const scope = `${this.i18n.t('requirementsPicker.canvas.wholeUnit')} · ${this.i18n.t(
      'requirementsPicker.canvas.itemsCount',
      { n: unit.items.length },
    )}`;
    const note = this.unitNote(unit);
    return note ? `${scope}. ${note}` : scope;
  }

  /** Name of the group of nodes of a unit, for screen readers. */
  protected nodesLabel(unit: RequirementUnit): string {
    return this.i18n.t('requirementsPicker.canvas.nodesOf', { name: unit.name });
  }

  /** Why the node cannot be marked, in words; empty when it can. */
  protected itemNote(item: RequirementItem): string {
    return this.note(
      requirementBlockReason(item),
      'requirementsPicker.canvas.self',
      'requirementsPicker.canvas.optional',
      'requirementsPicker.canvas.ownUnit',
      'requirementsPicker.canvas.cycle',
    );
  }

  /** Why the unit cannot be marked, in words; empty when it can. */
  protected unitNote(unit: RequirementUnit): string {
    return this.note(
      requirementBlockReason(unit),
      'requirementsPicker.canvas.selfUnit',
      'requirementsPicker.canvas.optionalUnit',
      'requirementsPicker.canvas.ownUnit',
      'requirementsPicker.canvas.cycleUnit',
    );
  }

  /**
   * A box changed: report it only when it really changes the rule. A blocked target is disabled, so
   * it never gets here from the screen; the check guards a stale event anyway.
   */
  protected onChecked(
    target: RequirementTarget & { readonly id: string; readonly name: string },
    checked: boolean,
  ): void {
    if (!isRequirementSelectable(target)) return;
    if (this.pickedIds().has(target.id) === checked) return;
    this.toggled.emit({ id: target.id, name: target.name, selected: checked });
  }

  private note(
    reason: RequirementBlockReason | undefined,
    selfKey: string,
    optionalKey: string,
    ownUnitKey: string,
    cycleKey: string,
  ): string {
    if (reason === 'self') return this.i18n.t(selfKey);
    if (reason === 'ownUnit') return this.i18n.t(ownUnitKey);
    if (reason === 'ancestor') return this.i18n.t('requirementsPicker.canvas.ancestor');
    if (reason === 'descendant') return this.i18n.t('requirementsPicker.canvas.descendant');
    if (reason === 'optional') return this.i18n.t(optionalKey);
    if (reason === 'cycle') return this.i18n.t(cycleKey);
    return '';
  }
}
