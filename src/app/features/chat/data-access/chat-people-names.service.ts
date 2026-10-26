import { HttpContext } from '@angular/common/http';
import { Injectable, type Signal, inject, signal } from '@angular/core';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { joinedPersonName } from './person-name';

/** A person the chat directory knows, as `GET /chat/directory/people` names them. */
export interface ChatPersonName {
  readonly userId: string;
  readonly firstNames: string;
  readonly lastNames: string;
  readonly fullName: string;
  readonly role: string;
}

/** Ids the backend names in one request. */
export const CHAT_PEOPLE_PAGE = 50;

const PEOPLE_API = '/notifications/chat/directory/people';

/**
 * Names people for the chat list and the bell from the chat directory. Unlike the users profile,
 * the directory answers students too, so a student sees who wrote to them instead of a placeholder.
 *
 * Ids asked for in the same tick go out together, at most {@link CHAT_PEOPLE_PAGE} per request,
 * and each id is asked for once. A failed request is optional: its ids are forgotten so a later
 * call asks again, and the screen keeps its fallback meanwhile.
 */
@Injectable({ providedIn: 'root' })
export class ChatPeopleNamesService {
  private readonly http = inject(HttpGenericService);

  private readonly asked = new Set<string>();
  private queued: string[] = [];
  private flushScheduled = false;
  private readonly known = signal<ReadonlyMap<string, ChatPersonName>>(new Map());

  /** People named so far, keyed by the id that was asked for. It only grows. */
  readonly users: Signal<ReadonlyMap<string, ChatPersonName>> = this.known.asReadonly();

  /** Asks for the names of the given ids. Blank ids and ids already asked for are skipped. */
  request(ids: Iterable<string>): void {
    for (const id of ids) {
      if (id && !this.asked.has(id)) {
        this.asked.add(id);
        this.queued.push(id);
      }
    }
    if (this.queued.length > 0 && !this.flushScheduled) {
      this.flushScheduled = true;
      queueMicrotask(() => this.flush());
    }
  }

  /** Full name of `id` if the directory already named it. */
  nameOf(id: string): string | null {
    const person = this.known().get(id);
    return person ? joinedPersonName(person.firstNames, person.lastNames) : null;
  }

  private flush(): void {
    this.flushScheduled = false;
    const ids = this.queued;
    this.queued = [];
    for (let start = 0; start < ids.length; start += CHAT_PEOPLE_PAGE) {
      this.fetch(ids.slice(start, start + CHAT_PEOPLE_PAGE));
    }
  }

  private fetch(ids: readonly string[]): void {
    this.http
      .get<readonly ChatPersonName[]>(PEOPLE_API, {
        params: { ids: ids.join(',') },
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .subscribe({
        next: people => {
          const byId = new Map(people.map(person => [person.userId.toLowerCase(), person]));
          this.known.update(current => {
            const next = new Map(current);
            for (const id of ids) {
              const person = byId.get(id.toLowerCase());
              if (person) next.set(id, person);
            }
            return next;
          });
        },
        error: () => ids.forEach(id => this.asked.delete(id)),
      });
  }
}
