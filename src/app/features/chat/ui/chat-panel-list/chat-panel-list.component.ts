import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

import {
  GenericAvatar,
  GenericBadge,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericSkeleton,
  GenericTabs,
} from '@2026-p4-fe/ui';
import type { GenericTabItem } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CountBubbleDirective } from '../../../../shared/ui/count-bubble/count-bubble.directive';
import { ChatPanelTab, PanelPersonRow } from '../../data-access/chat-panel.models';
import { isPlaceholderPersonName } from '../../data-access/person-name';
import { chatRoleLabelKey } from '../../data-access/course-people.logic';
import { PanelRow } from '../../data-access/chat-panel.logic';
import { statusFor } from '../../data-access/presence.logic';
import type { PresenceStatus } from '../../data-access/presence.models';
import { PresenceDotComponent } from '../presence-dot/presence-dot.component';
import { ResolvedPersonNameComponent } from '../resolved-person-name/resolved-person-name.component';

const TAB_INDIVIDUAL: ChatPanelTab = 'individual';
const TAB_GROUP: ChatPanelTab = 'group';
const ID_PREFIX = 'chat-panel';

/**
 * Body of the floating chat panel in list view: the individual/group tabs and the
 * conversation rows, plus the loading, error and empty states. It owns no domain
 * logic; the container feeds the rows and reacts to the selection.
 */
@Component({
  selector: 'app-chat-panel-list',
  standalone: true,
  imports: [
    GenericAvatar,
    GenericBadge,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericSkeleton,
    GenericTabs,
    CountBubbleDirective,
    PresenceDotComponent,
    ResolvedPersonNameComponent,
    TPipe,
  ],
  templateUrl: './chat-panel-list.component.html',
  styleUrl: './chat-panel-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatPanelListComponent {
  readonly tab = input.required<ChatPanelTab>();
  readonly individualRows = input.required<readonly PanelRow[]>();
  readonly groupRows = input.required<readonly PanelRow[]>();
  readonly individualUnread = input(0);
  readonly groupUnread = input(0);
  readonly status = input.required<'loading' | 'ready' | 'error'>();
  /**
   * People the actor may write to. When set, the individual tab lists them
   * instead of only the rooms that already exist.
   */
  readonly directory = input<readonly PanelPersonRow[] | null>(null);
  /** Admins have no course group room, so their panel hides that tab. */
  readonly showGroup = input(true);
  /**
   * Presence of the people listed, keyed by user id (HU3/18 T07). A person who
   * is not in the map is unknown, not offline, and gets no indicator.
   */
  readonly presence = input<ReadonlyMap<string, PresenceStatus>>(new Map());

  /** Placeholder rows shown while the list loads. */
  protected readonly skeletonRows: readonly number[] = [0, 1, 2];

  readonly tabChange = output<ChatPanelTab>();
  readonly rowSelect = output<PanelRow>();
  readonly personSelect = output<PanelPersonRow>();
  readonly retry = output<void>();

  private readonly i18n = inject(I18nPort);
  private readonly tabs = viewChild(GenericTabs);

  private readonly individualTabLabel = this.i18n.translate('chat.panel.tabs.individual');
  private readonly groupTabLabel = this.i18n.translate('chat.panel.tabs.group');
  private readonly groupRoomLabel = this.i18n.translate('chat.panel.groupRoom');
  private readonly unknownPersonLabel = this.i18n.translate('chat.panel.unknownPerson');
  private readonly emptyIndividualTitle = this.i18n.translate('chat.panel.empty.individual.title');
  private readonly emptyIndividualDescription = this.i18n.translate(
    'chat.panel.empty.individual.description',
  );
  private readonly emptyGroupTitle = this.i18n.translate('chat.panel.empty.group.title');
  private readonly emptyGroupDescription = this.i18n.translate(
    'chat.panel.empty.group.description',
  );

  /** Rows of the active tab. */
  readonly rows = computed(() =>
    this.tab() === TAB_GROUP ? this.groupRows() : this.individualRows(),
  );

  readonly showsDirectory = computed(() => this.tab() !== TAB_GROUP && this.directory() !== null);

  /** Tabs fed to the kit, with the unread count only when there is something to read. */
  readonly tabItems = computed<GenericTabItem[]>(() => {
    const individualCount = this.individualUnread();
    const groupCount = this.groupUnread();
    const items: GenericTabItem[] = [
      {
        id: TAB_INDIVIDUAL,
        label: this.individualTabLabel(),
        count: individualCount > 0 ? individualCount : undefined,
      },
    ];
    if (this.showGroup()) {
      items.push({
        id: TAB_GROUP,
        label: this.groupTabLabel(),
        count: groupCount > 0 ? groupCount : undefined,
      });
    }
    return items;
  });

  readonly emptyTitle = computed(() =>
    this.tab() === TAB_GROUP ? this.emptyGroupTitle() : this.emptyIndividualTitle(),
  );

  readonly emptyDescription = computed(() =>
    this.tab() === TAB_GROUP ? this.emptyGroupDescription() : this.emptyIndividualDescription(),
  );

  /** Maps the kit's tab item back to the panel tab and bubbles it up. */
  onTabChange(item: GenericTabItem): void {
    this.tabChange.emit(item.id === TAB_GROUP ? TAB_GROUP : TAB_INDIVIDUAL);
  }

  /**
   * Presence of a row's counterpart. A group row has no counterpart, so it is
   * always `UNKNOWN` and the dot renders nothing for it.
   */
  presenceOf(row: PanelRow): PresenceStatus {
    return statusFor(this.presence(), row.peerId);
  }

  presenceOfPerson(userId: string): PresenceStatus {
    return statusFor(this.presence(), userId);
  }

  /** Screen-reader label of a role. The row keeps the colour cue and the name. */
  protected readonly roleLabelKey = chatRoleLabelKey;

  protected showsResolvedName(name: string): boolean {
    return isPlaceholderPersonName(name);
  }

  /**
   * Row label: a friend group's own name, the course group room label, the counterpart name, or
   * the unknown-person fallback.
   */
  displayName(row: PanelRow): string {
    if (row.isGroup) {
      return row.title ?? this.groupRoomLabel();
    }
    return row.title ?? this.unknownPersonLabel();
  }

  /** Panel id controlled by the tab, taken from the kit so both ids always match. */
  panelIdFor(tabId: string): string {
    return this.tabs()?.panelId(tabId) ?? `${ID_PREFIX}-panel-${tabId}`;
  }

  tabIdFor(tabId: string): string {
    return this.tabs()?.tabId(tabId) ?? `${ID_PREFIX}-tab-${tabId}`;
  }
}
