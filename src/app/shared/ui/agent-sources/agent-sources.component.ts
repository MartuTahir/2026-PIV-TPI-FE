import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericDisclosure } from '@2026-p4-fe/ui';

import { TPipe } from '../../../core/i18n/t.pipe';
import { AgentCitation } from '../../agent/agent.models';

/**
 * Sources the agent cites under its answer, folded: the reader opens them to check where the
 * answer comes from. Shared by the course channel and the forums.
 */
@Component({
  selector: 'app-agent-sources',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericDisclosure, TPipe],
  templateUrl: './agent-sources.component.html',
  styleUrl: './agent-sources.component.css',
})
export class AgentSourcesComponent {
  /** Sources of the answer, in the order the agent used them. */
  readonly citations = input.required<readonly AgentCitation[]>();

  /** Names of the cited documents, once each, for the folded summary. */
  readonly documents = computed(() => [
    ...new Set(this.citations().map(citation => citation.documentName)),
  ]);
}
