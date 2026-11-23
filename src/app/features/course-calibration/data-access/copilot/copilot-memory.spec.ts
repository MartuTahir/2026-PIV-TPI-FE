import { afterEach, describe, expect, it } from 'vitest';

import { clearCopilotPointer, readCopilotPointer, writeCopilotPointer } from './copilot-memory';

describe('copilot memory', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('keeps the conversation and its draft per course and challenge', () => {
    writeCopilotPointer('c-1', null, { conversationId: 's-course', draftId: null });
    writeCopilotPointer('c-1', 'ch-1', { conversationId: 's-challenge', draftId: 'draft-1' });

    expect(readCopilotPointer('c-1', null)).toEqual({ conversationId: 's-course', draftId: null });
    expect(readCopilotPointer('c-1', 'ch-1')).toEqual({
      conversationId: 's-challenge',
      draftId: 'draft-1',
    });
    expect(readCopilotPointer('c-2', null)).toBeNull();
  });

  it('forgets one conversation without touching the others', () => {
    writeCopilotPointer('c-1', null, { conversationId: 's-course', draftId: 'draft-1' });

    clearCopilotPointer('c-1', null);

    expect(readCopilotPointer('c-1', null)).toBeNull();
  });

  it('ignores unreadable or malformed values', () => {
    localStorage.setItem('copilot-pointer:c-1:course', '{not json');
    expect(readCopilotPointer('c-1', null)).toBeNull();

    localStorage.setItem('copilot-pointer:c-1:course', JSON.stringify({ draftId: 'draft-1' }));
    expect(readCopilotPointer('c-1', null)).toBeNull();
  });
});
