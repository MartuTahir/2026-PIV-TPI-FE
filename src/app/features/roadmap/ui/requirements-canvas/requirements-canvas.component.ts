import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericCheckbox } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type {
  RequirementItem,
  RequirementOwner,
  RequirementUnit,
} from '../../domain/requirement-picker';

/** What a click on a target asks the page to do. */
export interface RequirementPick {
  readonly id: string;
  readonly name: string;
  /** State the target should have after the pick. */
  readonly selected: boolean;
}

/**
 * Canvas of the requirements picker: one card per unit. In a node rule the unit is the heading of
 * its card and each of its nodes is a check box, indented below it; in a unit rule each unit is a
 * check box of its own. Each box marks or unmarks only its own element, so several can be marked
 * without any modifier key. It draws and reports changes only; the rule belongs to the page.
 *
 * The boxes are the kit's `GenericCheckbox`: keyboard, focus and the checked state come from it. An
 * element that cannot be picked (the owner itself, or one that comes after it) is a disabled box
 * with the reason as its description, so the reason is read with the name and the box can never be
 * ticked.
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
          @if (mode() === 'node') {
            <!-- A node rule names nodes: the unit is the heading, its nodes hang below it. -->
            <h3 class="unit-name">{{ unit.name }}</h3>
            @if (unit.items.length > 0) {
              <div class="nodes" role="group" [attr.aria-label]="nodesLabel(unit)">
                @for (item of unit.items; track item.id) {
                  <generic-checkbox
                    [label]="item.name"
                    [description]="itemNote(item)"
                    [disabled]="!item.eligible"
                    [checked]="isSelected(item.id)"
                    (checkedChange)="onChecked(item.id, item.name, item.eligible, $event)"
                  />
                }
              </div>
            }
          } @else {
            <!-- A unit rule names whole units: each unit is one box, its nodes as context. -->
            <generic-checkbox
              [label]="unit.name"
              [description]="unitDescription(unit)"
              [disabled]="!unit.eligible"
              [checked]="isSelected(unit.id)"
              (checkedChange)="onChecked(unit.id, unit.name, unit.eligible, $event)"
            />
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
    /* One card per unit, so the units read apart and the nodes read as part of their unit. */
    .unit {
      display: grid;
      gap: var(--space-3);
      min-width: 0;
      padding: var(--space-3);
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-card);
      background: var(--tpi-surface);
    }
    .unit-name {
      margin: 0;
      font-size: var(--fs-ui);
      overflow-wrap: anywhere;
    }
    /* The nodes hang from the unit: indented, with a guide line. */
    .nodes {
      display: grid;
      gap: var(--space-2);
      min-width: 0;
      margin-inline-start: var(--space-2);
      padding-inline-start: var(--space-3);
      border-inline-start: 2px solid var(--tpi-border);
    }
  `,
})
export class RequirementsCanvasComponent {
  private readonly i18n = inject(I18nPort);

  /** Whether the targets are nodes (a node rule) or units (a unit rule). */
  readonly mode = input.required<RequirementOwner>();
  /** Units to draw, in course order. */
  readonly units = input.required<readonly RequirementUnit[]>();
  /** Ids picked as prerequisites. */
  readonly selected = input<readonly string[]>([]);

  /** A target was picked: pick it or take it out of the rule. */
  readonly toggled = output<RequirementPick>();

  protected readonly pickedIds = computed(() => new Set(this.selected()));

  protected isSelected(id: string): boolean {
    return this.pickedIds().has(id);
  }

  /** Why a node cannot be picked, in words; empty when it can. */
  protected itemNote(item: RequirementItem): string {
    if (item.self) return this.i18n.t('requirementsPicker.canvas.self');
    if (!item.eligible) return this.i18n.t('requirementsPicker.canvas.later');
    return '';
  }

  /** What ticking a unit means ("the whole unit, n nodes"), or why it cannot be ticked. */
  protected unitDescription(unit: RequirementUnit): string {
    const scope = `${this.i18n.t('requirementsPicker.canvas.wholeUnit')} · ${this.i18n.t(
      'requirementsPicker.canvas.itemsCount',
      { n: unit.nodeNames.length },
    )}`;
    if (unit.self) return `${scope}. ${this.i18n.t('requirementsPicker.canvas.self')}`;
    return unit.eligible ? scope : `${scope}. ${this.i18n.t('requirementsPicker.canvas.later')}`;
  }

  /** Name of the group of nodes of a unit, for screen readers. */
  protected nodesLabel(unit: RequirementUnit): string {
    return this.i18n.t('requirementsPicker.canvas.nodesOf', { name: unit.name });
  }

  /**
   * A box changed: report it only when it really changes the rule. A box that cannot be picked is
   * disabled, so it never gets here from the screen; the check guards a stale event anyway.
   */
  protected onChecked(id: string, name: string, eligible: boolean, checked: boolean): void {
    if (!eligible) return;
    if (this.isSelected(id) === checked) return;
    this.toggled.emit({ id, name, selected: checked });
  }
}
