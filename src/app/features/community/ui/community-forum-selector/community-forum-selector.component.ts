import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { Forum } from '../../data-access/community.models';

/**
 * Presentational select («Foro») listing every forum of the community, archived ones included.
 * Picking one emits its id; the page turns it into the `?foro=` query param.
 */
@Component({
  selector: 'app-community-forum-selector',
  standalone: true,
  imports: [GenericSelect, TPipe],
  templateUrl: './community-forum-selector.component.html',
  styleUrl: './community-forum-selector.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityForumSelectorComponent {
  private readonly i18n = inject(I18nPort);

  readonly forums = input.required<Forum[]>();
  readonly selectedForumId = input<string | null>(null);

  readonly forumSelected = output<string>();

  /**
   * One option per forum, in server order. An archived forum carries the state as text in its
   * label, which keeps it from relying on color alone.
   */
  readonly options = computed<GenericSelectOption[]>(() => {
    // Reading the language keeps the labels in sync when the user switches it.
    this.i18n.lang();
    return this.forums().map(forum => ({
      value: forum.id,
      label: forum.isArchived
        ? this.i18n.t('community.forums.selector.archivedTab', { title: forum.title })
        : forum.title,
    }));
  });

  /** Selected forum id, defaulting to the first forum when none is selected or it is no longer listed. */
  readonly resolvedActiveId = computed<string>(() => {
    const selected = this.selectedForumId();
    const list = this.forums();
    if (selected && list.some(f => f.id === selected)) {
      return selected;
    }
    return list[0]?.id ?? '';
  });
}
