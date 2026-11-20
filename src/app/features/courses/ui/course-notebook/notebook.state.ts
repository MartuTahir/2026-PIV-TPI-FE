import { computed, signal } from '@angular/core';

import { errorCode, errorStatus } from '../../../../core/http/user-error-message';
import { AgentChat, AgentChatMessage, AgentChatTurn } from '../../data-access/agent-chat.models';
import {
  DEFAULT_NOTEBOOK_LIMITS,
  NOTEBOOK_MAX_QUESTION_OWN_SOURCES,
  NotebookInfo,
  NotebookLabel,
  NotebookLimits,
  NotebookSource,
  isAskable,
  isProcessing,
} from '../../data-access/notebook.models';
import { AgentChatFailure, agentChatFailure } from '../course-agent-chat/course-agent-chat.state';

/** Why a question of the notebook got no answer, as the page tells it. */
export type NotebookFailure = AgentChatFailure | 'sourcesNotReady' | 'cancelled';

/** Why adding a source failed once the backend answered. */
export type NotebookAddFailure =
  'limitReached' | 'tooLarge' | 'notAccepted' | 'unavailable' | 'failed';

/** Maps a failed question to what the page tells. */
export function notebookFailure(error: unknown): NotebookFailure {
  if (errorCode(error) === 'LLM_NOTEBOOK_SOURCE_NOT_FOUND') return 'sourcesNotReady';
  if (errorCode(error) === 'LLM_NOTEBOOK_TURN_CANCELLED') return 'cancelled';
  return agentChatFailure(error);
}

/** Maps a failed upload to what the page tells. */
export function notebookAddFailure(error: unknown): NotebookAddFailure {
  const code = errorCode(error);
  const status = errorStatus(error);
  if (code === 'LLM_NOTEBOOK_SOURCE_LIMIT_REACHED') return 'limitReached';
  if (code === 'LLM_NOTEBOOK_FILE_TOO_LARGE' || status === 413) return 'tooLarge';
  if (code === 'LLM_NOTEBOOK_UNSUPPORTED_SOURCE') return 'notAccepted';
  if (code === 'LLM_AGENT_CHAT_UNAVAILABLE') return 'unavailable';
  return 'failed';
}

/** A question on its way, with the key that makes its retry idempotent. */
export interface NotebookPending {
  readonly text: string;
  readonly key: string;
  readonly documentIds: readonly string[] | undefined;
  readonly ownSourceIds: readonly string[];
}

/**
 * State of the notebook of one student in one course. Signals only, no HTTP: the rules (what can
 * be asked from, polling, idempotent retry) are tested on their own.
 */
export class NotebookState {
  readonly messages = signal<readonly AgentChatMessage[]>([]);
  /** Questions left today; `null` until the server tells, so nothing claims they ran out. */
  readonly remaining = signal<number | null>(null);
  readonly limits = signal<NotebookLimits>(DEFAULT_NOTEBOOK_LIMITS);
  readonly sources = signal<readonly NotebookSource[]>([]);
  readonly labels = signal<readonly NotebookLabel[]>([]);
  /** The sources the student unticked: a new source comes in ticked once it is ready. */
  readonly unselected = signal<ReadonlySet<string>>(new Set());
  /** Name of the label the list is filtered by; `null` shows every own source. */
  readonly labelFilter = signal<string | null>(null);
  readonly draft = signal('');
  readonly sending = signal(false);
  /**
   * The question is waiting the few seconds the student has to undo it: nothing was sent yet, so
   * undoing costs no question. `sending` is true meanwhile, so nothing else can be sent.
   */
  readonly queued = signal(false);
  readonly failure = signal<NotebookFailure | null>(null);
  /** The backend's own explanation of a `blocked` failure (e.g. sending too fast). */
  readonly failureDetail = signal<string | null>(null);
  /** Translation key of the neutral message of a `policy` failure (the function is off, etc.). */
  readonly policyMessageKey = signal<string | null>(null);
  readonly pending = signal<NotebookPending | null>(null);

  readonly courseSources = computed(() => this.sources().filter(s => s.origin === 'course'));
  readonly ownSources = computed(() => this.sources().filter(s => s.origin === 'own'));
  /** Own sources the label filter lets through. */
  readonly visibleOwnSources = computed(() => {
    const label = this.labelFilter();
    return label === null
      ? this.ownSources()
      : this.ownSources().filter(source => source.labels.includes(label));
  });
  readonly canAddSource = computed(() => this.ownSources().length < this.limits().maxOwnSources);

  /** The list is still changing: the page asks for it again until nothing is being read. */
  readonly polling = computed(() => this.ownSources().some(isProcessing));

  /** The ticked sources that can be asked from. */
  readonly selectedCourse = computed(() =>
    this.courseSources().filter(source => !this.unselected().has(source.id)),
  );
  readonly selectedOwn = computed(() =>
    this.ownSources().filter(source => isAskable(source) && !this.unselected().has(source.id)),
  );
  readonly selectedCount = computed(() => this.selectedCourse().length + this.selectedOwn().length);
  readonly totalCount = computed(
    () => this.courseSources().length + this.ownSources().filter(isAskable).length,
  );
  readonly noSourceSelected = computed(() => this.selectedCount() === 0);
  /** `undefined` while every course source is ticked: the agent then uses all of the course. */
  readonly documentIds = computed<readonly string[] | undefined>(() => {
    const all = this.courseSources();
    const chosen = this.selectedCourse();
    return chosen.length === all.length ? undefined : chosen.map(source => source.id);
  });
  readonly ownSourceIds = computed(() => this.selectedOwn().map(source => source.id));
  readonly tooManySources = computed(
    () => this.ownSourceIds().length > NOTEBOOK_MAX_QUESTION_OWN_SOURCES,
  );
  readonly outOfQuestions = computed(() => {
    const remaining = this.remaining();
    return remaining !== null && remaining <= 0;
  });
  readonly canSend = computed(
    () =>
      !this.sending() &&
      !this.outOfQuestions() &&
      !this.noSourceSelected() &&
      !this.tooManySources() &&
      this.draft().trim().length > 0,
  );
  readonly canRetry = computed(
    () => this.failure() === 'failed' && this.pending() !== null && !this.sending(),
  );

  constructor(private readonly newKey: () => string = () => crypto.randomUUID()) {}

  /** Back to zero, for another course. */
  reset(): void {
    this.messages.set([]);
    this.remaining.set(null);
    this.limits.set(DEFAULT_NOTEBOOK_LIMITS);
    this.sources.set([]);
    this.labels.set([]);
    this.unselected.set(new Set());
    this.labelFilter.set(null);
    this.draft.set('');
    this.sending.set(false);
    this.queued.set(false);
    this.clearFailure();
    this.pending.set(null);
  }

  /** Takes the history and the questions left from the server. */
  load(chat: AgentChat): void {
    this.messages.set(chat.messages);
    this.remaining.set(chat.remainingQuestions);
  }

  /**
   * Takes the limits and, until a history says otherwise, the questions left: a history that is
   * slow or failed never leaves the composer saying they ran out.
   */
  loadInfo(info: NotebookInfo): void {
    // A backend before 4.87.0 does not send every limit: the missing ones keep their default.
    this.limits.set({ ...DEFAULT_NOTEBOOK_LIMITS, ...info.limits });
    if (this.remaining() === null) this.remaining.set(info.remainingQuestions);
  }

  /**
   * Leaves the conversation on screen: its log, its failure and its pending question go, so a
   * retry in the next one never reuses a key whose turn the server stored in this one.
   */
  leaveConversation(): void {
    this.messages.set([]);
    this.clearFailure();
    this.sending.set(false);
    this.queued.set(false);
    this.pending.set(null);
  }

  /** The checklist of the conversation now on screen, kept apart from the other ones. */
  restoreSelection(unselected: Iterable<string>): void {
    this.choose(new Set(unselected));
  }

  /**
   * Takes back a question still waiting to be sent: it never reached the server, and its text
   * stays in the box to fix it.
   */
  undo(): boolean {
    if (!this.queued()) return false;
    this.queued.set(false);
    this.sending.set(false);
    this.pending.set(null);
    return true;
  }

  /**
   * Takes the sources from the server, with the ones the student had unticked. A source that is
   * gone is forgotten. An empty list forgets nothing: it can be a passing answer.
   */
  loadSources(
    items: readonly NotebookSource[],
    labels: readonly NotebookLabel[],
    unselected: Iterable<string> = this.unselected(),
  ): void {
    const known = new Set(items.map(source => source.id));
    const kept = [...unselected];
    this.sources.set(items);
    this.labels.set(labels);
    this.unselected.set(new Set(items.length > 0 ? kept.filter(id => known.has(id)) : kept));
    const filter = this.labelFilter();
    if (filter !== null && !labels.some(label => label.name === filter)) this.labelFilter.set(null);
    if (this.failure() === 'noSources' && !this.noSourceSelected()) this.failure.set(null);
  }

  /** Ticks or unticks one source. */
  setSource(id: string, selected: boolean): void {
    const unselected = new Set(this.unselected());
    if (selected) unselected.delete(id);
    else unselected.add(id);
    this.choose(unselected);
  }

  /** Ticks every source, or none. */
  setAllSources(selected: boolean): void {
    this.choose(new Set(selected ? [] : this.sources().map(source => source.id)));
  }

  /** Ticks or unticks every source of one unit of the course. */
  setUnit(unit: string | null, selected: boolean): void {
    const unselected = new Set(this.unselected());
    for (const source of this.courseSources().filter(s => (s.unit ?? null) === unit)) {
      if (selected) unselected.delete(source.id);
      else unselected.add(source.id);
    }
    this.choose(unselected);
  }

  private choose(unselected: ReadonlySet<string>): void {
    this.unselected.set(unselected);
    const failure = this.failure();
    if (failure === 'noSources' || failure === 'tooManySources' || failure === 'sourcesNotReady') {
      this.failure.set(null);
    }
  }

  /** Editing the text of a pending question makes it a new one, with a new key. */
  setDraft(text: string): void {
    const changed = text !== this.draft();
    this.draft.set(text);
    const failure = this.failure();
    if (changed && (failure === 'blocked' || failure === 'failed')) this.clearFailure();
    const pending = this.pending();
    if (pending && pending.text !== text.trim()) this.pending.set(null);
  }

  /**
   * Starts sending the draft: reuses the pending key for the same text and sources, or makes a new
   * one. Other sources make it another question: the server would replay the stored turn.
   */
  begin(): NotebookPending | null {
    const text = this.draft().trim();
    if (!this.canSend() || !text) return null;
    const documentIds = this.documentIds();
    const ownSourceIds = this.ownSourceIds();
    const previous = this.pending();
    const pending =
      previous?.text === text &&
      sameIds(previous.documentIds, documentIds) &&
      sameIds(previous.ownSourceIds, ownSourceIds)
        ? previous
        : { text, key: this.newKey(), documentIds, ownSourceIds };
    this.pending.set(pending);
    this.clearFailure();
    this.sending.set(true);
    return pending;
  }

  succeed(turn: AgentChatTurn): void {
    const known = new Set(this.messages().map(message => message.id));
    if (!known.has(turn.question.id)) {
      this.messages.update(messages => [
        ...messages,
        ...[turn.question, turn.reply].filter(message => !known.has(message.id)),
      ]);
      this.remaining.update(count => (count === null ? null : Math.max(0, count - 1)));
    }
    this.draft.set('');
    this.pending.set(null);
    this.sending.set(false);
  }

  /**
   * The student cancelled the question already sent: its key is dropped (the backend refuses to
   * reuse it) and its text stays in the box. The backend gives the question back to the quota.
   */
  cancel(): NotebookPending | null {
    const pending = this.pending();
    if (!this.sending() || this.queued() || !pending) return null;
    this.sending.set(false);
    this.pending.set(null);
    this.failure.set('cancelled');
    return pending;
  }

  private clearFailure(): void {
    this.failure.set(null);
    this.failureDetail.set(null);
    this.policyMessageKey.set(null);
  }

  /**
   * Only a server or network failure (`failed`) keeps the key to retry; any other drops it.
   *
   * @param failure what the page tells
   * @param detail the backend's explanation, kept only for a `blocked` failure
   * @param policyKey the neutral message of a `policy` failure, kept only for that failure
   */
  fail(
    failure: NotebookFailure,
    detail: string | null = null,
    policyKey: string | null = null,
  ): void {
    this.sending.set(false);
    this.failure.set(failure);
    this.failureDetail.set(failure === 'blocked' ? detail : null);
    this.policyMessageKey.set(failure === 'policy' ? policyKey : null);
    if (failure !== 'failed') this.pending.set(null);
    if (failure === 'quotaExceeded') this.remaining.set(0);
  }
}

function sameIds(a: readonly string[] | undefined, b: readonly string[] | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  return a.length === b.length && a.every((id, index) => id === b[index]);
}
