import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge, GenericSpinner } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { AgentSourcesComponent } from '../../../../shared/agent/agent-sources/agent-sources.component';
import { AgentNote } from '../../data-access/community.models';

/**
 * A note of the course @agente in a forum thread: its answer with its sources, a "writing"
 * line while it is being prepared, or why it did not answer. It is not an answer of the
 * thread, so it has no votes and cannot be accepted.
 */
@Component({
  selector: 'app-agent-note',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericBadge, GenericSpinner, TPipe, AgentSourcesComponent],
  templateUrl: './agent-note.component.html',
  styleUrl: './agent-note.component.css',
})
export class AgentNoteComponent {
  readonly note = input.required<AgentNote>();

  /** The note has text to show: an answer or the abstention of the agent. */
  readonly hasText = computed(
    () => this.note().status === 'READY' && !!this.note().contentMarkdown?.trim(),
  );

  /** i18n key of the line shown instead of a text. */
  readonly statusKey = computed(() => `community.agentNote.status.${this.note().status}`);
}
