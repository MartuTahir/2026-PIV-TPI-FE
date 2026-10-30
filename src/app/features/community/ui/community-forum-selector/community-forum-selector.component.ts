import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
} from '@angular/core';

import { GenericIcon, GenericListItem } from '@2026-p4-fe/ui';

import { VisionColorPipe } from '../../../../core/a11y/vision-color.pipe';
import { TPipe } from '../../../../core/i18n';
import { Forum } from '../../data-access/community.models';

let nextInstanceId = 0;

/**
 * Presentational «Foros» navigation: one list item per forum of the community, archived ones
 * included and marked with text. Activating one emits its id; the page turns it into `?foro=`.
 * Activating the selected one again emits `''`, back to «All forums».
 * Forum management controls are projected next to the heading with the `actions` attribute.
 */
@Component({
  selector: 'app-community-forum-selector',
  standalone: true,
  imports: [GenericIcon, GenericListItem, TPipe, VisionColorPipe],
  templateUrl: './community-forum-selector.component.html',
  styleUrl: './community-forum-selector.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityForumSelectorComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly headingId = `community-forum-nav-${nextInstanceId++}`;

  readonly forums = input.required<Forum[]>();
  readonly selectedForumId = input<string | null>(null);

  /** Color of the cohort for the accent of the rows, or null for the primary token. */
  readonly accent = input<string | null>(null);

  readonly forumSelected = output<string>();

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
    // TODO(ui-kit#221): replace with the kit's current/active input on GenericListItem. Until then
    // the selected row's own button carries aria-current, mirroring the `is-selected` class.
    afterRenderEffect({
      write: () => {
        this.resolvedActiveId();
        const rows = this.host.nativeElement.querySelectorAll('generic-list-item');
        rows.forEach(row => {
          const button = row.querySelector('button');
          if (row.classList.contains('is-selected')) button?.setAttribute('aria-current', 'page');
          else button?.removeAttribute('aria-current');
        });
      },
    });
  }
}
