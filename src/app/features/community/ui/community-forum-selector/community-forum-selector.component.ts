import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericTabItem, GenericTabs } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { Forum } from '../../data-access/community.models';

/**
 * Presentational component displaying official forum selector.
 */
@Component({
  selector: 'app-community-forum-selector',
  standalone: true,
  imports: [GenericTabs, TPipe],
  templateUrl: './community-forum-selector.component.html',
  styleUrl: './community-forum-selector.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityForumSelectorComponent {
  readonly forums = input.required<Forum[]>();
  readonly selectedForumId = input<string | null>(null);

  readonly forumSelected = output<string>();

  /** Converts forums into the GenericTabItem shape expected by GenericTabs. */
  readonly tabItems = computed<GenericTabItem[]>(() =>
    this.forums().map(f => ({
      id: f.id,
      label: f.title,
      disabled: false,
    })),
  );

  /** Resolved active tab ID, defaulting to the first tab if none selected or selected is not in forums. */
  readonly resolvedActiveId = computed<string>(() => {
    const selected = this.selectedForumId();
    const list = this.forums();
    if (selected && list.some(f => f.id === selected)) {
      return selected;
    }
    return list[0]?.id ?? '';
  });

  onTabChange(tab: GenericTabItem): void {
    this.forumSelected.emit(tab.id);
  }
}
