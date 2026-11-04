import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericButtonStyle,
  GenericDropdown,
  GenericIcon,
  GenericListItem,
  GenericMenuItem,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { VisionColorPipe } from '../../../../core/a11y/vision-color.pipe';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { Forum } from '../../data-access/community.models';
import { ForumActionRequest, forumMenuItems, forumMenuLabel } from './forum-menu';

let nextInstanceId = 0;

/** Forums listed before «Ver todos»; the rest stay one click away. */
const COLLAPSED_FORUM_LIMIT = 8;

/** Control of a row that can hold the focus again after the row moved. */
type MoveControl = 'handle' | 'up' | 'down';

/** Which control to try first and where to fall back when it ended up disabled (top or bottom). */
const FOCUS_FALLBACKS: Record<MoveControl, readonly MoveControl[]> = {
  handle: ['handle', 'down', 'up'],
  up: ['up', 'down', 'handle'],
  down: ['down', 'up', 'handle'],
};

/**
 * Presentational «Foros» navigation: one list item per forum of the community, archived ones
 * included and marked with text. Activating one emits its id; the page turns it into `?foro=`.
 * Activating the selected one again emits `''`, back to «All forums».
 * Forum management controls are projected next to the heading with the `actions` attribute.
 *
 * A long list (more than 8 forums) shows its first 8 rows and a «Ver todos (N)» button that expands
 * it in place («Ver menos» collapses it). The selected forum is always listed: when it is beyond the
 * first 8 it is shown right after them, out of server order, while the list is collapsed. The
 * reorder mode always lists every forum and hides that button.
 *
 * With `manageable` every row gets its own ⋮ menu (edit, archive or restore, delete) in its trailing
 * slot; picking an entry emits `forumAction` with the forum of that row and never selects it.
 *
 * With `sortable` a ⋮ menu next to the projected actions offers «Ordenar foros». It turns on the
 * reorder mode: each row shows a drag handle in place of its icon plus move up / move down buttons
 * (the keyboard and screen reader alternative), the row menus are hidden, a click on a row no
 * longer selects it, and every move is announced. The header then shows a ✓ button that ends the
 * mode, which also ends as soon as `sortable` turns off.
 * The component never reorders by itself: each move emits the full ordered id list through
 * `orderChanged` and the parent decides what to render (so a failed save can go back).
 */
@Component({
  selector: 'app-community-forum-selector',
  standalone: true,
  imports: [
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    GenericButtonStyle,
    GenericDropdown,
    GenericIcon,
    GenericListItem,
    GenericTooltip,
    TPipe,
    VisionColorPipe,
  ],
  templateUrl: './community-forum-selector.component.html',
  styleUrl: './community-forum-selector.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityForumSelectorComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nPort);

  protected readonly headingId = `community-forum-nav-${nextInstanceId++}`;
  /** Id of the list, referenced by `aria-controls` of the «Ver todos» button. */
  protected readonly listId = `community-forum-list-${nextInstanceId++}`;

  readonly forums = input.required<Forum[]>();
  readonly selectedForumId = input<string | null>(null);

  /** Color of the cohort for the accent of the rows, or null for the primary token. */
  readonly accent = input<string | null>(null);

  /**
   * Shows the ⋮ menu of each row (edit, archive or restore, delete). The page grants it to staff
   * of a writable community; without it the rows are plain.
   */
  readonly manageable = input(false);

  /** Offers «Ordenar foros» and, once chosen, the reorder controls. Off keeps the plain list. */
  readonly sortable = input(false);

  /** True while the new order is being saved: the reorder controls are disabled. */
  readonly busy = input(false);

  readonly forumSelected = output<string>();

  /** An entry of a row menu was picked; the forum is the one of that row, selected or not. */
  readonly forumAction = output<ForumActionRequest>();

  /** The full list of forum ids, archived ones included, in the order the person asked for. */
  readonly orderChanged = output<string[]>();

  /** Reordering only makes sense with at least two forums. */
  protected readonly canSort = computed(() => this.sortable() && this.forums().length > 1);

  /**
   * Reorder mode. It starts off, and goes back to off whenever reordering becomes available or
   * unavailable (`sortable` flips, or the list drops under two forums).
   */
  protected readonly reordering = linkedSignal<boolean, boolean>({
    source: this.canSort,
    computation: () => false,
  });

  protected readonly dragDisabled = computed(() => !this.reordering() || this.busy());

  /** «Ver todos» state of a long list. */
  protected readonly expanded = signal(false);

  /** The button is for a long list, and not while reordering (that mode lists every forum). */
  protected readonly showAllToggle = computed(
    () => this.forums().length > COLLAPSED_FORUM_LIMIT && !this.reordering(),
  );

  /**
   * Forums rendered as rows. Reordering works on the full list, so the reorder mode (whose move
   * buttons and drops use the index of the row) always gets every forum; the collapsed list keeps
   * the first rows plus the selected forum when it is further down.
   */
  protected readonly visibleForums = computed<Forum[]>(() => {
    const all = this.forums();
    if (this.reordering() || this.expanded() || all.length <= COLLAPSED_FORUM_LIMIT) return all;
    const head = all.slice(0, COLLAPSED_FORUM_LIMIT);
    const activeId = this.resolvedActiveId();
    const selected = all.slice(COLLAPSED_FORUM_LIMIT).find(forum => forum.id === activeId);
    return selected ? [...head, selected] : head;
  });

  /** Row menus are for the plain list: the reorder mode swaps them for the handle and arrows. */
  protected readonly showRowMenus = computed(() => this.manageable() && !this.reordering());

  /** Menu entries and accessible name of each row, by forum id. */
  protected readonly rowMenus = computed(() => {
    this.i18n.lang();
    return new Map(
      this.forums().map(forum => [
        forum.id,
        { label: forumMenuLabel(this.i18n, forum), items: forumMenuItems(this.i18n, forum) },
      ]),
    );
  });

  /** Last move, for the live region. */
  protected readonly announcement = signal('');

  /** Control to focus once the parent has applied the move (a moved row can lose the focus). */
  private pendingFocus: { id: string; control: MoveControl } | null = null;

  /**
   * Selected forum id. No selection is the «All forums» view, so no row is current; an id that is
   * no longer listed falls back to the first forum.
   */
  readonly resolvedActiveId = computed<string>(() => {
    const selected = this.selectedForumId();
    const list = this.forums();
    if (!selected) return '';
    if (list.some(f => f.id === selected)) {
      return selected;
    }
    return list[0]?.id ?? '';
  });

  constructor() {
    // The parent applies the new order (and may keep `busy` on while it saves): once it is idle,
    // the focus goes back to the control the person used, on the row that moved.
    effect(() => {
      this.forums();
      const busy = this.busy();
      const pending = this.pendingFocus;
      if (!pending || busy) return;
      this.pendingFocus = null;
      afterNextRender(() => this.focusControl(pending.id, pending.control), {
        injector: this.injector,
      });
    });

    // TODO(ui-kit#221): replace with the kit's current/active input on GenericListItem. Until then
    // the selected row's own button carries aria-current, mirroring the `is-selected` class. The
    // row button is the direct child button of the row: the reorder controls sit deeper (and the kit
    // draws no row button at all while the reorder mode is on, so it is read again when that changes).
    afterRenderEffect({
      write: () => {
        this.resolvedActiveId();
        this.reordering();
        const rows = this.host.nativeElement.querySelectorAll('generic-list-item');
        rows.forEach(row => {
          const button = row.querySelector(':scope > button');
          if (row.classList.contains('is-selected')) button?.setAttribute('aria-current', 'page');
          else button?.removeAttribute('aria-current');
        });
      },
    });
  }

  protected toggleExpanded(): void {
    this.expanded.update(value => !value);
  }

  protected startReordering(): void {
    this.setReordering(true);
  }

  protected finishReordering(): void {
    this.setReordering(false);
  }

  private setReordering(on: boolean): void {
    this.reordering.set(on);
    this.announcement.set(
      this.i18n.t(on ? 'community.forums.reorder.modeOn' : 'community.forums.reorder.modeOff'),
    );
    // The header toggle stays the same button across the switch: keep the focus on it.
    afterNextRender(
      () => {
        this.host.nativeElement.querySelector<HTMLElement>('[data-action="reorder"]')?.focus();
      },
      { injector: this.injector },
    );
  }

  protected onRowMenuSelect(item: GenericMenuItem, forum: Forum): void {
    this.forumAction.emit({ action: item.id as ForumActionRequest['action'], forum });
  }

  /** In the reorder mode a click on a row does nothing: the selected forum stays as it is. */
  protected selectForum(forumId: string): void {
    if (this.reordering()) return;
    this.forumSelected.emit(forumId === this.resolvedActiveId() ? '' : forumId);
  }

  protected moveUp(index: number): void {
    this.move(index, index - 1, 'up');
  }

  protected moveDown(index: number): void {
    this.move(index, index + 1, 'down');
  }

  protected onDrop(event: CdkDragDrop<Forum[]>): void {
    this.move(event.previousIndex, event.currentIndex, 'handle');
  }

  private move(from: number, to: number, control: MoveControl): void {
    const list = this.forums();
    const moved = list[from];
    if (this.dragDisabled() || !moved || from === to || to < 0 || to >= list.length) return;

    const next = [...list];
    moveItemInArray(next, from, to);
    this.pendingFocus = { id: moved.id, control };
    this.announcement.set(
      this.i18n.t('community.forums.reorder.moved', {
        title: moved.title,
        position: to + 1,
        total: list.length,
      }),
    );
    this.orderChanged.emit(next.map(forum => forum.id));
  }

  private focusControl(forumId: string, control: MoveControl): void {
    const controls = Array.from(
      this.host.nativeElement.querySelectorAll<HTMLButtonElement>('[data-forum-control]'),
    );
    for (const candidate of FOCUS_FALLBACKS[control]) {
      const key = `${forumId}:${candidate}`;
      const target = controls.find(el => el.dataset['forumControl'] === key);
      if (target && !target.disabled) {
        target.focus();
        return;
      }
    }
  }
}
