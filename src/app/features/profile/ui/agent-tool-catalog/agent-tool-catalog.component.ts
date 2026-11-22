import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericIcon,
  GenericListItem,
  GenericSearchField,
  GenericSectionCard,
  GenericSegmentedOption,
  GenericSegmented,
  GenericText,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  AGENT_TOOLS,
  AgentTool,
  AgentToolScope,
  filterAgentTools,
} from '../../data-access/agent-tools.catalog';
import { AGENT_SCOPE_BADGES } from '../agent-scope-badge';

/** What the agent is refused even when asked, in the order the catalog lists it. */
const CANNOT_KEYS = [
  'publish',
  'edit',
  'visible',
  'market',
  'grade',
  'files',
  'settings',
  'accounts',
];

/**
 * The tools an agent can call through the MCP server, searchable and filtered by scope, and the
 * things it can never do. The groups stay folded unless the person is searching.
 */
@Component({
  selector: 'app-agent-tool-catalog',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericEmptyState,
    GenericIcon,
    GenericListItem,
    GenericSearchField,
    GenericSectionCard,
    GenericSegmented,
    GenericText,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './agent-tool-catalog.component.html',
  styleUrl: './agent-tool-catalog.component.css',
})
export class AgentToolCatalogComponent {
  private readonly i18n = inject(I18nPort);

  /** The catalog; the deployed tools by default. */
  readonly tools = input<readonly AgentTool[]>(AGENT_TOOLS);

  protected readonly query = signal('');
  protected readonly scope = signal<AgentToolScope | ''>('');
  protected readonly badges = AGENT_SCOPE_BADGES;
  protected readonly cannotKeys = CANNOT_KEYS;

  protected readonly total = computed(() => this.tools().length);

  /** A group opens on its own only while there is text in the search. */
  protected readonly searching = computed(() => this.query().trim() !== '');

  protected readonly scopeOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    const count = (scope: AgentToolScope): number =>
      this.tools().filter(tool => tool.scope === scope).length;
    return [
      {
        value: '',
        label: this.i18n.t('profile.agentAccess.install.tools.all'),
        count: this.total(),
      },
      {
        value: 'agent.read',
        label: this.i18n.t(AGENT_SCOPE_BADGES['agent.read'].labelKey),
        count: count('agent.read'),
      },
      {
        value: 'agent.draft',
        label: this.i18n.t(AGENT_SCOPE_BADGES['agent.draft'].labelKey),
        count: count('agent.draft'),
      },
    ];
  });

  protected readonly groups = computed(() => {
    this.i18n.lang();
    return filterAgentTools(this.tools(), this.scope(), this.query(), tool =>
      this.i18n.t(tool.descriptionKey),
    );
  });

  protected readonly shown = computed(() =>
    this.groups().reduce((sum, group) => sum + group.tools.length, 0),
  );

  protected selectScope(value: string): void {
    this.scope.set(value === 'agent.read' || value === 'agent.draft' ? value : '');
  }

  protected clearFilters(): void {
    this.query.set('');
    this.scope.set('');
  }
}
