import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericIcon,
  type GenericIconName,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

/** A node a rule can require. */
export interface PrerequisiteLeaf {
  readonly id: string;
  readonly name: string;
  /** Unit or reason printed under the name; empty when there is nothing to add. */
  readonly note?: string;
  /** Requiring it would close a cycle: shown, never pickable. */
  readonly blocked: boolean;
}

/** A unit of the list: its header folds and unfolds its nodes. */
export interface PrerequisiteUnit {
  readonly id: string;
  readonly name: string;
  readonly leaves: readonly PrerequisiteLeaf[];
}

/**
 * The elements a rule can require, listed by unit, picked the way the map's graph is picked:
 *
 * - a plain click on a unit folds or unfolds it, and never picks anything;
 * - Ctrl / Cmd + click on a node adds it to the rule or takes it out, as many as the teacher wants;
 * - a plain click on a node makes the rule that node alone, exactly as a click on the graph
 *   replaces the pick;
 * - Ctrl / Cmd + click on a unit (or its own button) adds every node of that unit, or removes them.
 *
 * What is picked carries the accent outline, its 1-based place in the rule and its state in words
 * and through `aria-pressed`, so the pick never depends on colour. The keyboard does the same:
 * arrows walk the rows, Enter / Space pick like Ctrl + click (they arrive as a click with
 * `detail === 0`) and Esc clears the pick. The list only paints and reports: the rule belongs to
 * the caller.
 */
@Component({
  selector: 'app-prerequisite-picker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericBadge, GenericButtonStyle, GenericIcon, TPipe],
  template: `
    <div class="tree" role="group" [attr.aria-label]="label()" (keydown)="onKeydown($event)">
      @for (unit of units(); track unit.id) {
        <section class="unit">
          <div class="unit-head">
            <!-- The unit is a fold: a plain click opens or closes it, never picks it. -->
            <button
              type="button"
              genericButton
              variant="quiet"
              size="sm"
              class="unit-open"
              data-prerequisite-row
              [attr.aria-expanded]="isOpen(unit.id)"
              [attr.aria-controls]="listId(unit)"
              [attr.aria-label]="openLabel(unit)"
              (click)="onUnitClick($event, unit)"
            >
              <generic-icon [name]="foldIcon(unit)" [size]="16" />
              <span class="unit-name">{{ unit.name }}</span>
              <span class="unit-state">
                {{
                  (isOpen(unit.id)
                    ? 'requirementsPicker.tree.open'
                    : 'requirementsPicker.tree.closed'
                  ) | t
                }}
              </span>
              @if (pickedCount(unit) > 0) {
                <generic-badge size="sm" tone="gold">
                  {{ 'requirementsPicker.tree.unitPicked' | t: { n: pickedCount(unit) } }}
                </generic-badge>
              }
            </button>
            @if (selectableIds(unit).length > 0) {
              <!-- The same pick with the keyboard and without the modifier: the whole unit at once. -->
              <button
                type="button"
                genericButton
                variant="quiet"
                size="sm"
                class="unit-toggle"
                data-prerequisite-row
                [attr.aria-pressed]="allPicked(unit)"
                [attr.aria-label]="unitToggleLabel(unit)"
                (click)="onUnitToggle(unit)"
              >
                <generic-icon [name]="unitToggleIcon(unit)" [size]="16" />
                <span class="unit-toggle-text">
                  {{
                    (allPicked(unit)
                      ? 'requirementsPicker.tree.unitRemoveAll'
                      : 'requirementsPicker.tree.unitAddAll'
                    ) | t
                  }}
                </span>
              </button>
            }
          </div>

          @if (isOpen(unit.id)) {
            <ul class="leaves" [id]="listId(unit)">
              @for (leaf of unit.leaves; track leaf.id) {
                <li>
                  <button
                    type="button"
                    genericButton
                    variant="quiet"
                    size="sm"
                    class="leaf"
                    data-prerequisite-row
                    [class.picked]="isPicked(leaf.id)"
                    [attr.aria-pressed]="isPicked(leaf.id)"
                    [attr.aria-label]="leafLabel(leaf)"
                    [disabled]="leaf.blocked"
                    (click)="onLeafClick($event, leaf)"
                  >
                    @if (isPicked(leaf.id)) {
                      <!-- The place in the rule and a tick: the pick is never colour only. -->
                      <span class="order" aria-hidden="true">{{ orderOf(leaf.id) }}</span>
                      <generic-icon name="check" [size]="14" />
                    }
                    <span class="leaf-name">{{ leaf.name }}</span>
                    @if (leaf.blocked) {
                      <span class="leaf-note">{{ 'requirementsPicker.tree.blocked' | t }}</span>
                    } @else if (leaf.note) {
                      <span class="leaf-note">{{ leaf.note }}</span>
                    }
                  </button>
                </li>
              }
            </ul>
          }
        </section>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .tree {
      display: grid;
      gap: var(--space-2);
      min-width: 0;
    }
    /* One card per unit, so the units read apart and their nodes read as part of the unit. */
    .unit {
      display: grid;
      gap: var(--space-1);
      min-width: 0;
      padding: var(--space-2);
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-card);
      background: var(--tpi-surface);
    }
    .unit-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-1);
      min-width: 0;
    }
    .unit-open {
      display: flex;
      flex: 1 1 auto;
      align-items: center;
      justify-content: flex-start;
      gap: var(--space-2);
      min-width: 0;
      text-align: start;
      white-space: normal;
    }
    .unit-name {
      min-width: 0;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    /* Open or closed in words: the arrow alone would be a shape to learn. */
    .unit-state {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-micro);
    }
    .unit-toggle {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      white-space: normal;
    }
    /* The nodes hang from the unit: indented, with a guide line. */
    .leaves {
      display: grid;
      gap: var(--space-1);
      min-width: 0;
      margin: 0;
      padding: 0 0 0 var(--space-3);
      border-inline-start: 2px solid var(--tpi-border);
      list-style: none;
    }
    .leaf {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      width: 100%;
      min-width: 0;
      /* The ring is drawn with the border, so the kit keeps the shadow and the outline it uses
         for hover and focus. */
      border: 2px solid transparent;
      border-radius: var(--radius-control);
      text-align: start;
      white-space: normal;
    }
    /* The pick reads like the graph's: the accent ring, the number and the tick, never colour only. */
    .leaf.picked {
      border-color: var(--tpi-warning);
      background: color-mix(in srgb, var(--tpi-warning) 12%, transparent);
    }
    .order {
      display: inline-grid;
      place-items: center;
      flex: 0 0 auto;
      min-width: 1.5em;
      padding: 0 var(--space-1);
      border: 1px solid var(--tpi-warning);
      border-radius: var(--radius-pill);
      background: var(--bg-surface-alt);
      color: var(--tpi-text);
      font-size: var(--fs-micro);
      font-weight: 700;
    }
    .leaf-name {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .leaf-note {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-micro);
      overflow-wrap: anywhere;
    }
  `,
})
export class PrerequisitePickerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Units to draw, in course order. */
  readonly units = input.required<readonly PrerequisiteUnit[]>();
  /** Ids of the elements the rule already requires, in the order they will be saved. */
  readonly selected = input<readonly string[]>([]);
  /** Accessible name of the whole list. */
  readonly label = input('');

  /** A plain click on a node: the rule becomes that node alone. */
  readonly picked = output<string>();
  /** Ctrl / Cmd + click, Enter or Space: the node joins the rule or leaves it. */
  readonly toggled = output<string>();
  /** Ctrl / Cmd + click on a unit or its own button: all of its nodes join or leave at once. */
  readonly unitToggled = output<PrerequisiteUnit>();
  /** Esc: the caller drops the pick it owns. */
  readonly cleared = output<void>();

  /** Units the teacher closed; a unit starts open, so its nodes are read without a step. */
  private readonly closed = signal<ReadonlySet<string>>(new Set<string>());

  private readonly orders = computed(
    () => new Map(this.selected().map((id, index) => [id, index + 1])),
  );

  isOpen(unitId: string): boolean {
    return !this.closed().has(unitId);
  }

  isPicked(id: string): boolean {
    return this.orders().has(id);
  }

  /** 1-based place of the element in the rule, 0 when it is not part of it. */
  orderOf(id: string): number {
    return this.orders().get(id) ?? 0;
  }

  /** The nodes of the unit the rule can take: a blocked one is never counted nor picked. */
  selectableIds(unit: PrerequisiteUnit): string[] {
    return unit.leaves.filter(leaf => !leaf.blocked).map(leaf => leaf.id);
  }

  pickedCount(unit: PrerequisiteUnit): number {
    return this.selectableIds(unit).filter(id => this.isPicked(id)).length;
  }

  allPicked(unit: PrerequisiteUnit): boolean {
    const ids = this.selectableIds(unit);
    return ids.length > 0 && ids.every(id => this.isPicked(id));
  }

  listId(unit: PrerequisiteUnit): string {
    return `prerequisite-unit-${unit.id}`;
  }

  /** Arrow of the fold: it points at the state the click gives the unit. */
  protected foldIcon(unit: PrerequisiteUnit): GenericIconName {
    return this.isOpen(unit.id) ? 'arrow-down' : 'arrow-right';
  }

  /** Tick when the whole unit is already in the rule, a plus when none or some of it is. */
  protected unitToggleIcon(unit: PrerequisiteUnit): GenericIconName {
    return this.allPicked(unit) ? 'check' : 'plus';
  }

  /** Accessible name of the fold: it says what the click does, not only the state it has. */
  openLabel(unit: PrerequisiteUnit): string {
    return this.i18n.t(
      this.isOpen(unit.id)
        ? 'requirementsPicker.tree.openAria'
        : 'requirementsPicker.tree.closedAria',
      { name: unit.name },
    );
  }

  unitToggleLabel(unit: PrerequisiteUnit): string {
    return this.i18n.t(
      this.allPicked(unit)
        ? 'requirementsPicker.tree.unitRemoveAllAria'
        : 'requirementsPicker.tree.unitAddAllAria',
      { name: unit.name },
    );
  }

  /** Accessible name of a node: its name, the unit it lives in and its place in the rule. */
  leafLabel(leaf: PrerequisiteLeaf): string {
    const order = this.orderOf(leaf.id);
    const orderText = order
      ? ` · ${this.i18n.t('requirementsPicker.tree.leafOrder', { n: order })}`
      : '';
    const note = leaf.blocked || !leaf.note ? '' : ` · ${leaf.note}`;
    return `${leaf.name}${note}${orderText}`;
  }

  /** A click on the unit header: with a modifier it picks the unit, without it folds the unit. */
  onUnitClick(event: MouseEvent, unit: PrerequisiteUnit): void {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      this.pickUnit(unit);
      return;
    }
    this.toggleOpen(unit.id);
  }

  /** The unit's own button: the same pick as Ctrl + click, with the keyboard alone. */
  onUnitToggle(unit: PrerequisiteUnit): void {
    this.pickUnit(unit);
  }

  /**
   * A click on a node. A keyboard activation arrives as a click with `detail === 0`, which is the
   * graph's "Space / Enter the focused node" and picks it the way Ctrl + click does.
   */
  onLeafClick(event: MouseEvent, leaf: PrerequisiteLeaf): void {
    if (leaf.blocked) return;
    const pickLikeModifier = event.ctrlKey || event.metaKey || event.detail === 0;
    if (pickLikeModifier) {
      this.toggled.emit(leaf.id);
      return;
    }
    this.picked.emit(leaf.id);
  }

  /** Arrows walk the rows, Home / End go to the ends and Esc drops the pick. */
  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.cleared.emit();
      return;
    }
    const rows = Array.from(
      this.host.nativeElement.querySelectorAll<HTMLElement>(
        '[data-prerequisite-row]:not([disabled])',
      ),
    );
    if (rows.length === 0) return;
    const current = rows.indexOf(document.activeElement as HTMLElement);
    let next: number;
    switch (event.key) {
      case 'ArrowDown':
        next = current + 1;
        break;
      case 'ArrowUp':
        next = current < 0 ? rows.length - 1 : current - 1;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = rows.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    rows[Math.min(Math.max(next, 0), rows.length - 1)].focus();
  }

  private toggleOpen(unitId: string): void {
    const closed = new Set(this.closed());
    if (closed.has(unitId)) closed.delete(unitId);
    else closed.add(unitId);
    this.closed.set(closed);
  }

  private pickUnit(unit: PrerequisiteUnit): void {
    if (this.selectableIds(unit).length === 0) return;
    this.unitToggled.emit(unit);
  }
}
