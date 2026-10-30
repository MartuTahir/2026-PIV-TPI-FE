import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge, GenericCard, GenericSpinner } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { stripInlineCitations } from '../../../../shared/agent/agent.models';
import { AgentSourcesComponent } from '../../../../shared/ui/agent-sources/agent-sources.component';
import {
  AGENT_NOTE_STATUSES,
  AgentNote,
  AgentNoteStatus,
} from '../../data-access/community.models';

/**
 * A note of the course @agente in a forum thread: its answer with its sources, a "writing"
 * line while it is being prepared, or why it did not answer. It is not an answer of the
 * thread, so it has no votes and cannot be accepted.
 */
@Component({
  selector: 'app-agent-note',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericBadge, GenericCard, GenericSpinner, TPipe, AgentSourcesComponent],
  templateUrl: './agent-note.component.html',
  styleUrl: './agent-note.component.css',
})
export class AgentNoteComponent {
  readonly note = input.required<AgentNote>();

  /** Status of the note; one this screen does not know is shown as a failure. */
  readonly status = computed<AgentNoteStatus>(
    () => AGENT_NOTE_STATUSES.find(status => status === this.note().status) ?? 'FAILED',
  );

  /** The answer without its inline `(ver archivo.pdf)`: the sources are listed below it. */
  readonly text = computed(() => {
    const { contentMarkdown, citations } = this.note();
    const content = contentMarkdown ?? '';
    return (citations?.length ?? 0) > 0 ? stripInlineCitations(content, citations) : content;
  });

  /** The note has text to show: an answer or the abstention of the agent. */
  readonly hasText = computed(() => this.status() === 'READY' && this.text().trim().length > 0);

  /** i18n key of the line shown instead of a text. */
  readonly statusKey = computed(() => `community.agentNote.status.${this.status()}`);
}
