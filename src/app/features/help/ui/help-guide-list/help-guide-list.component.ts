import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericCard, GenericDisclosure, GenericIcon, ViewMode } from '@2026-p4-fe/ui';

/** One guide as the list shows it. `number` is the manual's own numbering, when there is one. */
export interface HelpGuideItemView {
  readonly id: string;
  readonly number: string | null;
  readonly title: string;
  readonly purpose: string;
}

/** A chapter: the guides under one title. `key` identifies it across searches and layouts. */
export interface HelpChapterView {
  readonly key: string;
  readonly title: string;
  readonly guides: readonly HelpGuideItemView[];
}

/** Emitted when the person opens or closes a chapter. */
export interface HelpChapterToggle {
  readonly key: string;
  readonly open: boolean;
}

/**
 * The guides grouped by chapter, each chapter a collapsible section, in the layout the person
 * picked. Presentational: the page owns which chapters are open and the search.
 */
@Component({
  selector: 'app-help-guide-list',
  imports: [RouterLink, GenericCard, GenericDisclosure, GenericIcon],
  templateUrl: './help-guide-list.component.html',
  styleUrl: './help-guide-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpGuideListComponent {
  readonly chapters = input.required<readonly HelpChapterView[]>();
  readonly layout = input<ViewMode>('list');
  /** Keys of the chapters shown open. */
  readonly openKeys = input.required<ReadonlySet<string>>();
  readonly chapterToggled = output<HelpChapterToggle>();
}
