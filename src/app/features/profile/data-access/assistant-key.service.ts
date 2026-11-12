import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService, skipErrorToast } from '../../../core/http';
import {
  AssistantKeyConnectionTest,
  AssistantKeyItem,
  AssistantKeyOverview,
} from './assistant-key.models';

/** Base path of the student's own assistant key in llm-service. */
export const ASSISTANT_KEY_BASE = '/llm/me/assistant-key';

/**
 * llm-service API of the student's own AI key. The key is write-only: it only travels in the body
 * of a PUT or a connection test, and this service never keeps it. The screen tells every failure,
 * so the requests skip the global toast. Case conversion (snake_case on the wire) is done by the
 * interceptor.
 */
@Injectable({ providedIn: 'root' })
export class AssistantKeyService {
  private readonly http = inject(HttpGenericService);

  /** @returns the admitted providers, the consent version and the stored keys (masked). */
  load(): Observable<AssistantKeyOverview> {
    return this.http.get<AssistantKeyOverview>(ASSISTANT_KEY_BASE, { context: skipErrorToast() });
  }

  /**
   * Stores or rotates the key of a provider. The provider validates it first: when it rejects it
   * (424) nothing is stored.
   *
   * @param provider provider id
   * @param apiKey the key typed by the student
   * @param consentVersion version of the consent shown by the GET
   * @returns the stored key, masked
   */
  save(provider: string, apiKey: string, consentVersion: string): Observable<AssistantKeyItem> {
    return this.http.put<AssistantKeyItem>(
      `${ASSISTANT_KEY_BASE}/${encodeURIComponent(provider)}`,
      { apiKey, consentVersion, consentAccepted: true },
      { context: skipErrorToast() },
    );
  }

  /** @param provider provider whose stored key is deleted */
  remove(provider: string): Observable<void> {
    return this.http.delete<void>(`${ASSISTANT_KEY_BASE}/${encodeURIComponent(provider)}`, {
      context: skipErrorToast(),
    });
  }

  /**
   * @param provider provider to test
   * @param apiKey the typed key, or `undefined` to test the stored one
   * @returns latency when the provider accepts the key
   */
  test(provider: string, apiKey?: string): Observable<AssistantKeyConnectionTest> {
    return this.http.post<AssistantKeyConnectionTest>(
      `${ASSISTANT_KEY_BASE}/${encodeURIComponent(provider)}/connection-test`,
      apiKey ? { apiKey } : {},
      { context: skipErrorToast() },
    );
  }
}
