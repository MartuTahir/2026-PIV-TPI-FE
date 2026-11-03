import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericSearchField,
  GenericSelect,
  type GenericSelectOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  countPrerequisiteElements,
  filterPrerequisiteSections,
  type PrerequisiteKindFilter,
} from '../../domain/prerequisite-filter';
import type { PrerequisiteSection } from '../../domain/prerequisite-options';
import { PrerequisitePickerComponent } from '../prerequisite-picker/prerequisite-picker.component';

/**
 * What a rule can require, to pick from: a search by name, a filter by section and another by kind
 * (section, subsection or node), and the tree of sections with their nodes. It is the picker of the
 * «Prerrequisitos» step of the node editor, so the pages that ask for a rule look the same.
 *
 * It does not own the choice: the host passes what is picked and hears each click.
 */
@Component({
  selector: 'app-prerequisite-finder',
  imports: [GenericButton, GenericSearchField, GenericSelect, PrerequisitePickerComponent, TPipe],
  template: `
    <div class="finder">
      <generic-search-field
        [label]="'entityEditor.prerequisites.search' | t"
        [placeholder]="'entityEditor.prerequisites.searchPlaceholder' | t"
        [clearLabel]="'common.actions.clearFilters' | t"
        [value]="search()"
        (valueChange)="search.set($event)"
      />

      <div class="filters">
        <generic-select
          [label]="'entityEditor.prerequisites.unitFilter' | t"
          [options]="unitOptions()"
          [value]="unit()"
          (valueChange)="unit.set($event || 'all')"
        />
        <generic-select
          [label]="'entityEditor.prerequisites.kindFilter' | t"
          [options]="kindOptions()"
          [value]="kind()"
          (valueChange)="setKind($event)"
        />
      </div>

      @if (visibleCount() === 0) {
        <p class="empty">{{ 'entityEditor.prerequisites.noMatches' | t }}</p>
        <generic-button variant="ghost" size="sm" (click)="clearFilters()">
          {{ 'entityEditor.prerequisites.clearFilters' | t }}
        </generic-button>
      } @else {
        <!-- Sections and subsections are picked as elements of their own, besides the nodes. -->
        <div class="tree">
          <app-prerequisite-picker
            [label]="'entityEditor.rulesPicker.unitsLabel' | t"
            [sections]="filtered()"
            [selected]="selected()"
            [selecting]="true"
            [startCollapsed]="true"
            (toggled)="toggled.emit($event)"
          />
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .finder {
      display: grid;
      gap: var(--space-3);
      min-width: 0;
    }

    .filters {
      display: grid;
      gap: var(--space-2);
      grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
    }

    .filters > * {
      min-width: 0;
    }

    .empty {
      margin: 0;
      color: var(--tpi-text-secondary);
    }

    /* The tree scrolls inside, so a long course does not stretch the card around it. */
    .tree {
      max-height: var(--finder-tree-height, 22rem);
      overflow-y: auto;
      overscroll-behavior: contain;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrerequisiteFinderComponent {
  private readonly i18n = inject(I18nPort);

  /** The tree of everything the rule can require. */
  readonly sections = input.required<readonly PrerequisiteSection[]>();
  /** Ids of what is picked, nodes and sections together. */
  readonly selected = input<readonly string[]>([]);
  /** A click on an element of the tree: the host adds or drops it. */
  readonly toggled = output<string>();

  protected readonly search = signal('');
  protected readonly unit = signal('all');
  protected readonly kind = signal<PrerequisiteKindFilter>('all');

  protected readonly unitOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'all', label: this.i18n.t('entityEditor.prerequisites.allUnits') },
      ...this.sections().map(section => ({
        value: section.element.id,
        label: section.element.name,
      })),
    ];
  });

  protected readonly kindOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'all', label: this.i18n.t('entityEditor.prerequisites.allKinds') },
      { value: 'unit', label: this.i18n.t('entityEditor.prerequisites.kinds.unit') },
      { value: 'subsection', label: this.i18n.t('entityEditor.prerequisites.kinds.subsection') },
      { value: 'node', label: this.i18n.t('entityEditor.prerequisites.kinds.node') },
    ];
  });

  protected readonly filtered = computed(() =>
    filterPrerequisiteSections(this.sections(), this.search(), this.unit(), this.kind()),
  );
  protected readonly visibleCount = computed(() => countPrerequisiteElements(this.filtered()));

  protected setKind(value: string): void {
    if (value === 'all' || value === 'unit' || value === 'subsection' || value === 'node') {
      this.kind.set(value);
    }
  }

  protected clearFilters(): void {
    this.search.set('');
    this.unit.set('all');
    this.kind.set('all');
  }
}
