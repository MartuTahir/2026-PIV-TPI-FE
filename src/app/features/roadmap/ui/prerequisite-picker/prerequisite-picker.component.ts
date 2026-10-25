import { NgTemplateOutlet } from '@angular/common';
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
import type { PrerequisiteOption, PrerequisiteSection } from '../../domain/prerequisite-options';

/** One line of the picker: a section (unit or subsection) or a node it holds. */
export interface PrerequisiteRow {
  readonly kind: 'section' | 'node';
  /** Nesting of the row: 0 for a unit, 1 for its nodes and subsections, and so on. */
  readonly depth: number;
  readonly id: string;
  readonly name: string;
  /** Parent path of a section, empty on a node. */
  readonly path: string;
  /** Requiring it would close a cycle: shown, never pickable. */
  readonly blocked: boolean;
  /** Elements already in the rule inside a section, nested ones included; 0 on a node. */
  readonly inside: number;
}

/**
 * The elements a node rule can require, listed by unit and subsection and picked the way the map's
 * graph is picked. Sections and subsections are elements of their own: the rule may require a whole
 * section instead of its nodes.
 *
 * The list only picks while the caller is selecting (`selecting`):
 *
 * - a plain click on a section folds or unfolds it and never picks it;
 * - Ctrl / Cmd + click, or Enter / Space on the focused row, adds any element (node, section or
 *   subsection) to the rule or takes it out;
 * - a plain click on a node does the same, since a node has nothing to fold;
 * - the arrows walk the rows, Left / Right fold a section and Esc leaves the pick.
 *
 * Outside that mode the list is read-only: every section is open, the chosen elements keep their
 * place in the rule and nothing changes on a click. What is picked always carries the accent
 * outline, its 1-based place and `aria-pressed`, so the pick never depends on colour. The list only
 * paints and reports: the rule belongs to the caller.
 */
@Component({
  selector: 'app-prerequisite-picker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericBadge, GenericButtonStyle, GenericIcon, NgTemplateOutlet, TPipe],
  template: `
    <div class="tree" role="group" [attr.aria-label]="label()" (keydown)="onKeydown($event)">
      @if (selecting()) {
        <p class="mode-hint" role="status">{{ 'requirementsPicker.tree.selectingHint' | t }}</p>
      }
      @for (row of rows(); track row.id) {
        @if (selecting()) {
          <button
            type="button"
            genericButton
            variant="quiet"
            size="sm"
            class="row"
            [class.section-row]="row.kind === 'section'"
            [class.picked]="isPicked(row.id)"
            [style.--row-depth]="row.depth"
            data-prerequisite-row
            [attr.data-prerequisite-id]="row.id"
            [attr.aria-pressed]="isPicked(row.id)"
            [attr.aria-expanded]="row.kind === 'section' ? isOpen(row.id) : null"
            [attr.aria-label]="rowLabel(row)"
            [disabled]="row.blocked"
            (click)="onRowClick($event, row)"
          >
            <ng-container *ngTemplateOutlet="rowBody; context: { $implicit: row }" />
          </button>
        } @else {
          <!-- Read-only: the rule is read, not picked, until the mode starts. -->
          <span
            class="row static"
            [class.section-row]="row.kind === 'section'"
            [class.picked]="isPicked(row.id)"
            [style.--row-depth]="row.depth"
          >
            <ng-container *ngTemplateOutlet="rowBody; context: { $implicit: row }" />
          </span>
        }
      }
    </div>

    <ng-template #rowBody let-row>
      @if (isPicked(row.id)) {
        <!-- The place in the rule and a tick: the pick is never colour only. -->
        <span class="order" aria-hidden="true">{{ orderOf(row.id) }}</span>
        <generic-icon name="check" [size]="14" />
      }
      @if (row.kind === 'section' && selecting()) {
        <generic-icon [name]="foldIcon(row)" [size]="16" />
      }
      <span class="row-name">{{ row.name }}</span>
      @if (row.kind === 'section') {
        <span class="row-tag">
          {{
            (row.depth === 0
              ? 'requirementsPicker.tree.unitTag'
              : 'requirementsPicker.tree.subsectionTag'
            ) | t
          }}
        </span>
        @if (row.path) {
          <span class="row-note">{{ row.path }}</span>
        }
        @if (row.inside > 0) {
          <generic-badge size="sm" tone="gold">
            {{ 'requirementsPicker.tree.unitPicked' | t: { n: row.inside } }}
          </generic-badge>
        }
      }
      @if (row.blocked) {
        <span class="row-note">{{ 'requirementsPicker.tree.blocked' | t }}</span>
      }
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
    }
    .tree {
      display: grid;
      gap: var(--space-1);
      min-width: 0;
      padding: var(--space-2);
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-card);
      background: var(--tpi-surface);
    }
    .mode-hint {
      margin: 0 0 var(--space-1);
      color: var(--tpi-text-secondary);
      font-size: var(--fs-micro);
    }
    /* One row per element, indented by its nesting: a subsection hangs from its unit. */
    .row,
    .row.static {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      width: 100%;
      min-width: 0;
      margin-inline-start: calc(var(--space-3) * var(--row-depth, 0));
      /* The ring is drawn with the border, so the kit keeps the shadow and the outline it uses
         for hover and focus. */
      border: 2px solid transparent;
      border-radius: var(--radius-control);
      text-align: start;
      white-space: normal;
    }
    .row.static {
      padding: var(--space-1) var(--space-2);
    }
    .section-row {
      font-weight: 600;
    }
    /* The pick reads like the graph's: the accent ring, the number and the tick, never colour only. */
    .row.picked {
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
    .row-name {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .row-tag {
      flex: 0 0 auto;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-micro);
      font-weight: 400;
    }
    .row-note {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-micro);
      font-weight: 400;
      overflow-wrap: anywhere;
    }
  `,
})
export class PrerequisitePickerComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Sections to draw, in course order, with their nodes and their own subsections. */
  readonly sections = input.required<readonly PrerequisiteSection[]>();
  /** Ids of the elements the rule already requires, in the order they will be saved. */
  readonly selected = input<readonly string[]>([]);
  /** Whether the teacher is choosing: outside it the list is read-only and every section is open. */
  readonly selecting = input(false);
  /** Accessible name of the whole list. */
  readonly label = input('');

  /** Ctrl / Cmd + click, Enter or Space, or a plain click on a node: the element joins or leaves. */
  readonly toggled = output<string>();
  /** Esc: the caller drops the pick it owns. */
  readonly cleared = output<void>();

  /** Sections the teacher closed; one starts open, so its content is read without a step. */
  private readonly closed = signal<ReadonlySet<string>>(new Set<string>());

  private readonly orders = computed(
    () => new Map(this.selected().map((id, index) => [id, index + 1])),
  );

  /** Every visible line, flattened depth first: a section, its nodes and then its subsections. */
  readonly rows = computed<readonly PrerequisiteRow[]>(() => {
    const rows: PrerequisiteRow[] = [];
    const visit = (sections: readonly PrerequisiteSection[], depth: number): void => {
      for (const section of sections) {
        rows.push({
          ...this.rowOf(section.element, 'section', depth),
          inside: this.insideCount(section),
        });
        if (!this.isOpen(section.element.id)) continue;
        for (const node of section.nodes) rows.push(this.rowOf(node, 'node', depth + 1));
        visit(section.sections, depth + 1);
      }
    };
    visit(this.sections(), 0);
    return rows;
  });

  isOpen(sectionId: string): boolean {
    return !this.selecting() || !this.closed().has(sectionId);
  }

  isPicked(id: string): boolean {
    return this.orders().has(id);
  }

  /** 1-based place of the element in the rule, 0 when it is not part of it. */
  orderOf(id: string): number {
    return this.orders().get(id) ?? 0;
  }

  /** Arrow of the fold: it points at the state the click gives the section. */
  protected foldIcon(row: PrerequisiteRow): GenericIconName {
    return this.isOpen(row.id) ? 'arrow-down' : 'arrow-right';
  }

  /**
   * Accessible name of a row: what it is, where it lives, its place in the rule, whether it can be
   * picked and what a click does with it.
   */
  rowLabel(row: PrerequisiteRow): string {
    const parts = [row.name];
    if (row.path) parts.push(row.path);
    parts.push(
      this.i18n.t(
        row.kind === 'section'
          ? row.depth === 0
            ? 'requirementsPicker.tree.unitTag'
            : 'requirementsPicker.tree.subsectionTag'
          : 'requirementsPicker.tree.nodeTag',
      ),
    );
    const order = this.orderOf(row.id);
    if (order) parts.push(this.i18n.t('requirementsPicker.tree.leafOrder', { n: order }));
    if (row.blocked) parts.push(this.i18n.t('requirementsPicker.tree.blocked'));
    else parts.push(this.i18n.t('requirementsPicker.tree.pickHint'));
    return parts.join(' · ');
  }

  /**
   * A click on a row. Without a modifier a section folds and a node is picked; with Ctrl / Cmd any
   * element is picked, and so is a section activated with the keyboard (`detail === 0`), which has
   * no way to send the modifier.
   */
  onRowClick(event: MouseEvent, row: PrerequisiteRow): void {
    if (row.blocked) return;
    const picks = row.kind === 'node' || event.ctrlKey || event.metaKey || event.detail === 0;
    if (picks) {
      this.toggled.emit(row.id);
      return;
    }
    this.toggleOpen(row.id);
  }

  /** Arrows walk the rows, Left / Right fold a section, Home / End go to the ends and Esc leaves. */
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
      case 'ArrowLeft':
      case 'ArrowRight':
        this.foldFromKey(event, rows[current]);
        return;
      default:
        return;
    }
    event.preventDefault();
    rows[Math.min(Math.max(next, 0), rows.length - 1)].focus();
  }

  private rowOf(
    option: PrerequisiteOption,
    kind: 'section' | 'node',
    depth: number,
  ): PrerequisiteRow {
    return {
      kind,
      depth,
      id: option.id,
      name: option.name,
      path: option.path,
      blocked: option.blocked,
      inside: 0,
    };
  }

  /** Elements of the rule inside a section, its subsections included, whether they are open or not. */
  private insideCount(section: PrerequisiteSection): number {
    const own =
      (this.isPicked(section.element.id) ? 1 : 0) +
      section.nodes.filter(node => this.isPicked(node.id)).length;
    return own + section.sections.reduce((total, child) => total + this.insideCount(child), 0);
  }

  /** Left folds what is open, Right unfolds what is closed; on a node it only walks. */
  private foldFromKey(event: KeyboardEvent, focused: HTMLElement | undefined): void {
    const id = focused?.getAttribute('data-prerequisite-id');
    if (!id) return;
    const row = this.rows().find(candidate => candidate.id === id);
    if (row?.kind !== 'section') return;
    const open = this.isOpen(id);
    if (event.key === 'ArrowLeft' ? !open : open) return;
    event.preventDefault();
    this.toggleOpen(id);
  }

  private toggleOpen(sectionId: string): void {
    if (!this.selecting()) return;
    const closed = new Set(this.closed());
    if (closed.has(sectionId)) closed.delete(sectionId);
    else closed.add(sectionId);
    this.closed.set(closed);
  }
}
