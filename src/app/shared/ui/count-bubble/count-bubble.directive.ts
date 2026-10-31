import { Directive, booleanAttribute, input } from '@angular/core';

/** Offset that puts the bubble on the top-right corner of an icon-sized trigger. */
const CORNER_OFFSET = '-0.375rem';

/**
 * Soft blue count bubble for unread or pending counters (bell, chat, inboxes). Use it on a
 * `<generic-badge tone="danger">`: it repaints the kit's soft danger chip with a tint of the
 * accent, its border and the regular text, so the number reads well in every theme and the
 * bubble still shows. A count is not an error: red stays for what is urgent. Status chips keep
 * the plain soft badge.
 *
 * With `corner`, the bubble sits on the top-right corner of its nearest positioned ancestor,
 * which must be the icon-sized trigger (give it `position: relative`).
 *
 * Stopgap until the kit ships a solid appearance for GenericBadge (ui-kit#177).
 */
@Directive({
  selector: 'generic-badge[appCountBubble]',
  host: {
    style:
      '--badge-danger-bg: color-mix(in srgb, var(--accent-primary) 30%, var(--bg-surface)); ' +
      '--badge-danger-border: var(--accent-primary); ' +
      '--badge-danger-text: var(--text-primary); ' +
      'font-variant-numeric: tabular-nums;',
    '[style.position]': 'corner() ? "absolute" : null',
    '[style.top]': 'corner() ? cornerOffset : null',
    '[style.right]': 'corner() ? cornerOffset : null',
    '[style.pointer-events]': 'corner() ? "none" : null',
  },
})
export class CountBubbleDirective {
  /** Pins the bubble on the top-right corner of the trigger it decorates. */
  readonly corner = input(false, { transform: booleanAttribute });

  protected readonly cornerOffset = CORNER_OFFSET;
}
