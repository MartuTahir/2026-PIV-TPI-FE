import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { AgentChat, AgentChatTurn } from './agent-chat.models';
import {
  NotebookConversation,
  NotebookInfo,
  NotebookLabel,
  NotebookNote,
  NotebookNoteRequest,
  NotebookSource,
  NotebookSources,
} from './notebook.models';

/** The page tells every failure itself, so no call raises the global toast. */
const QUIET = (): HttpContext => new HttpContext().set(SKIP_ERROR_TOAST, true);

const notebookPath = (cohortId: string): string =>
  `/llm/courses/${encodeURIComponent(cohortId)}/agent/notebook`;

const sourcePath = (cohortId: string, sourceId: string): string =>
  `${notebookPath(cohortId)}/sources/${encodeURIComponent(sourceId)}`;

/** What a student can change about an own source. */
export interface NotebookSourceChanges {
  readonly name?: string;
  /** Ids of the labels the source ends up with. */
  readonly labelIds?: readonly string[];
}

/** What a question can narrow down; without `documentIds` it asks the whole course material. */
export interface NotebookQuestionOptions {
  readonly documentIds?: readonly string[];
  readonly ownSourceIds?: readonly string[];
  /** Conversation to ask in; without it, the default one (F5). */
  readonly conversationId?: string;
}

/** The body of a question; the case interceptor sends the ids in snake case. */
interface NotebookQuestion extends NotebookQuestionOptions {
  readonly text: string;
}

/** What a student can change about a label. */
export interface NotebookLabelChanges {
  readonly name?: string;
  readonly color?: string | null;
}

/** The notebook of a student in a course (llm-service): sources, own uploads and labels. */
@Injectable({ providedIn: 'root' })
export class NotebookService {
  private readonly http = inject(HttpGenericService);

  /** Limits, questions left and availability; idle while there is no cohort. */
  info(cohortId: () => string | undefined): HttpResourceRef<NotebookInfo | undefined> {
    return this.http.resource<NotebookInfo>(() => {
      const id = cohortId();
      return id ? { url: notebookPath(id), context: QUIET() } : undefined;
    });
  }

  /** Course and own sources with their labels; idle while there is no cohort. */
  sources(cohortId: () => string | undefined): HttpResourceRef<NotebookSources | undefined> {
    return this.http.resource<NotebookSources>(() => {
      const id = cohortId();
      return id ? { url: `${notebookPath(id)}/sources`, context: QUIET() } : undefined;
    });
  }

  /** The messages of a conversation, oldest first; idle while there is no cohort. */
  history(
    cohortId: () => string | undefined,
    conversationId: () => string | undefined = () => undefined,
  ): HttpResourceRef<AgentChat | undefined> {
    return this.http.resource<AgentChat>(() => {
      const id = cohortId();
      if (!id) return undefined;
      const conversation = conversationId();
      return {
        url: `${notebookPath(id)}/messages`,
        params: conversation ? { conversation_id: conversation } : undefined,
        context: QUIET(),
      };
    });
  }

  /** Asks the agent as the notebook. The same key on a retry replays the stored turn. */
  ask(
    cohortId: string,
    text: string,
    idempotencyKey: string,
    options: NotebookQuestionOptions = {},
  ): Observable<AgentChatTurn> {
    return this.http.post<AgentChatTurn, NotebookQuestion>(
      `${notebookPath(cohortId)}/messages`,
      { text, ...options },
      { context: QUIET(), headers: { 'Idempotency-Key': idempotencyKey } },
    );
  }

  /** The state of one own source. */
  source(cohortId: string, sourceId: string): Observable<NotebookSource> {
    return this.http.get<NotebookSource>(sourcePath(cohortId, sourceId), { context: QUIET() });
  }

  /** Adds a file as an own source. The same key on a retry returns the same source. */
  addFile(cohortId: string, file: File, idempotencyKey: string): Observable<NotebookSource> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.http.post<NotebookSource, FormData>(
      `${notebookPath(cohortId)}/sources/files`,
      body,
      {
        context: QUIET(),
        headers: { 'Idempotency-Key': idempotencyKey },
      },
    );
  }

  /** Adds a web page or a YouTube video as an own source. */
  addLink(cohortId: string, url: string, idempotencyKey: string): Observable<NotebookSource> {
    return this.http.post<NotebookSource, { url: string }>(
      `${notebookPath(cohortId)}/sources/links`,
      { url: url.trim() },
      { context: QUIET(), headers: { 'Idempotency-Key': idempotencyKey } },
    );
  }

  /** Writes a note as an own source; it comes back queued to be read, like an upload. */
  createNote(cohortId: string, note: NotebookNoteRequest): Observable<NotebookSource> {
    return this.http.post<NotebookSource, NotebookNoteRequest>(
      `${notebookPath(cohortId)}/sources/notes`,
      note,
      { context: QUIET() },
    );
  }

  /** Opens an own note with its text, to edit it. */
  note(cohortId: string, sourceId: string): Observable<NotebookNote> {
    return this.http.get<NotebookNote>(
      `${notebookPath(cohortId)}/sources/notes/${encodeURIComponent(sourceId)}`,
      { context: QUIET() },
    );
  }

  /** Replaces an own note; a new text or format sends it to be read again. */
  updateNote(
    cohortId: string,
    sourceId: string,
    note: NotebookNoteRequest,
  ): Observable<NotebookSource> {
    return this.http.put<NotebookSource, NotebookNoteRequest>(
      `${notebookPath(cohortId)}/sources/notes/${encodeURIComponent(sourceId)}`,
      note,
      { context: QUIET() },
    );
  }

  /** Renames an own source and/or sets its labels. */
  change(
    cohortId: string,
    sourceId: string,
    changes: NotebookSourceChanges,
  ): Observable<NotebookSource> {
    return this.http.patch<NotebookSource, NotebookSourceChanges>(
      sourcePath(cohortId, sourceId),
      changes,
      { context: QUIET() },
    );
  }

  /** Tries again an own source that failed for a reason that can pass. */
  retry(cohortId: string, sourceId: string): Observable<NotebookSource> {
    return this.http.post<NotebookSource, Record<string, never>>(
      `${sourcePath(cohortId, sourceId)}/retry`,
      {},
      { context: QUIET() },
    );
  }

  /** Deletes an own source with everything read from it. */
  remove(cohortId: string, sourceId: string): Observable<void> {
    return this.http.delete<void>(sourcePath(cohortId, sourceId), { context: QUIET() });
  }

  /** Creates a label. */
  createLabel(cohortId: string, name: string, color: string | null): Observable<NotebookLabel> {
    return this.http.post<NotebookLabel, { name: string; color: string | null }>(
      `${notebookPath(cohortId)}/labels`,
      { name: name.trim(), color },
      { context: QUIET() },
    );
  }

  /** Renames a label or changes its colour. */
  changeLabel(
    cohortId: string,
    labelId: string,
    changes: NotebookLabelChanges,
  ): Observable<NotebookLabel> {
    return this.http.patch<NotebookLabel, NotebookLabelChanges>(
      `${notebookPath(cohortId)}/labels/${encodeURIComponent(labelId)}`,
      changes,
      { context: QUIET() },
    );
  }

  /** Deletes a label; the sources that had it keep existing without it. */
  removeLabel(cohortId: string, labelId: string): Observable<void> {
    return this.http.delete<void>(
      `${notebookPath(cohortId)}/labels/${encodeURIComponent(labelId)}`,
      {
        context: QUIET(),
      },
    );
  }

  /** The conversations besides the default one, most recent first; idle while there is no cohort. */
  conversations(
    cohortId: () => string | undefined,
  ): HttpResourceRef<readonly NotebookConversation[] | undefined> {
    return this.http.resource<readonly NotebookConversation[]>(() => {
      const id = cohortId();
      return id ? { url: `${notebookPath(id)}/conversations`, context: QUIET() } : undefined;
    });
  }

  /** Starts a conversation. */
  createConversation(cohortId: string, title: string): Observable<NotebookConversation> {
    return this.http.post<NotebookConversation, { title: string }>(
      `${notebookPath(cohortId)}/conversations`,
      { title: title.trim() },
      { context: QUIET() },
    );
  }

  /** Renames a conversation. */
  renameConversation(
    cohortId: string,
    conversationId: string,
    title: string,
  ): Observable<NotebookConversation> {
    return this.http.patch<NotebookConversation, { title: string }>(
      `${notebookPath(cohortId)}/conversations/${encodeURIComponent(conversationId)}`,
      { title: title.trim() },
      { context: QUIET() },
    );
  }

  /** Deletes a conversation with its messages. */
  removeConversation(cohortId: string, conversationId: string): Observable<void> {
    return this.http.delete<void>(
      `${notebookPath(cohortId)}/conversations/${encodeURIComponent(conversationId)}`,
      { context: QUIET() },
    );
  }
}
