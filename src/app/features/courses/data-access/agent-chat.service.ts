import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { AgentChat, AgentChatTurn } from './agent-chat.models';

/** The widget tells every failure itself, so no call raises the global toast. */
const QUIET = (): HttpContext => new HttpContext().set(SKIP_ERROR_TOAST, true);

const chatPath = (cohortId: string): string =>
  `/llm/courses/${encodeURIComponent(cohortId)}/agent/chat`;

/** A student's private chat with the course agent (llm-service). */
@Injectable({ providedIn: 'root' })
export class AgentChatService {
  private readonly http = inject(HttpGenericService);

  /** The chat of the current student in a course; idle while there is no cohort. */
  chat(cohortId: () => string | undefined): HttpResourceRef<AgentChat | undefined> {
    return this.http.resource<AgentChat>(() => {
      const id = cohortId();
      return id ? { url: chatPath(id), context: QUIET() } : undefined;
    });
  }

  /** Asks the agent. The same key on a retry replays the stored turn without a new question. */
  ask(cohortId: string, text: string, idempotencyKey: string): Observable<AgentChatTurn> {
    return this.http.post<AgentChatTurn, { text: string }>(
      `${chatPath(cohortId)}/messages`,
      { text },
      { context: QUIET(), headers: { 'Idempotency-Key': idempotencyKey } },
    );
  }
}
