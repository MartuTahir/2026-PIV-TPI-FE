import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable, map } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';

import type { PrivacyScope } from './privacy.models';

/** A person the screens can refer to, with what a resolver needs to know who it is. */
export interface Person {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly legajo: string | null;
  readonly role: string;
}

interface DirectoryRow {
  readonly id: string;
  readonly firstNames?: string;
  readonly lastNames?: string;
  readonly email?: string;
  readonly legajo?: string | null;
  readonly role?: string;
}

/** A hit of the staff search: the e-mail comes masked, the id is the person's. */
interface StaffHit {
  readonly userId: string;
  readonly displayName?: string;
  readonly maskedEmail?: string;
  readonly legajo?: string | null;
  readonly role?: string;
}

interface StaffPage {
  readonly items?: readonly StaffHit[];
  readonly content?: readonly StaffHit[];
}

interface DirectoryPage {
  readonly items?: readonly DirectoryRow[];
  readonly content?: readonly DirectoryRow[];
}

const RESULTS = 8;

/**
 * Finds people by name, e-mail or legajo, so nobody types an id: the directory of the institution
 * (`GET /api/users/paged?q=`, which answers only the members of the organization of the admin)
 * and, in the platform, its accounts. The calls are quiet: the picker says when nothing was found.
 */
@Injectable({ providedIn: 'root' })
export class PersonSearch {
  private readonly http = inject(HttpClient);

  /**
   * `staff` is the search of the teaching staff that loads a request (it shows students too and
   * masks the e-mail); `admin` and `platform` search the directory of their console.
   */
  search(scope: PrivacyScope | 'staff', query: string): Observable<readonly Person[]> {
    const q = query.trim();
    const context = new HttpContext().set(SKIP_ERROR_TOAST, true);
    if (scope === 'staff') {
      return this.http
        .get<StaffPage | StaffHit[]>(API.privacyStaffPeople, {
          params: { q, page: 0, size: RESULTS },
          context,
        })
        .pipe(
          map(page =>
            (Array.isArray(page) ? page : (page.items ?? page.content ?? [])).map(hit => ({
              id: hit.userId,
              name: hit.displayName ?? '',
              email: hit.maskedEmail ?? '',
              legajo: hit.legajo ?? null,
              role: hit.role ?? '',
            })),
          ),
        );
    }
    if (scope === 'platform') {
      return this.http
        .get<DirectoryPage | DirectoryRow[]>(API.platformAccounts, {
          params: { page: 0, size: 100 },
          context,
        })
        .pipe(
          map(page =>
            rows(page)
              .map(toPerson)
              .filter(person => matches(person, q))
              .slice(0, RESULTS),
          ),
        );
    }
    return this.http
      .get<DirectoryPage | DirectoryRow[]>(API.usersPaged, {
        params: { q, size: RESULTS },
        context,
      })
      .pipe(map(page => rows(page).map(toPerson)));
  }
}

function rows(page: DirectoryPage | DirectoryRow[]): readonly DirectoryRow[] {
  return Array.isArray(page) ? page : (page.items ?? page.content ?? []);
}

function toPerson(row: DirectoryRow): Person {
  return {
    id: row.id,
    name: `${row.firstNames ?? ''} ${row.lastNames ?? ''}`.trim() || (row.email ?? ''),
    email: row.email ?? '',
    legajo: row.legajo ?? null,
    role: row.role ?? '',
  };
}

function matches(person: Person, query: string): boolean {
  const text = `${person.name} ${person.email} ${person.legajo ?? ''}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every(token => text.includes(token));
}
