import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericDropdown,
  GenericEmptyState,
  GenericInput,
  GenericListItem,
  GenericMenuItem,
} from '@2026-p4-fe/ui';

import { AppDateTimePipe } from '../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { NotebookConversation } from '../../../data-access/notebook.models';
import { DEFAULT_CONVERSATION } from '../notebook-chat/notebook-chat.component';

/** When a conversation was last used, as the history groups them. */
export type NotebookHistoryPeriod = 'today' | 'week' | 'older';

/** The conversations of one period, most recent first. */
export interface NotebookHistoryGroup {
  readonly period: NotebookHistoryPeriod;
  readonly items: readonly NotebookConversation[];
}

/** What the student can do with a conversation from its menu. */
export interface NotebookHistoryRequest {
  readonly conversation: NotebookConversation;
  readonly action: 'rename' | 'delete';
}

const DAY_MS = 24 * 60 * 60 * 1000;
const PERIODS: readonly NotebookHistoryPeriod[] = ['today', 'week', 'older'];

/** Lower case and without accents, so "examen" finds "Exámen". */
function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function periodOf(updatedAt: string, now: Date): NotebookHistoryPeriod {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const at = new Date(updatedAt).getTime();
  if (at >= startOfToday) return 'today';
  return at >= startOfToday - 6 * DAY_MS ? 'week' : 'older';
}

/**
 * The conversations whose title has `query`, grouped by when they were last used (today, the
 * last seven days, before), most recent first. Empty groups are left out.
 */
export function groupConversations(
  conversations: readonly NotebookConversation[],
  query: string,
  now: Date,
): NotebookHistoryGroup[] {
  const wanted = fold(query.trim());
  // `filter` already makes a copy, so sorting it leaves the input untouched.
  const sorted = conversations
    .filter(item => !wanted || fold(item.title).includes(wanted))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return PERIODS.map(period => ({
    period,
    items: sorted.filter(item => periodOf(item.updatedAt, now) === period),
  })).filter(group => group.items.length > 0);
}

/**
 * The history of the notebook: the default conversation, always first, and the others grouped
 * by when they were last used, with a search by title. Presentational: the page opens it in a
 * drawer, changes the conversation and does the renaming and deleting.
 */
@Component({
  selector: 'app-notebook-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AppDateTimePipe,
    GenericDropdown,
    GenericEmptyState,
    GenericInput,
    GenericListItem,
    TPipe,
  ],
  templateUrl: './notebook-history.component.html',
  styleUrl: './notebook-history.component.css',
})
export class NotebookHistoryComponent {
  private readonly i18n = inject(I18nPort);

  readonly conversations = input<readonly NotebookConversation[]>([]);
  /** Id of the conversation on screen; `''` is the default one. */
  readonly activeId = input(DEFAULT_CONVERSATION);
  readonly disabled = input(false);

  readonly pick = output<string>();
  readonly request = output<NotebookHistoryRequest>();

  protected readonly defaultId = DEFAULT_CONVERSATION;
  protected readonly query = signal('');
  protected readonly groups = computed(() =>
    groupConversations(this.conversations(), this.query(), new Date()),
  );

  protected readonly menu = computed<GenericMenuItem[]>(() => [
    { id: 'rename', label: this.i18n.t('courses.notebook.history.rename') },
    { id: 'delete', label: this.i18n.t('courses.notebook.history.delete'), danger: true },
  ]);

  protected choose(id: string): void {
    if (!this.disabled()) this.pick.emit(id);
  }

  protected onMenu(conversation: NotebookConversation, item: GenericMenuItem): void {
    this.request.emit({ conversation, action: item.id === 'delete' ? 'delete' : 'rename' });
  }
}
