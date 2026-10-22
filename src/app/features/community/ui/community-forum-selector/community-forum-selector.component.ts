import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericTabItem, GenericTabs } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { Forum } from '../../data-access/community.models';

/**
 * Presentational selector listing every forum of the community, archived ones included.
 *
 * The page renders the tabpanel; it wires `aria-labelledby` / `id` with {@link tabId} and
 * {@link panelId}, which are deterministic because the tabs share a fixed id prefix.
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
  private readonly i18n = inject(I18nPort);

  /** Prefix the kit uses to build tab and tabpanel ids; fixed so the page can compute them. */
  protected readonly idPrefix = 'community-forum';

  readonly forums = input.required<Forum[]>();
  readonly selectedForumId = input<string | null>(null);

  readonly forumSelected = output<string>();

  /**
   * Converts forums into the GenericTabItem shape expected by GenericTabs. `GenericTabItem` has no
   * badge field, so an archived forum carries the state as text in its label (the tab's accessible
   * name), which keeps it from relying on color alone.
   */
  readonly tabItems = computed<GenericTabItem[]>(() => {
    // Reading the language keeps the labels in sync when the user switches it.
    this.i18n.lang();
    return this.forums().map(forum => ({
      id: forum.id,
      label: forum.isArchived
        ? this.i18n.t('community.forums.selector.archivedTab', { title: forum.title })
        : forum.title,
      disabled: false,
    }));
  });

  /** Resolved active tab ID, defaulting to the first tab if none selected or selected is not in forums. */
  readonly resolvedActiveId = computed<string>(() => {
    const selected = this.selectedForumId();
    const list = this.forums();
    if (selected && list.some(f => f.id === selected)) {
      return selected;
    }
    return list[0]?.id ?? '';
  });

  /** Id the page must set on the tabpanel controlled by the given forum's tab. */
  panelId(forumId: string): string {
    return `${this.idPrefix}-panel-${forumId}`;
  }

  /** Id of the forum's tab, for the tabpanel's `aria-labelledby`. */
  tabId(forumId: string): string {
    return `${this.idPrefix}-tab-${forumId}`;
  }

  onTabChange(tab: GenericTabItem): void {
    this.forumSelected.emit(tab.id);
  }
}
