import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import { ParameterValueComponent } from '../../../01-parameters-catalog/ui/parameter-value/parameter-value.component';
import { ParameterHistoryEntry } from '../../data-access/parameter-history.model';
import { buildValueDiff, ValueDiff } from '../../data-access/parameter-value-diff';

/** A version with what changed in it, ready to render. */
interface VersionItem {
  readonly entry: ParameterHistoryEntry;
  readonly initial: boolean;
  /** `null` when the value has a shape that cannot be compared property by property. */
  readonly diff: ValueDiff | null;
}

/** Ids such as "3c1878a6-2374-4e8c-8d78-b458dad86fa2" are cut to their first block. */
const UUID_PATTERN = /^([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Versions of a parameter, newest first: when and by whom each one was loaded, why, and
 * only the options that changed. Presentational: the history page and the catalog side
 * panel both show it.
 */
@Component({
  selector: 'app-parameter-history-list',
  standalone: true,
  imports: [DatePipe, GenericBadge, ParameterValueComponent],
  templateUrl: './parameter-history-list.component.html',
  styleUrl: './parameter-history-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ParameterHistoryListComponent {
  /** Versions sorted newest first; the first one is the value in force. */
  readonly versions = input.required<readonly ParameterHistoryEntry[]>();

  /** Key of the parameter, e.g. "PAR-01"; selects the labels and units of its values. */
  readonly parameterKey = input.required<string>();

  protected readonly items = computed<VersionItem[]>(() =>
    this.versions().map(entry => {
      const initial = entry.version <= 1;
      return {
        entry,
        initial,
        diff: buildValueDiff(
          this.parameterKey(),
          initial ? undefined : entry.previousValue,
          entry.value,
        ),
      };
    }),
  );

  /** Who loaded a version, short enough to read: the full id stays in the tooltip. */
  protected actorOf(changedBy: string): string {
    const id = changedBy || 'SYSTEM';
    const match = UUID_PATTERN.exec(id);
    return match ? `${match[1]}…` : id;
  }
}
