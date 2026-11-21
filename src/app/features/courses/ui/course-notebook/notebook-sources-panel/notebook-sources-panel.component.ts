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
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericDisclosure,
  GenericEmptyState,
  GenericProgress,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSkeleton,
  GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { AgentChatSource } from '../../../data-access/agent-chat.models';
import { NotebookLabel, NotebookSource, isAskable } from '../../../data-access/notebook.models';
import { NotebookSourceCounters } from '../../../data-access/notebook-upload';
import { groupSourcesByUnit } from '../../course-agent-chat/agent-chat-sources';
import {
  NotebookSourceAction,
  NotebookSourceItemComponent,
} from '../notebook-source-item/notebook-source-item.component';

/** The two halves of the panel: the material of the course, and the student's own sources. */
export type NotebookSourcesTab = 'course' | 'own';

/** How many sources of a list will be asked from, out of how many there are. */
export function sourcesInUse(
  sources: readonly NotebookSource[],
  unselected: ReadonlySet<string>,
): { readonly used: number; readonly total: number } {
  const used = sources.filter(source => isAskable(source) && !unselected.has(source.id)).length;
  return { used, total: sources.length };
}

/** What the student asked to do with one source from the panel. */
export interface NotebookSourceRequest {
  readonly source: NotebookSource;
  readonly action: NotebookSourceAction;
}

/**
 * The sources of the notebook in two tabs: the course material, one folding section per unit,
 * and "Mis fuentes" with their labels, each with the checkbox that chooses what the agent answers
 * from. Presentational: the page owns the data and the state.
 */
@Component({
  selector: 'app-notebook-sources-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericDisclosure,
    GenericEmptyState,
    GenericProgress,
    GenericSegmented,
    GenericSkeleton,
    GenericTabs,
    NotebookSourceItemComponent,
    TPipe,
  ],
  templateUrl: './notebook-sources-panel.component.html',
  styleUrl: './notebook-sources-panel.component.css',
})
export class NotebookSourcesPanelComponent {
  private readonly i18n = inject(I18nPort);

  readonly courseSources = input.required<readonly NotebookSource[]>();
  readonly ownSources = input.required<readonly NotebookSource[]>();
  readonly labels = input.required<readonly NotebookLabel[]>();
  /** Ids of the sources the student unticked. */
  readonly unselected = input.required<ReadonlySet<string>>();
  readonly labelFilter = input<string | null>(null);
  /** The counters of own sources (files, links and notes, or the total) and what they allow. */
  readonly counters = input.required<NotebookSourceCounters>();
  /** Biggest file, in MB, as the course allows it. */
  readonly maxFileMb = input(0);
  readonly loading = input(false);
  /** Own sources that match the label filter; the progress still counts all of them. */
  readonly visibleOwnSources = input<readonly NotebookSource[] | null>(null);

  readonly add = output<void>();
  /** The student wants to write a note as an own source. */
  readonly writeNote = output<void>();
  readonly sourceChange = output<{ readonly id: string; readonly selected: boolean }>();
  readonly allChange = output<boolean>();
  readonly unitChange = output<{ readonly unit: string | null; readonly selected: boolean }>();
  readonly filterChange = output<string | null>();
  readonly request = output<NotebookSourceRequest>();
  /** The student wants to create, rename or delete their labels. */
  readonly manageLabels = output<void>();

  protected readonly groups = computed(() => {
    const byId = new Map(this.courseSources().map(source => [source.id, source]));
    return groupSourcesByUnit(
      this.courseSources().map((source): AgentChatSource => ({
        id: source.id,
        name: source.name,
        unit: source.unit,
      })),
    ).map(group => ({
      unit: group.unit,
      sources: group.sources
        .map(item => byId.get(item.id))
        .filter((source): source is NotebookSource => source !== undefined),
    }));
  });

  protected readonly tab = signal<NotebookSourcesTab>('course');
  /** Units the student unfolded, by title (`''` for the material without a unit). */
  protected readonly openUnits = signal<ReadonlySet<string>>(new Set());

  protected readonly courseInUse = computed(() =>
    sourcesInUse(this.courseSources(), this.unselected()),
  );
  protected readonly ownInUse = computed(() => sourcesInUse(this.ownSources(), this.unselected()));

  protected readonly tabs = computed<GenericTabItem[]>(() => {
    const course = this.courseInUse();
    const own = this.ownInUse();
    return [
      { id: 'course', label: this.i18n.t('courses.notebook.sources.tabs.course', course) },
      { id: 'own', label: this.i18n.t('courses.notebook.sources.tabs.own', own) },
    ];
  });

  protected readonly shownOwn = computed(() => this.visibleOwnSources() ?? this.ownSources());
  /** "Sumar" opens both a file and a link: it only closes when neither fits. */
  protected readonly canAdd = computed(
    () => this.counters().canAddFile || this.counters().canAddLinkOrNote,
  );

  /** The "select all" box: ticked when every source that can be asked from is. */
  protected readonly allChecked = computed(() => {
    const askable = [...this.courseSources(), ...this.ownSources()].filter(isAskable);
    return askable.length > 0 && askable.every(source => !this.unselected().has(source.id));
  });

  protected readonly filterOptions = computed<GenericSegmentedOption[]>(() => [
    { value: '', label: this.i18n.t('courses.notebook.sources.allLabels') },
    ...this.labels().map(label => ({ value: label.name, label: label.name })),
  ]);

  protected onTab(id: string): void {
    this.tab.set(id === 'own' ? 'own' : 'course');
  }

  protected isUnitOpen(unit: string | null): boolean {
    return this.openUnits().has(unit ?? '');
  }

  protected setUnitOpen(unit: string | null, open: boolean): void {
    const next = new Set(this.openUnits());
    if (open) next.add(unit ?? '');
    else next.delete(unit ?? '');
    this.openUnits.set(next);
  }

  /** "Mis fuentes" is where a new note or source shows up, so adding one opens that tab. */
  protected startAdding(kind: 'note' | 'source'): void {
    this.tab.set('own');
    if (kind === 'note') this.writeNote.emit();
    else this.add.emit();
  }

  protected inUse(sources: readonly NotebookSource[]): { used: number; total: number } {
    return sourcesInUse(sources, this.unselected());
  }

  protected unitChecked(sources: readonly NotebookSource[]): boolean {
    return sources.every(source => !this.unselected().has(source.id));
  }

  /** Ticked only when it will be asked from: a source still being read or failed never is. */
  protected isChecked(source: NotebookSource): boolean {
    return isAskable(source) && !this.unselected().has(source.id);
  }

  protected onFilter(value: string): void {
    this.filterChange.emit(value === '' ? null : value);
  }
}
