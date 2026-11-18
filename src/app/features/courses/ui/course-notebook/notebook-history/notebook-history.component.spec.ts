import { describe, expect, it } from 'vitest';

import { NotebookConversation } from '../../../data-access/notebook.models';
import { groupConversations } from './notebook-history.component';

const NOW = new Date(2026, 10, 16, 15, 0);

function conversation(id: string, title: string, daysAgo: number): NotebookConversation {
  const at = new Date(NOW.getTime() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
  return { id, title, createdAt: at, updatedAt: at };
}

describe('groupConversations', () => {
  const list = [
    conversation('old', 'Dudas de patrones', 20),
    conversation('today', 'Repaso para el parcial', 0),
    conversation('week', 'TP 3 · Signals', 3),
    conversation('today-2', 'Exámen final', 0.1),
  ];

  it('groups by when they were last used, most recent first, leaving empty periods out', () => {
    const groups = groupConversations(list, '', NOW);
    expect(groups.map(group => [group.period, group.items.map(item => item.id)])).toEqual([
      ['today', ['today', 'today-2']],
      ['week', ['week']],
      ['older', ['old']],
    ]);
    expect(groupConversations([list[0]], '', NOW).map(group => group.period)).toEqual(['older']);
  });

  it('finds by title ignoring case and accents', () => {
    const groups = groupConversations(list, '  EXAMEN ', NOW);
    expect(groups.flatMap(group => group.items.map(item => item.id))).toEqual(['today-2']);
    expect(groupConversations(list, 'nada', NOW)).toEqual([]);
  });
});
