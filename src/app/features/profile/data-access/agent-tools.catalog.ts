import { AgentScope } from './agent-access.models';

/** Areas the tool catalog is grouped by, in display order. */
export const AGENT_TOOL_GROUP_IDS = [
  'course',
  'courseDrafts',
  'courseImport',
  'questionBank',
  'challenges',
  'rubrics',
] as const;

export type AgentToolGroupId = (typeof AGENT_TOOL_GROUP_IDS)[number];

/** Scopes the deployed tools require. */
export type AgentToolScope = Extract<AgentScope, 'agent.read' | 'agent.draft'>;

/** One MCP tool as the catalog shows it. Its description lives in i18n (`descriptionKey`). */
export interface AgentTool {
  /** Name the MCP server publishes (`@McpTool(name = ...)` in tpi-mcp). */
  readonly name: string;
  /** Scope the tool requires: `agent.read` tools only read, `agent.draft` tools create drafts. */
  readonly scope: AgentToolScope;
  readonly group: AgentToolGroupId;
  /** `profile.agentAccess.install.tools.items.<camelCaseName>`. */
  readonly descriptionKey: string;
}

/**
 * The tools deployed today (tpi-mcp 23a2c58: ReadTools 18 with `agent.read`, DraftTools 8 with
 * `agent.draft`). To add a tool once it is deployed: add one row here (name, scope, group) and its
 * `items.<camelCaseName>` description in es, en and pt.
 */
// prettier-ignore
const DEPLOYED_TOOLS: readonly (readonly [string, AgentToolScope, AgentToolGroupId])[] = [
  // name                          scope          group
  ['list_course_bases',            'agent.read',  'course'],
  ['list_my_cohorts',              'agent.read',  'course'],
  ['get_cohort',                   'agent.read',  'course'],
  ['list_sections',                'agent.read',  'course'],
  ['list_contents',                'agent.read',  'course'],
  ['create_cohort_draft',          'agent.draft', 'courseDrafts'],
  ['create_hidden_section',        'agent.draft', 'courseDrafts'],
  ['create_link_content',          'agent.draft', 'courseDrafts'],
  ['validate_course_import',       'agent.draft', 'courseImport'],
  ['import_course',                'agent.draft', 'courseImport'],
  ['get_course_import',            'agent.read',  'courseImport'],
  ['list_course_imports',          'agent.read',  'courseImport'],
  ['search_items',                 'agent.read',  'questionBank'],
  ['get_item',                     'agent.read',  'questionBank'],
  ['create_item',                  'agent.draft', 'questionBank'],
  ['create_items',                 'agent.draft', 'questionBank'],
  ['list_challenges',              'agent.read',  'challenges'],
  ['get_challenge',                'agent.read',  'challenges'],
  ['get_theoretical_content',      'agent.read',  'challenges'],
  ['create_theoretical_challenge', 'agent.draft', 'challenges'],
  ['get_rubric',                   'agent.read',  'rubrics'],
  ['list_evaluation_profiles',     'agent.read',  'rubrics'],
  ['get_criteria_catalog',         'agent.read',  'rubrics'],
  ['get_criteria_presets',         'agent.read',  'rubrics'],
  ['get_technology_catalog',       'agent.read',  'rubrics'],
  ['validate_rubric',              'agent.read',  'rubrics'],
];

/** `list_course_bases` → `listCourseBases`, the i18n key segment of a tool. */
export function toolKey(name: string): string {
  return name.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

export const AGENT_TOOLS: readonly AgentTool[] = DEPLOYED_TOOLS.map(([name, scope, group]) => ({
  name,
  scope,
  group,
  descriptionKey: `profile.agentAccess.install.tools.items.${toolKey(name)}`,
}));

/** Lower case without accents, so "creá" finds "crea" and the other way round. */
export function normalizeSearch(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** A group of the catalog with the tools that pass the current filter. */
export interface AgentToolGroupView {
  readonly id: AgentToolGroupId;
  readonly tools: readonly AgentTool[];
}

/**
 * Tools that match the scope (empty = all) and the query, by name or by translated description,
 * grouped in catalog order. Groups left without tools are dropped.
 */
export function filterAgentTools(
  tools: readonly AgentTool[],
  scope: AgentToolScope | '',
  query: string,
  describe: (tool: AgentTool) => string,
): AgentToolGroupView[] {
  const needle = normalizeSearch(query.trim());
  const matches = tools.filter(
    tool =>
      (!scope || tool.scope === scope) &&
      (!needle ||
        normalizeSearch(tool.name).includes(needle) ||
        normalizeSearch(describe(tool)).includes(needle)),
  );
  return AGENT_TOOL_GROUP_IDS.map(id => ({
    id,
    tools: matches.filter(tool => tool.group === id),
  })).filter(group => group.tools.length > 0);
}
