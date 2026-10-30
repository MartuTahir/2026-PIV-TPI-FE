import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';

import { GenericIcon, GenericIconButton, GenericTooltip } from '@2026-p4-fe/ui';

import { TPipe } from '../../../core/i18n/t.pipe';
import { AgentCitation } from '../../agent/agent.models';

let nextSourcesId = 0;

/** Pause before a hover closes, so crossing the gap to the opened sources does not flicker them. */
const HOVER_CLOSE_DELAY_MS = 150;

/**
 * Sources the agent cites under its answer:
 * A compact toggle button (chevron) that reveals cited excerpts on hover or on click (pinned).
 * Shared by the course channel and the forums.
 */
@Component({
  selector: 'app-agent-sources',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericIcon, GenericIconButton, GenericTooltip, TPipe],
  templateUrl: './agent-sources.component.html',
  styleUrl: './agent-sources.component.css',
})
export class AgentSourcesComponent {
  /** Sources of the answer, in the order the agent used them. */
  readonly citations = input.required<readonly AgentCitation[]>();

  private readonly document = inject(DOCUMENT);
  private closeTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly hovered = signal(false);
  protected readonly pinned = signal(false);

  /** Whether the source excerpts are currently displayed. */
  readonly isOpen = computed(() => this.pinned() || this.hovered());

  protected readonly contentId = `agent-sources-content-${++nextSourcesId}`;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.closeTimer));

    // Escape is listened to only while the sources are open, and first (capture): it closes them
    // without also closing the panel or dialog they sit in.
    effect(onCleanup => {
      if (!this.isOpen()) {
        return;
      }
      const onKeydown = (event: KeyboardEvent): void => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          this.close();
        }
      };
      this.document.addEventListener('keydown', onKeydown, true);
      onCleanup(() => this.document.removeEventListener('keydown', onKeydown, true));
    });
  }

  onMouseEnter(): void {
    clearTimeout(this.closeTimer);
    // Touch screens emulate mouseenter on tap: there only the click (pin) opens the sources.
    if (typeof matchMedia === 'function' && !matchMedia('(hover: hover)').matches) {
      return;
    }
    this.hovered.set(true);
  }

  onMouseLeave(): void {
    clearTimeout(this.closeTimer);
    this.closeTimer = setTimeout(() => this.hovered.set(false), HOVER_CLOSE_DELAY_MS);
  }

  /** Toggles pinned open/closed on click/tap/keyboard Enter/Space. */
  togglePin(): void {
    if (this.pinned()) {
      this.close();
    } else {
      this.pinned.set(true);
    }
  }

  private close(): void {
    clearTimeout(this.closeTimer);
    this.pinned.set(false);
    this.hovered.set(false);
  }
}
