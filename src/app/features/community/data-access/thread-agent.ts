import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { I18nPort } from '../../../core/i18n/i18n.port';
import { LoggerService } from '../../../core/logger/logger.service';
import { appendAgentMention } from '../../../shared/agent/agent.models';
import { AGENT_NOTE_STATUSES, AgentNote, PostDetail } from './community.models';
import { CommunityService } from './community.service';

/** Most reads while waiting for the agent: two minutes at the default poll interval. */
export const AGENT_MAX_CHECKS = 24;

/**
 * Coordinates interaction with the course AI agent in a community thread:
 * mentioning the agent, polling for notes, tracking expected triggers,
 * and producing screen-reader friendly live announcements.
 */
@Injectable()
export class ThreadAgentCoordinator {
  /**
   * What the one live region of the page says about the agent: that it is writing, that its note
   * arrived or why it did not answer. The notes themselves are not live regions, so a long answer
   * is never read out whole.
   */
  readonly agentAnnouncement = signal('');

  /** Reads left while waiting for the agent, so a note that never arrives stops the polling. */
  private readonly _agentChecksLeft = signal(0);
  readonly agentChecksLeft = this._agentChecksLeft.asReadonly();

  /**
   * The reads ran out with a note still pending: the notes say the agent is taking longer and
   * offer to keep waiting. The backend fails a note that never gets an answer later on.
   */
  readonly agentTimedOut = signal(false);

  /**
   * The reads ran out and the note of a mention never showed up, so there is no note to hang the
   * "keep waiting" action on: the page offers it by itself.
   */
  readonly agentNoteMissing = signal(false);

  /** True while the notes are being read again. */
  readonly refreshingAgent = signal(false);

  /** Answer that just mentioned the agent: its note may not exist yet on the first reads. */
  private _expectedAgentTrigger: string | null = null;
  get expectedAgentTrigger(): string | null {
    return this._expectedAgentTrigger;
  }

  /** True while a note of the agent may still arrive; the timer only runs meanwhile. */
  readonly waitingForAgent = computed(() => this.agentChecksLeft() > 0);

  private readonly communityService = inject(CommunityService);
  private readonly logger = inject(LoggerService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  /** Resets agent state between threads. */
  reset(): void {
    this.agentAnnouncement.set('');
    this._agentChecksLeft.set(0);
    this.agentTimedOut.set(false);
    this.agentNoteMissing.set(false);
    this.refreshingAgent.set(false);
    this._expectedAgentTrigger = null;
  }

  /** The agent can be mentioned here: never in a challenge resolution, so it gives no solution. */
  canMentionAgent(post: PostDetail | null): boolean {
    return Boolean(post && post.postType !== 'CHALLENGE_RESOLUTION');
  }

  /** Visible notes in the thread (not marked isHidden). */
  filterVisibleNotes(notes: readonly AgentNote[] | undefined): AgentNote[] {
    return (notes ?? []).filter(note => !note.isHidden);
  }

  /** Notes of the agent that answer the post itself or its comments. */
  postAgentNotes(notes: readonly AgentNote[] | undefined): AgentNote[] {
    return this.filterVisibleNotes(notes).filter(note => !note.answerId);
  }

  /** Notes of the agent under one answer. */
  agentNotesOf(notes: readonly AgentNote[] | undefined, answerId: string): AgentNote[] {
    return this.filterVisibleNotes(notes).filter(note => note.answerId === answerId);
  }

  /** Adds "@agente" to the given answer text. */
  insertAgentMention(currentText: string): string {
    return appendAgentMention(currentText);
  }

  /** Starts waiting for a note of the agent and says so in the live region. */
  waitForAgent(triggerId: string | null = null): void {
    this._expectedAgentTrigger = triggerId;
    this.agentTimedOut.set(false);
    this.agentNoteMissing.set(false);
    this._agentChecksLeft.set(AGENT_MAX_CHECKS);
    this.agentAnnouncement.set(this.i18n.t('community.agentNote.status.PENDING'));
  }

  /** Waits for the agent again after the reads ran out, from the note that is taking longer. */
  keepWaiting(): void {
    this.waitForAgent(this.expectedAgentTrigger);
  }

  /**
   * After the last read, a note still pending, or the note of a mention that never appeared, says
   * the agent is late, on screen and out loud.
   */
  private sayIfAgentIsLate(notes: readonly AgentNote[]): void {
    if (this.agentChecksLeft() !== 0) {
      return;
    }
    const expected = this.expectedAgentTrigger;
    const hasPending = this.filterVisibleNotes(notes).some(note => note.status === 'PENDING');
    const missing = !!expected && !notes.some(note => note.triggerId === expected);
    if (hasPending || missing) {
      this.agentTimedOut.set(true);
      this.agentNoteMissing.set(missing && !hasPending);
      this.agentAnnouncement.set(this.i18n.t('community.agentNote.timeout.message'));
    }
  }

  /**
   * Reads the thread again while a note of the agent is being written.
   * Stops when no note is pending, or after AGENT_MAX_CHECKS reads.
   */
  refreshAgentNotes(
    postId: string,
    currentNotes: readonly AgentNote[],
    onNotesUpdated: (notes: AgentNote[]) => void,
  ): void {
    if (!postId || this.agentChecksLeft() === 0) {
      return;
    }
    this._agentChecksLeft.update(left => left - 1);
    this.refreshingAgent.set(true);
    this.communityService
      .getPostThread(postId)
      .pipe(this.untilDestroyed())
      .subscribe({
        next: data => {
          this.refreshingAgent.set(false);
          const notes = data.agentNotes ?? [];
          this.announceResolvedNotes(currentNotes, notes);
          onNotesUpdated(notes);
          const expected = this.expectedAgentTrigger;
          const noteCreated = !expected || notes.some(note => note.triggerId === expected);
          if (noteCreated && !notes.some(note => note.status === 'PENDING')) {
            this._agentChecksLeft.set(0);
            this._expectedAgentTrigger = null;
            return;
          }
          this.sayIfAgentIsLate(notes);
        },
        error: (error: unknown) => {
          this.refreshingAgent.set(false);
          this.logger.warn('Could not read the notes of the agent again', error);
          this.sayIfAgentIsLate(currentNotes);
        },
      });
  }

  /** Announces the notes that were being written and are not anymore. */
  announceResolvedNotes(
    currentNotes: readonly AgentNote[],
    incomingNotes: readonly AgentNote[],
  ): void {
    const wasPending = new Set(
      this.filterVisibleNotes(currentNotes)
        .filter(note => note.status === 'PENDING')
        .map(note => note.id),
    );
    const expected = this.expectedAgentTrigger;
    const resolved = incomingNotes.find(
      note => note.status !== 'PENDING' && (wasPending.has(note.id) || note.triggerId === expected),
    );
    if (!resolved) {
      return;
    }
    const status = AGENT_NOTE_STATUSES.find(known => known === resolved.status) ?? 'FAILED';
    this.agentAnnouncement.set(
      this.i18n.t(
        status === 'READY' && resolved.contentMarkdown?.trim()
          ? 'community.agentNote.announce.ready'
          : `community.agentNote.status.${status}`,
      ),
    );
  }

  private untilDestroyed<T>(): (source: Observable<T>) => Observable<T> {
    return (source: Observable<T>): Observable<T> =>
      source.pipe(takeUntilDestroyed<T>(this.destroyRef));
  }
}
