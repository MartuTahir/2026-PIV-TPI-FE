import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import type { MultiSelectGroup, MultiSelectOption } from './multi-select-dropdown.models';

/**
 * Presentational multi-select filter of the Backoffice. Renders a labelled button
 * that opens a checkbox popover (flat options or grouped categories), with the
 * kit's `comboboxFadeIn` motion so every filter dropdown animates identically.
 * The parent owns the selected values; this component only reports changes.
 */
@Component({
  selector: 'app-multi-select-dropdown',
  templateUrl: './multi-select-dropdown.component.html',
  styleUrl: './multi-select-dropdown.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MultiSelectDropdownComponent {
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Visible label of the control. */
  readonly label = input.required<string>();

  /** Grouped categories (e.g. audit event types); the group name is shown as a heading. */
  readonly groups = input<MultiSelectGroup[]>([]);

  /** Flat options (e.g. roles/status); rendered under a single unnamed group. */
  readonly options = input<MultiSelectOption[]>([]);

  /** Values currently selected, owned by the parent. */
  readonly selected = input<string[]>([]);

  /** Text of the trigger when nothing is selected. */
  readonly emptyLabel = input('Todos');

  /** Emitted with the full selection every time a checkbox changes. */
  readonly selectionChange = output<string[]>();

  readonly isOpen = signal(false);

  /** All selectable values, whether the source is flat or grouped. */
  readonly allValues = computed<string[]>(() => {
    const groups = this.groups();
    if (groups.length > 0) {
      return groups.flatMap(group => group.options.map(option => option.value));
    }
    return this.options().map(option => option.value);
  });

  readonly isAllSelected = computed(
    () => this.allValues().length > 0 && this.allValues().every(v => this.selected().includes(v)),
  );

  readonly isEmpty = computed(() => this.selected().length === 0);

  readonly triggerLabel = computed(() => {
    const count = this.selected().length;
    if (count === 0) {
      return this.emptyLabel();
    }
    return `${count} seleccionado${count === 1 ? '' : 's'} de ${this.allValues().length}`;
  });

  /** Flat options are rendered inside a single headerless group. */
  readonly viewGroups = computed<MultiSelectGroup[]>(() => {
    if (this.groups().length > 0) {
      return this.groups();
    }
    return [{ name: '', options: this.options() }];
  });

  readonly isGrouped = computed(() => this.groups().length > 0);

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node | null;
    if (target && !this.elementRef.nativeElement.contains(target)) {
      this.isOpen.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.isOpen.set(false);
  }

  toggleMenu(event?: Event): void {
    event?.stopPropagation();
    this.isOpen.update(open => !open);
  }

  toggle(value: string): void {
    const current = this.selected();
    this.selectionChange.emit(
      current.includes(value) ? current.filter(v => v !== value) : [...current, value],
    );
  }

  toggleAll(): void {
    if (this.isAllSelected()) {
      this.selectionChange.emit([]);
    } else {
      this.selectionChange.emit([...this.allValues()]);
    }
  }

  clear(event?: Event): void {
    event?.stopPropagation();
    if (this.selected().length > 0) {
      this.selectionChange.emit([]);
    }
  }
}
