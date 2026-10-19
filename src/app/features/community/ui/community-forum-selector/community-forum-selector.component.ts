import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButtonStyle, GenericTabItem, GenericTabs } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { Forum } from '../../data-access/community.models';

/**
 * Presentational component displaying official forum selector and management actions.
 */
@Component({
  selector: 'app-community-forum-selector',
  standalone: true,
  imports: [GenericTabs, GenericButtonStyle, TPipe],
  templateUrl: './community-forum-selector.component.html',
  styleUrl: './community-forum-selector.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityForumSelectorComponent {
  readonly forums = input.required<Forum[]>();
  readonly selectedForumId = input<string | null>(null);
  readonly canCreateForums = input<boolean>(false);
  readonly isReadOnly = input<boolean>(false);

  readonly forumSelected = output<string>();
  readonly createForumClicked = output<void>();

  /** Converts forums into the GenericTabItem shape expected by GenericTabs. */
  readonly tabItems = computed<GenericTabItem[]>(() =>
    this.forums().map(f => ({
      id: f.id,
      label: f.title,
      disabled: false,
    })),
  );

  /** Resolved active tab ID, defaulting to the first tab if none selected. */
  readonly resolvedActiveId = computed<string>(() => {
    const selected = this.selectedForumId();
    if (selected) return selected;
    const first = this.forums()[0];
    return first ? first.id : '';
  });

  onTabChange(tab: GenericTabItem): void {
    this.forumSelected.emit(tab.id);
  }
}
