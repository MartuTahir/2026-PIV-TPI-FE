import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericButtonStyle,
  GenericCard,
  GenericDisclosure,
  GenericIcon,
  GenericIconName,
  ViewMode,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { HelpTone } from '../../data-access/help-guides';
import { HelpGuideArtComponent } from '../help-guide-art/help-guide-art.component';

/**
 * One guide as the list shows it. `number` is the manual's own numbering, when there is one. `tone`,
 * `icon` and `scheme` come from the local guides; a manual guide has none and the list falls back to
 * a neutral tint.
 */
export interface HelpGuideItemView {
  readonly id: string;
  readonly number: string | null;
  readonly title: string;
  readonly purpose: string;
  readonly tone?: HelpTone;
  readonly icon?: GenericIconName;
  /** File name of the illustration under `assets/help/schemes/`; none shows the icon panel. */
  readonly scheme?: string | null;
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
 * The guides in the layout the person picked. Two shapes: a flat `guides` list (rows or cards with
 * the illustration of each guide), or `chapters`, each a collapsible section, for the manual.
 * Presentational: the page owns which chapters are open, the search and the page.
 */
@Component({
  selector: 'app-help-guide-list',
  imports: [
    RouterLink,
    GenericButtonStyle,
    GenericCard,
    GenericDisclosure,
    GenericIcon,
    HelpGuideArtComponent,
    TPipe,
  ],
  templateUrl: './help-guide-list.component.html',
  styleUrl: './help-guide-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HelpGuideListComponent {
  /** Flat list of guides; when set, `chapters` is not drawn. */
  readonly guides = input<readonly HelpGuideItemView[] | null>(null);
  readonly chapters = input<readonly HelpChapterView[]>([]);
  readonly layout = input<ViewMode>('list');
  /** Keys of the chapters shown open. */
  readonly openKeys = input<ReadonlySet<string>>(new Set());
  readonly chapterToggled = output<HelpChapterToggle>();
}
