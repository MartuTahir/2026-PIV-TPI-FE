import '@angular/compiler';
import { Injector, runInInjectionContext } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { of, throwError } from 'rxjs';

import { I18nPort } from '../../../core/i18n/i18n.port';
import { LoggerService } from '../../../core/logger/logger.service';
import { AgentNote, PostDetail } from './community.models';
import { CommunityService } from './community.service';
import { AGENT_MAX_CHECKS, ThreadAgentCoordinator } from './thread-agent';

describe('ThreadAgentCoordinator', () => {
  let coordinator: ThreadAgentCoordinator;
  let mockCommunityService: {
    getPostThread: ReturnType<typeof vi.fn>;
  };
  let mockLogger: {
    warn: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };
  let mockI18n: {
    t: ReturnType<typeof vi.fn>;
  };

  const samplePendingNote: AgentNote = {
    id: 'note-1',
    triggerType: 'POST',
    triggerId: 'trigger-1',
    status: 'PENDING',
    contentMarkdown: '',
    createdAt: '2026-10-25T12:00:00Z',
  };

  const sampleReadyNote: AgentNote = {
    id: 'note-1',
    triggerType: 'POST',
    triggerId: 'trigger-1',
    status: 'READY',
    contentMarkdown: 'Here is the material explanation.',
    createdAt: '2026-10-25T12:01:00Z',
  };

  const sampleAnswerNote: AgentNote = {
    id: 'note-2',
    triggerType: 'ANSWER',
    triggerId: 'ans-10',
    answerId: 'ans-10',
    status: 'READY',
    contentMarkdown: 'Explanation for answer.',
    createdAt: '2026-10-25T12:02:00Z',
  };

  const sampleHiddenNote: AgentNote = {
    id: 'note-3',
    triggerType: 'POST',
    triggerId: 'trigger-1',
    status: 'READY',
    contentMarkdown: 'Hidden note.',
    isHidden: true,
    createdAt: '2026-10-25T12:03:00Z',
  };

  beforeEach(() => {
    mockCommunityService = {
      getPostThread: vi.fn().mockReturnValue(of({ agentNotes: [sampleReadyNote] })),
    };

    mockLogger = {
      warn: vi.fn(),
      error: vi.fn(),
    };

    mockI18n = {
      t: vi.fn().mockImplementation((key: string) => key),
    };

    const injector = Injector.create({
      providers: [
        { provide: CommunityService, useValue: mockCommunityService },
        { provide: LoggerService, useValue: mockLogger },
        { provide: I18nPort, useValue: mockI18n },
      ],
    });

    coordinator = runInInjectionContext(injector, () => new ThreadAgentCoordinator());
  });

  describe('note querying and filtering', () => {
    it('filters out hidden notes', () => {
      const visible = coordinator.filterVisibleNotes([sampleReadyNote, sampleHiddenNote]);
      expect(visible).toEqual([sampleReadyNote]);
    });

    it('separates post-level notes from answer-level notes', () => {
      const allNotes = [sampleReadyNote, sampleAnswerNote, sampleHiddenNote];
      const postNotes = coordinator.postAgentNotes(allNotes);
      const answerNotes = coordinator.agentNotesOf(allNotes, 'ans-10');

      expect(postNotes).toEqual([sampleReadyNote]);
      expect(answerNotes).toEqual([sampleAnswerNote]);
    });

    it('determines if agent can be mentioned based on post type', () => {
      expect(coordinator.canMentionAgent(null)).toBe(false);
      expect(
        coordinator.canMentionAgent({ postType: 'CHALLENGE_RESOLUTION' } as unknown as PostDetail),
      ).toBe(false);
      expect(coordinator.canMentionAgent({ postType: 'QUESTION' } as unknown as PostDetail)).toBe(
        true,
      );
    });

    it('inserts agent mention into answer text', () => {
      expect(coordinator.insertAgentMention('')).toBe('@agente ');
      expect(coordinator.insertAgentMention('Hello')).toBe('Hello @agente ');
    });
  });

  describe('polling and waiting', () => {
    it('sets up waiting state and announcement', () => {
      coordinator.waitForAgent('trigger-1');

      expect(coordinator.expectedAgentTrigger).toBe('trigger-1');
      expect(coordinator.agentChecksLeft()).toBe(AGENT_MAX_CHECKS);
      expect(coordinator.waitingForAgent()).toBe(true);
      expect(coordinator.agentAnnouncement()).toBe('community.agentNote.status.PENDING');
    });

    it('refreshes agent notes, calls onNotesUpdated, and decrements checks left', () => {
      coordinator.waitForAgent('trigger-1');
      const onUpdated = vi.fn();

      coordinator.refreshAgentNotes('post-1', [samplePendingNote], onUpdated);

      expect(mockCommunityService.getPostThread).toHaveBeenCalledWith('post-1');
      expect(onUpdated).toHaveBeenCalledWith([sampleReadyNote]);
      expect(coordinator.agentAnnouncement()).toBe('community.agentNote.announce.ready');
      expect(coordinator.agentChecksLeft()).toBe(0); // Note arrived and is not pending -> cleared
      expect(coordinator.expectedAgentTrigger).toBeNull();
    });

    it('handles refresh error by logging warning and clearing refreshing status', () => {
      coordinator.waitForAgent('trigger-1');
      mockCommunityService.getPostThread.mockReturnValue(
        throwError(() => new Error('Network error')),
      );

      coordinator.refreshAgentNotes('post-1', [samplePendingNote], vi.fn());

      expect(mockLogger.warn).toHaveBeenCalled();
      expect(coordinator.refreshingAgent()).toBe(false);
    });

    it('ignores refresh when checksLeft is 0 or postId is empty', () => {
      coordinator.refreshAgentNotes('', [], vi.fn());
      coordinator.refreshAgentNotes('post-1', [], vi.fn());

      expect(mockCommunityService.getPostThread).not.toHaveBeenCalled();
    });
  });

  describe('when the checks run out', () => {
    const runOutOfChecks = (): void => {
      mockCommunityService.getPostThread.mockReturnValue(of({ agentNotes: [samplePendingNote] }));
      coordinator.waitForAgent('trigger-1');
      for (let check = 0; check < AGENT_MAX_CHECKS; check++) {
        coordinator.refreshAgentNotes('post-1', [samplePendingNote], vi.fn());
      }
    };

    it('says the agent is taking longer when a note is still pending', () => {
      runOutOfChecks();

      expect(coordinator.agentTimedOut()).toBe(true);
      expect(coordinator.agentAnnouncement()).toBe('community.agentNote.timeout.message');
    });

    it('says so too when the last read fails with the note still pending', () => {
      mockCommunityService.getPostThread.mockReturnValue(of({ agentNotes: [samplePendingNote] }));
      coordinator.waitForAgent('trigger-1');
      for (let check = 0; check < AGENT_MAX_CHECKS - 1; check++) {
        coordinator.refreshAgentNotes('post-1', [samplePendingNote], vi.fn());
      }
      mockCommunityService.getPostThread.mockReturnValue(throwError(() => new Error('503')));

      coordinator.refreshAgentNotes('post-1', [samplePendingNote], vi.fn());

      expect(coordinator.agentTimedOut()).toBe(true);
      expect(coordinator.agentAnnouncement()).toBe('community.agentNote.timeout.message');
    });

    it('does not say it is late when the note arrives on the last read', () => {
      coordinator.waitForAgent('trigger-1');
      mockCommunityService.getPostThread.mockReturnValue(of({ agentNotes: [samplePendingNote] }));
      for (let check = 0; check < AGENT_MAX_CHECKS - 1; check++) {
        coordinator.refreshAgentNotes('post-1', [samplePendingNote], vi.fn());
      }
      mockCommunityService.getPostThread.mockReturnValue(of({ agentNotes: [sampleReadyNote] }));

      coordinator.refreshAgentNotes('post-1', [samplePendingNote], vi.fn());

      expect(coordinator.agentTimedOut()).toBe(false);
      expect(coordinator.agentAnnouncement()).toBe('community.agentNote.announce.ready');
    });

    it('flags a mention whose note never appeared so the page can offer to keep waiting', () => {
      mockCommunityService.getPostThread.mockReturnValue(of({ agentNotes: [] }));
      coordinator.waitForAgent('trigger-1');
      for (let check = 0; check < AGENT_MAX_CHECKS; check++) {
        coordinator.refreshAgentNotes('post-1', [], vi.fn());
      }

      expect(coordinator.agentTimedOut()).toBe(true);
      expect(coordinator.agentNoteMissing()).toBe(true);
      expect(coordinator.agentAnnouncement()).toBe('community.agentNote.timeout.message');

      coordinator.keepWaiting();

      expect(coordinator.agentNoteMissing()).toBe(false);
      expect(coordinator.agentTimedOut()).toBe(false);
    });

    it('does not flag a missing note when one is still pending', () => {
      runOutOfChecks();

      expect(coordinator.agentNoteMissing()).toBe(false);
    });

    it('waits again from the same trigger when asked to keep waiting', () => {
      runOutOfChecks();

      coordinator.keepWaiting();

      expect(coordinator.agentTimedOut()).toBe(false);
      expect(coordinator.expectedAgentTrigger).toBe('trigger-1');
      expect(coordinator.agentChecksLeft()).toBe(AGENT_MAX_CHECKS);
      expect(coordinator.agentAnnouncement()).toBe('community.agentNote.status.PENDING');
    });

    it('clears the timed-out state on reset', () => {
      runOutOfChecks();

      coordinator.reset();

      expect(coordinator.agentTimedOut()).toBe(false);
    });
  });

  describe('reset', () => {
    it('clears all agent signals and triggers', () => {
      coordinator.waitForAgent('trigger-1');
      coordinator.reset();

      expect(coordinator.agentAnnouncement()).toBe('');
      expect(coordinator.agentChecksLeft()).toBe(0);
      expect(coordinator.refreshingAgent()).toBe(false);
      expect(coordinator.expectedAgentTrigger).toBeNull();
    });
  });
});
