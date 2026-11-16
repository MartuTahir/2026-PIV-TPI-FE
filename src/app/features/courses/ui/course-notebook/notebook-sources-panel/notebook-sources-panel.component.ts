import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericEmptyState,
  GenericProgress,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { AgentChatSource } from '../../../data-access/agent-chat.models';
import { NotebookLabel, NotebookSource, isAskable } from '../../../data-access/notebook.models';
import { groupSourcesByUnit } from '../../course-agent-chat/agent-chat-sources';
import {
  NotebookSourceAction,
  NotebookSourceItemComponent,
} from '../notebook-source-item/notebook-source-item.component';

/** What the student asked to do with one own source from the panel. */
export interface NotebookSourceRequest {
  readonly source: NotebookSource;
  readonly action: NotebookSourceAction;
}

/**
 * The sources of the notebook: the course material by unit and "Mis fuentes" with their labels,
 * each with the checkbox that chooses what the agent answers from. Presentational: the page owns
 * the data and the state.
 */
@Component({
  selector: 'app-notebook-sources-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericEmptyState,
    GenericProgress,
    GenericSegmented,
    GenericSkeleton,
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
  readonly maxOwnSources = input.required<number>();
  readonly canAdd = input(true);
  readonly loading = input(false);
  /** Own sources that match the label filter; the progress still counts all of them. */
  readonly visibleOwnSources = input<readonly NotebookSource[] | null>(null);

  readonly add = output<void>();
  readonly sourceChange = output<{ readonly id: string; readonly selected: boolean }>();
  readonly allChange = output<boolean>();
  readonly unitChange = output<{ readonly unit: string | null; readonly selected: boolean }>();
  readonly filterChange = output<string | null>();
  readonly request = output<NotebookSourceRequest>();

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

  protected readonly shownOwn = computed(() => this.visibleOwnSources() ?? this.ownSources());

  /** The "select all" box: ticked when every source that can be asked from is. */
  protected readonly allChecked = computed(() => {
    const askable = [...this.courseSources(), ...this.ownSources()].filter(isAskable);
    return askable.length > 0 && askable.every(source => !this.unselected().has(source.id));
  });

  protected readonly filterOptions = computed<GenericSegmentedOption[]>(() => [
    { value: '', label: this.i18n.t('courses.notebook.sources.allLabels') },
    ...this.labels().map(label => ({ value: label.name, label: label.name })),
  ]);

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
