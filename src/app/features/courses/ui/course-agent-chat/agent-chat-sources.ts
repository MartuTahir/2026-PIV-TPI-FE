import { AgentChatSource } from '../../data-access/agent-chat.models';

/** The sources of one unit, as the panel lists them; `unit` is `null` for those without one. */
export interface AgentChatSourceGroup {
  readonly unit: string | null;
  readonly sources: readonly AgentChatSource[];
}

const UNSELECTED_KEY = 'agent-chat-sources-unselected';

/**
 * Groups the sources by unit, keeping the order the server sends (unit in course order, then
 * name). Only consecutive sources share a group, so that order is never broken.
 */
export function groupSourcesByUnit(sources: readonly AgentChatSource[]): AgentChatSourceGroup[] {
  const groups: { unit: string | null; sources: AgentChatSource[] }[] = [];
  for (const source of sources) {
    // The server may leave out a missing unit: it is the same as `null`.
    const unit = source.unit ?? null;
    const last = groups.at(-1);
    if (last?.unit === unit) last.sources.push(source);
    else groups.push({ unit, sources: [source] });
  }
  return groups;
}

/** The sources the student unticked in a course, so a reload does not tick them again. */
export function loadUnselectedSources(
  cohortId: string,
  storage?: Pick<Storage, 'getItem'>,
): string[] {
  try {
    const raw = (storage ?? localStorage).getItem(`${UNSELECTED_KEY}:${cohortId}`);
    const ids: unknown = raw === null ? [] : JSON.parse(raw);
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    // Blocked storage (private window) or a damaged value: every source starts ticked.
    return [];
  }
}

export function saveUnselectedSources(
  cohortId: string,
  ids: Iterable<string>,
  storage?: Pick<Storage, 'setItem' | 'removeItem'>,
): void {
  const key = `${UNSELECTED_KEY}:${cohortId}`;
  const list = [...ids];
  try {
    if (list.length === 0) (storage ?? localStorage).removeItem(key);
    else (storage ?? localStorage).setItem(key, JSON.stringify(list));
  } catch {
    // Storage can be blocked (private window): the choice then lasts until reload.
  }
}
