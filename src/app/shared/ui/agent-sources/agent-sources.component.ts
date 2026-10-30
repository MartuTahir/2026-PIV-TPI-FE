import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { GenericIcon, GenericIconButton, GenericTooltip } from '@2026-p4-fe/ui';

import { TPipe } from '../../../core/i18n/t.pipe';
import { AgentCitation } from '../../agent/agent.models';

let nextSourcesId = 0;

/**
 * Sources the agent cites under its answer:
 * A compact toggle button (chevron) that reveals cited excerpts on hover or on click (pinned).
 * Shared by the course channel and the forums.
 */
@Component({
  selector: 'app-agent-sources',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'onEscape()' },
  imports: [GenericIcon, GenericIconButton, GenericTooltip, TPipe],
  templateUrl: './agent-sources.component.html',
  styleUrl: './agent-sources.component.css',
})
export class AgentSourcesComponent {
  /** Sources of the answer, in the order the agent used them. */
  readonly citations = input.required<readonly AgentCitation[]>();

  protected readonly hovered = signal(false);
  protected readonly pinned = signal(false);

  /** Whether the source excerpts are currently displayed. */
  readonly isOpen = computed(() => this.pinned() || this.hovered());

  protected readonly contentId = `agent-sources-content-${++nextSourcesId}`;

  onMouseEnter(): void {
    // Touch screens emulate mouseenter on tap: there only the click (pin) opens the sources.
    if (typeof matchMedia === 'function' && !matchMedia('(hover: hover)').matches) {
      return;
    }
    this.hovered.set(true);
  }

  onMouseLeave(): void {
    this.hovered.set(false);
  }

  /** Toggles pinned open/closed on click/tap/keyboard Enter/Space. */
  togglePin(): void {
    if (this.pinned()) {
      this.pinned.set(false);
      this.hovered.set(false);
    } else {
      this.pinned.set(true);
    }
  }

  onEscape(): void {
    if (this.isOpen()) {
      this.pinned.set(false);
      this.hovered.set(false);
    }
  }
}
