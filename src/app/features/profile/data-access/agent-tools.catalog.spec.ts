import { describe, expect, it } from 'vitest';

import en from '../../../../assets/i18n/en.json';
import es from '../../../../assets/i18n/es.json';
import pt from '../../../../assets/i18n/pt.json';
import {
  AGENT_TOOL_GROUP_IDS,
  AGENT_TOOLS,
  AgentTool,
  filterAgentTools,
  normalizeSearch,
  toolKey,
} from './agent-tools.catalog';

/** `@McpTool` names of tpi-mcp at the deployed commit 23a2c58 (ReadTools + DraftTools). */
const DEPLOYED = [
  'create_cohort_draft',
  'create_hidden_section',
  'create_item',
  'create_items',
  'create_link_content',
  'create_theoretical_challenge',
  'get_challenge',
  'get_cohort',
  'get_course_import',
  'get_criteria_catalog',
  'get_criteria_presets',
  'get_item',
  'get_rubric',
  'get_technology_catalog',
  'get_theoretical_content',
  'import_course',
  'list_challenges',
  'list_contents',
  'list_course_bases',
  'list_course_imports',
  'list_evaluation_profiles',
  'list_my_cohorts',
  'list_sections',
  'search_items',
  'validate_course_import',
  'validate_rubric',
];

/** Mirrors the DraftTools class of tpi-mcp: every other tool needs only `agent.read`. */
const DRAFT = [
  'create_cohort_draft',
  'create_hidden_section',
  'create_item',
  'create_items',
  'create_link_content',
  'create_theoretical_challenge',
  'import_course',
  'validate_course_import',
];

function lookup(dictionary: unknown, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined,
      dictionary,
    );
}

const describeFromSpanish = (tool: AgentTool): string => String(lookup(es, tool.descriptionKey));

describe('agent tool catalog', () => {
  it('lists exactly the 26 deployed tools, 18 to read and 8 to draft', () => {
    expect(AGENT_TOOLS.map(tool => tool.name).sort()).toEqual(DEPLOYED);
    expect(AGENT_TOOLS.filter(tool => tool.scope === 'agent.read')).toHaveLength(18);
    expect(
      AGENT_TOOLS.filter(tool => tool.scope === 'agent.draft')
        .map(tool => tool.name)
        .sort(),
    ).toEqual(DRAFT);
  });

  it('describes every tool and names every group in es, en and pt', () => {
    for (const dictionary of [es, en, pt]) {
      for (const tool of AGENT_TOOLS) {
        expect(typeof lookup(dictionary, tool.descriptionKey), tool.descriptionKey).toBe('string');
      }
      for (const id of AGENT_TOOL_GROUP_IDS) {
        const key = `profile.agentAccess.install.tools.groups.${id}`;
        expect(typeof lookup(dictionary, key), key).toBe('string');
      }
    }
  });

  it('turns a tool name into its i18n key segment', () => {
    expect(toolKey('list_course_bases')).toBe('listCourseBases');
    expect(toolKey('get_item')).toBe('getItem');
  });

  it('ignores case and accents when searching', () => {
    expect(normalizeSearch('Creá RÚBRICA')).toBe('crea rubrica');
  });

  it('keeps every group, in catalog order, without a filter', () => {
    const groups = filterAgentTools(AGENT_TOOLS, '', '', describeFromSpanish);
    expect(groups.map(group => group.id)).toEqual([...AGENT_TOOL_GROUP_IDS]);
    expect(groups.reduce((sum, group) => sum + group.tools.length, 0)).toBe(26);
  });

  it('filters by scope and drops the groups left empty', () => {
    const groups = filterAgentTools(AGENT_TOOLS, 'agent.draft', '', describeFromSpanish);
    expect(groups.reduce((sum, group) => sum + group.tools.length, 0)).toBe(8);
    expect(groups.map(group => group.id)).not.toContain('rubrics');
  });

  it('searches the name and the translated description', () => {
    const byName = filterAgentTools(AGENT_TOOLS, '', 'get_rubric', describeFromSpanish);
    expect(byName.flatMap(group => group.tools).map(tool => tool.name)).toEqual(['get_rubric']);

    const byText = filterAgentTools(AGENT_TOOLS, 'agent.draft', 'pregunta', describeFromSpanish);
    expect(byText.flatMap(group => group.tools).map(tool => tool.name)).toEqual([
      'create_item',
      'create_items',
      'create_theoretical_challenge',
    ]);
  });

  it('returns no group when nothing matches', () => {
    expect(filterAgentTools(AGENT_TOOLS, '', 'zzz', describeFromSpanish)).toEqual([]);
  });
});
