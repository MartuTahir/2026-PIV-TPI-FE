import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Directive, effect, inject, untracked } from '@angular/core';
import { GenericPagination } from '@2026-p4-fe/ui';

/**
 * Announces the range a `GenericPagination` shows ("Mostrando 13–24 de 87 desafíos") each time
 * the page or the page size changes.
 *
 * The summary of the kit's paginator is not a live region, so a screen reader user who activates
 * "next" gets no sign that the list changed. This says the same text that is on screen, built from
 * the labels the page already passes to the paginator (so it is translated and needs no keys of
 * its own), politely and once per change.
 *
 * It stays silent on the first render and when only the total changes (the data arriving), so it
 * never speaks without a user action. Use it as `<generic-pagination appAnnouncePagination ...>`.
 */
@Directive({ selector: 'generic-pagination[appAnnouncePagination]' })
export class AnnouncePaginationDirective {
  private readonly pagination = inject(GenericPagination, { self: true });
  private readonly announcer = inject(LiveAnnouncer);

  /** `page:size` of the previous run; `null` before the first one, so the first render is silent. */
  private lastKey: string | null = null;

  constructor() {
    effect(() => {
      const key = `${this.pagination.current()}:${this.pagination.pageSize()}`;
      const message = this.summary();
      untracked(() => {
        const previous = this.lastKey;
        this.lastKey = key;
        if (previous === null || previous === key || this.pagination.total() === 0) return;
        void this.announcer.announce(message, 'polite');
      });
    });
  }

  /** The same summary the paginator draws, as plain text. */
  private summary(): string {
    const pagination = this.pagination;
    const custom = pagination.summaryText();
    if (custom) return custom;
    return [
      pagination.showingLabel(),
      `${pagination.from()}–${pagination.to()}`,
      pagination.ofLabel(),
      pagination.total(),
      pagination.noun(),
    ]
      .filter(part => part !== '')
      .join(' ');
  }
}
