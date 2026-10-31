import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericButtonStyle, GenericDropdown, GenericIcon, GenericMenuItem } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { Forum } from '../../data-access/community.models';

/** Ids of the overflow menu entries; the component maps them to its outputs. */
type ForumMenuAction = 'edit' | 'archive' | 'restore' | 'delete';

let nextInstanceId = 0;

/**
 * Presentational forum management controls: a "new forum" button and an overflow menu that
 * applies to the selected forum. It only reports intent; the page owns what happens next
 * (navigation, the archive confirmation, the requests).
 */
@Component({
  selector: 'app-community-forum-actions',
  standalone: true,
  imports: [GenericButtonStyle, GenericDropdown, GenericIcon, TPipe],
  templateUrl: './community-forum-actions.component.html',
  styleUrl: './community-forum-actions.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityForumActionsComponent {
  private readonly i18n = inject(I18nPort);

  /** Id of the read-only explanation, referenced by `aria-describedby` on the disabled controls. */
  protected readonly hintId = `community-forum-actions-hint-${nextInstanceId++}`;

  /** Caller holds `canCreateForums`. When false nothing of the management UI is rendered. */
  readonly canManage = input<boolean>(false);

  /** The community is archived: controls stay visible but disabled, with an explanation. */
  readonly readOnly = input<boolean>(false);

  /**
   * Which controls to render: `all`, only «Nuevo foro» (`create`, next to the forum list heading) or
   * only the menu of the selected forum (`forum`, in the hero).
   */
  readonly part = input<'all' | 'create' | 'forum'>('all');

  /** Selected forum the overflow menu applies to; without one the menu is absent. */
  readonly forum = input<Forum | null>(null);

  readonly createRequested = output<void>();
  readonly editRequested = output<void>();
  readonly archiveRequested = output<void>();
  readonly restoreRequested = output<void>();
  readonly deleteRequested = output<void>();

  /**
   * Text-only entries: Edit, Archive or Restore depending on the forum state, and Delete. The
   * forum does not say whether it has posts, so Delete is always offered and the backend refuses
   * it (409) when the forum is not empty.
   */
  protected readonly menuItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    const toggle: ForumMenuAction = this.forum()?.isArchived ? 'restore' : 'archive';
    return [
      { id: 'edit', label: this.i18n.t('community.forums.actions.edit') },
      {
        id: toggle,
        label: this.i18n.t(`community.forums.actions.${toggle}`),
        danger: toggle === 'archive',
      },
      { id: 'delete', label: this.i18n.t('community.forums.actions.delete'), danger: true },
    ];
  });

  /** Accessible name of the menu trigger, specific to the forum it acts on. */
  protected readonly menuLabel = computed<string>(() => {
    this.i18n.lang();
    return this.i18n.t('community.forums.actions.menuLabel', { title: this.forum()?.title ?? '' });
  });

  protected onCreate(): void {
    // aria-disabled (not `disabled`) keeps the button focusable, so the click is guarded here.
    if (this.readOnly()) {
      return;
    }
    this.createRequested.emit();
  }

  protected onMenuSelect(item: GenericMenuItem): void {
    switch (item.id as ForumMenuAction) {
      case 'edit':
        this.editRequested.emit();
        break;
      case 'archive':
        this.archiveRequested.emit();
        break;
      case 'restore':
        this.restoreRequested.emit();
        break;
      case 'delete':
        this.deleteRequested.emit();
        break;
    }
  }
}
