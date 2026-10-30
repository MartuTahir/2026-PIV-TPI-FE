import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import {
  GenericButtonStyle,
  GenericDrawer,
  GenericEmptyState,
  GenericSearchField,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../core/i18n';
import { FeedTag } from '../../data-access/feed.models';

/** Tags shown inline; the rest is one click away in the drawer. */
export const TAG_EXPLORER_INLINE_COUNT = 6;

/**
 * A short list of tags (the top {@link TAG_EXPLORER_INLINE_COUNT}) and, when there are more, a
 * «Ver todos (N)» button that opens a drawer with every tag, a filter field and the usage count.
 * Picking a tag, inline or in the drawer, emits it and closes the drawer. Presentational.
 */
@Component({
  selector: 'app-community-tag-explorer',
  imports: [
    GenericButtonStyle,
    GenericDrawer,
    GenericEmptyState,
    GenericSearchField,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './community-tag-explorer.component.html',
  styleUrl: './community-tag-explorer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityTagExplorerComponent {
  /** Tags by total usage, most used first. */
  readonly tags = input<FeedTag[]>([]);
  /** Title of the drawer (the block heading). */
  readonly heading = input.required<string>();
  /** Shows the position of each tag (trending); popular tags leave it out. */
  readonly ranked = input(false);

  /** The tag the person picked, to filter the feed. */
  readonly tagSelected = output<string>();

  protected readonly isOpen = signal(false);
  /** Text of the filter field. */
  readonly query = signal('');

  protected readonly inline = computed(() => this.tags().slice(0, TAG_EXPLORER_INLINE_COUNT));
  protected readonly hasMore = computed(() => this.tags().length > TAG_EXPLORER_INLINE_COUNT);

  protected readonly filtered = computed(() => {
    const term = this.query().trim().toLowerCase();
    if (!term) return this.tags();
    return this.tags().filter(tag => tag.name.toLowerCase().includes(term));
  });

  protected open(): void {
    this.query.set('');
    this.isOpen.set(true);
  }

  protected close(): void {
    this.isOpen.set(false);
  }

  protected pick(tag: FeedTag): void {
    this.isOpen.set(false);
    this.tagSelected.emit(tag.name);
  }
}
