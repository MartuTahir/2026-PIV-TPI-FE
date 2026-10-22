import '@angular/compiler';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../core/auth/auth.service';
import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { authInterceptor } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import { ApiError } from '../../../core/models/problem-details.model';
import { ToastService } from '../../../core/services/toast.service';
import { TokenStoreService } from '../../../core/services/token-store.service';
import { NotesSessionService } from './notes-session.service';

const OWNER = '00000000-0000-4000-8000-000000000001';
const PEER = '00000000-0000-4000-8000-000000000002';
const COHORT = '00000000-0000-4000-8000-000000000003';
const OTHER = '00000000-0000-4000-8000-000000000004';
const NOW = Date.parse('2026-10-21T12:00:00Z');
const URL = '/api/users/notes';
const roster = [{ userId: PEER, name: 'Lee', role: 'STUDENT' }];
const wireNote = (id: string, authorId = OWNER): object => ({
  id,
  author_id: authorId,
  text: 'A note',
  created_at: '2026-10-21T11:00:00Z',
  expires_at: '2026-10-21T13:00:00Z',
});
const feed = (notes: readonly object[] = [], visibilityPartial = false): object => ({
  notes,
  visibility_partial: visibilityPartial,
  server_time: '2026-10-21T12:00:00Z',
});

describe('NotesSessionService — real resource and interceptors', () => {
  let service: NotesSessionService;
  let http: HttpTestingController;
  const user = signal({
    id: OWNER,
    firstName: 'Ana',
    lastName: 'Pérez',
    role: 'STUDENT',
    avatarUrl: '/current-photo',
  });
  const toast = { error: vi.fn() };

  beforeEach(() => {
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
    user.set({
      id: OWNER,
      firstName: 'Ana',
      lastName: 'Pérez',
      role: 'STUDENT',
      avatarUrl: '/current-photo',
    });
    TestBed.configureTestingModule({
      providers: [
        NotesSessionService,
        provideHttpClient(withInterceptors([authInterceptor, caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        provideSpanishI18n(),
        { provide: AuthService, useValue: { currentUser: user, clearLocalSession: vi.fn() } },
        {
          provide: TokenStoreService,
          useValue: {
            patchClaims: vi.fn(),
            roles: computed(() => [
              user().role === 'teacher' ? 'PROFESSOR' : user().role.toUpperCase(),
            ]),
          },
        },
        { provide: ToastService, useValue: toast },
      ],
    });
    service = TestBed.inject(NotesSessionService);
    http = TestBed.inject(HttpTestingController);
    TestBed.tick();
  });

  afterEach(() => {
    http.verify({ ignoreCancelled: true });
    vi.restoreAllMocks();
    toast.error.mockClear();
  });

  function open(): void {
    service.configure(true, COHORT, roster);
    TestBed.tick();
  }
  function getRequest(): ReturnType<HttpTestingController['expectOne']> {
    return http.expectOne(request => request.method === 'GET' && request.url === URL);
  }
  async function settle(): Promise<void> {
    await TestBed.inject(ApplicationRef).whenStable();
    TestBed.tick();
  }

  function ownKnown(): boolean {
    return service.ownNoteKnown();
  }

  it.each([false, true])(
    'sends normalized plain text in the actual PUT body (replacement=%s)',
    async replacement => {
      open();
      getRequest().flush(feed(replacement ? [wireNote('old')] : []));
      await settle();
      service.publish('  <b>Hello</b>\r\n\nworld 👩🏽‍💻<script>hidden()</script>  ').subscribe();
      const put = http.expectOne(`${URL}/me`);
      expect(put.request.method).toBe('PUT');
      expect(put.request.body).toEqual({ text: 'Hello world 👩🏽‍💻' });
      expect(service.notes()).toHaveLength(replacement ? 1 : 0);
      put.flush({ ...wireNote('confirmed'), text: 'Hello world 👩🏽‍💻' });
      expect(service.notes()[0].text).toBe('Hello world 👩🏽‍💻');
      expect(toast.error).not.toHaveBeenCalled();
    },
  );

  it('applies academic role filters before requesting peers and resets pages when the filter changes', async () => {
    const people = [...roster, { userId: OTHER, name: 'Professor', role: 'PROFESSOR' }];
    service.configure(true, COHORT, people, 'PROFESSOR');
    TestBed.tick();
    const professors = getRequest();
    expect(professors.request.params.get('peer_ids')).toBe(OTHER);
    expect(professors.request.params.has('author_role')).toBe(false);
    professors.flush(feed([wireNote('professor', OTHER)]));
    await settle();
    expect(service.notes().map(note => note.authorId)).toEqual([OTHER]);

    service.configure(true, COHORT, people, 'STUDENT');
    TestBed.tick();
    expect(service.notes()).toEqual([]);
    const students = getRequest();
    expect(students.request.params.get('peer_ids')).toBe(PEER);
    students.flush(feed([wireNote('student', PEER)]));
    await settle();
    expect(service.notes().map(note => note.authorId)).toEqual([PEER]);
  });

  it('distinguishes unknown own state from confirmed absence through first load, failure and retry', async () => {
    expect(ownKnown()).toBe(false);
    open();
    expect(ownKnown()).toBe(false);
    getRequest().error(new ProgressEvent('error'));
    await settle();
    expect(ownKnown()).toBe(false);
    service.refresh();
    TestBed.tick();
    getRequest().flush(feed());
    await settle();
    expect(ownKnown()).toBe(true);
    expect(service.notes()).toEqual([]);
  });

  it('keeps confirmed absence during a later read failure and clears that knowledge on account switch', async () => {
    open();
    getRequest().flush(feed());
    await settle();
    expect(ownKnown()).toBe(true);
    service.refresh();
    TestBed.tick();
    getRequest().error(new ProgressEvent('error'));
    await settle();
    expect(ownKnown()).toBe(true);
    user.update(value => ({ ...value, id: OTHER }));
    TestBed.tick();
    expect(ownKnown()).toBe(false);
    getRequest().flush(feed());
    await settle();
    expect(ownKnown()).toBe(true);
  });

  it('keeps the exact note on DELETE failure, retries without optimistic removal and never toasts', async () => {
    open();
    getRequest().flush(feed([wireNote('own')]));
    await settle();
    const failed = vi.fn();
    service.remove('own').subscribe({ error: failed });
    const deletion = http.expectOne(`${URL}/me/own`);
    expect(deletion.request.method).toBe('DELETE');
    expect(service.notes()[0].id).toBe('own');
    deletion.flush(
      { type: 'https://tpi.utn.frc/errors/notes-unavailable', status: 503 },
      { status: 503, statusText: 'Unavailable' },
    );
    expect(failed).toHaveBeenCalledOnce();
    expect(service.notes()[0].id).toBe('own');
    expect(toast.error).not.toHaveBeenCalled();
    service.remove('own').subscribe();
    http.expectOne(`${URL}/me/own`).flush(null, { status: 204, statusText: 'No Content' });
    expect(service.notes()).toEqual([]);
    expect(ownKnown()).toBe(true);
  });

  it('preserves a newer confirmed replacement when an older conditional DELETE completes', async () => {
    open();
    getRequest().flush(feed([wireNote('old')]));
    await settle();
    service.remove('old').subscribe();
    const deletion = http.expectOne(`${URL}/me/old`);
    service.publish('Replacement').subscribe();
    http.expectOne(`${URL}/me`).flush(wireNote('replacement'));
    deletion.flush(null, { status: 204, statusText: 'No Content' });
    expect(service.notes().map(note => note.id)).toEqual(['replacement']);
  });

  it('ignores an old account DELETE completion after the new account feed is confirmed', async () => {
    open();
    getRequest().flush(feed([wireNote('own')]));
    await settle();
    service.remove('own').subscribe();
    const deletion = http.expectOne(`${URL}/me/own`);
    user.update(value => ({ ...value, id: OTHER }));
    TestBed.tick();
    getRequest().flush(feed([wireNote('new-account', OTHER)]));
    await settle();
    deletion.flush(null, { status: 204, statusText: 'No Content' });
    expect(service.notes().map(note => note.id)).toEqual(['new-account']);
    expect(ownKnown()).toBe(true);
  });

  const largeRoster = Array.from({ length: 125 }, (_, index) => ({
    userId: `00000000-0000-4000-8000-${String(index + 100).padStart(12, '0')}`,
    name: `Peer ${index}`,
    role: 'STUDENT',
  }));

  it('retains a live professor note for the real lowercase admin UI identity without a cohort', async () => {
    user.update(value => ({ ...value, role: 'admin' }));
    service.configure(true, null, [], 'ALL');
    TestBed.tick();
    const request = getRequest();
    request.flush({
      ...feed([wireNote('professor-note', PEER)]),
      authors: [{ user_id: PEER, name: 'Agustín Baldassari', role: 'PROFESSOR' }],
      next_cursor: null,
    });
    await settle();
    expect(service.notes().map(note => note.authorId)).toEqual([PEER]);
    expect(service.authors()).toEqual([
      { userId: PEER, name: 'Agustín Baldassari', role: 'PROFESSOR' },
    ]);
    expect(request.request.params.get('author_role')).toBe('ALL');
    expect(request.request.params.has('cohort_id')).toBe(false);
  });

  it.each(['student', 'teacher'])(
    'uses the canonical Chat role for legacy %s UI identities',
    async role => {
      user.update(value => ({ ...value, role }));
      open();
      const request = getRequest();
      request.flush(feed([wireNote('peer-note', PEER)]));
      await settle();
      expect(service.notes().map(note => note.authorId)).toEqual([PEER]);
      expect(request.request.params.get('cohort_id')).toBe(COHORT);
      expect(request.request.params.get('peer_ids')).toBe(PEER);
      expect(request.request.params.has('author_role')).toBe(false);
    },
  );

  it('traverses more than 100 authors in ten-note batches, buffers results and stays single-flight', async () => {
    service.configure(true, COHORT, [...largeRoster, ...largeRoster]);
    TestBed.tick();
    let requests = 0;
    let previous = 0;
    while (previous < largeRoster.length) {
      const request = http.match(request => request.method === 'GET');
      expect(request.length).toBeLessThanOrEqual(1);
      if (request.length) {
        requests++;
        const ids = request[0].request.params.get('peer_ids')!.split(',');
        expect(ids.length).toBeLessThanOrEqual(20);
        service.loadMore();
        service.loadMore();
        TestBed.tick();
        http.expectNone(request => request.method === 'GET');
        request[0].flush(feed([wireNote('own'), ...ids.map(id => wireNote(id, id))]));
        await settle();
      }
      const count = service.notes().filter(note => note.authorId !== OWNER).length;
      expect(count - previous).toBeGreaterThan(0);
      expect(count - previous).toBeLessThanOrEqual(10);
      expect(service.notes()[0].authorId).toBe(OWNER);
      previous = count;
      service.loadMore();
      TestBed.tick();
    }
    expect(requests).toBe(7);
    expect(new Set(service.notes().map(note => note.authorId)).size).toBe(126);
    expect(service.hasMore()).toBe(false);
    service.loadMore();
    TestBed.tick();
    http.expectNone(() => true);
  });

  it('bounds sparse discovery to two windows per action and continues at the cursor', async () => {
    service.configure(true, COHORT, largeRoster);
    TestBed.tick();
    getRequest().flush(feed());
    await new Promise(resolve => setTimeout(resolve, 0));
    TestBed.tick();
    getRequest().flush(feed());
    await settle();
    http.expectNone(() => true);
    expect(service.loading()).toBe(false);
    expect(service.hasMore()).toBe(true);
    service.loadMore();
    TestBed.tick();
    const next = getRequest();
    expect(next.request.params.get('peer_ids')!.split(',')[0]).toBe(largeRoster[40].userId);
    next.flush(feed([wireNote('found', largeRoster[40].userId)]));
    await new Promise(resolve => setTimeout(resolve, 0));
    TestBed.tick();
    getRequest().flush(feed());
    await settle();
    expect(service.notes().map(note => note.id)).toEqual(['found']);
    http.expectNone(() => true);
  });

  it('keeps earlier tiles and retries only the failed later window without automatic requests', async () => {
    service.configure(true, COHORT, largeRoster);
    TestBed.tick();
    getRequest().flush(
      feed(largeRoster.slice(0, 10).map(person => wireNote(person.userId, person.userId))),
    );
    await settle();
    const before = service.notes();
    service.loadMore();
    TestBed.tick();
    const failed = getRequest();
    const ids = failed.request.params.get('peer_ids');
    failed.error(new ProgressEvent('error'));
    await settle();
    expect(service.notes()).toEqual(before);
    http.expectNone(() => true);
    service.loadMore();
    TestBed.tick();
    http.expectNone(() => true);
    service.refresh();
    TestBed.tick();
    const retry = getRequest();
    expect(retry.request.params.get('peer_ids')).toBe(ids);
    retry.flush(
      feed(largeRoster.slice(20, 30).map(person => wireNote(person.userId, person.userId))),
    );
    await settle();
    expect(service.notes().slice(0, 10)).toEqual(before);
    expect(service.notes()).toHaveLength(20);
  });

  it('discards expired buffered notes and never displays duplicate or unrequested authors', async () => {
    service.configure(true, COHORT, largeRoster.slice(0, 20));
    TestBed.tick();
    const peers = largeRoster.slice(0, 20).map(person => wireNote(person.userId, person.userId));
    getRequest().flush(feed([...peers, peers[0], wireNote('unrequested', OTHER)]));
    await settle();
    expect(service.notes()).toHaveLength(10);
    vi.mocked(Date.now).mockReturnValue(NOW + 3_600_000);
    service.loadMore();
    TestBed.tick();
    expect(service.notes()).toEqual([]);
    expect(service.hasMore()).toBe(false);
    http.expectNone(() => true);
  });

  it('cancels an in-flight later read on close and restarts discovery on reopen', async () => {
    service.configure(true, COHORT, largeRoster);
    TestBed.tick();
    getRequest().flush(
      feed(largeRoster.slice(0, 10).map(person => wireNote(person.userId, person.userId))),
    );
    await settle();
    service.loadMore();
    TestBed.tick();
    const pending = getRequest();
    service.configure(false, COHORT, largeRoster);
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve, 0));
    TestBed.tick();
    expect(pending.cancelled).toBe(true);
    expect(service.loading()).toBe(false);
    expect(service.hasMore()).toBe(false);
    service.configure(true, COHORT, largeRoster);
    TestBed.tick();
    const reopened = getRequest();
    expect(reopened.request.params.get('peer_ids')!.split(',')[0]).toBe(largeRoster[0].userId);
    reopened.flush(
      feed(largeRoster.slice(0, 10).map(person => wireNote(person.userId, person.userId))),
    );
    await settle();
    expect(service.notes()).toHaveLength(10);
  });

  it('resource destruction cancels a pending read', () => {
    open();
    const pending = getRequest();
    TestBed.resetTestingModule();
    expect(pending.cancelled).toBe(true);
  });

  it('preserves a confirmed own mutation when a later discovery window finishes', async () => {
    service.configure(true, COHORT, largeRoster);
    TestBed.tick();
    getRequest().flush(
      feed([
        wireNote('old'),
        ...largeRoster.slice(0, 10).map(person => wireNote(person.userId, person.userId)),
      ]),
    );
    await settle();
    service.loadMore();
    TestBed.tick();
    const pending = getRequest();
    service.publish('Replacement').subscribe();
    http.expectOne(`${URL}/me`).flush(wireNote('replacement'));
    pending.flush(
      feed([
        wireNote('old'),
        ...largeRoster.slice(20, 30).map(person => wireNote(person.userId, person.userId)),
      ]),
    );
    await settle();
    expect(service.notes()[0].id).toBe('replacement');
    expect(service.notes()).toHaveLength(21);
  });

  it('does not request while hidden; reads one bounded cohort query and converts the actual wire', async () => {
    http.expectNone(() => true);
    open();
    const request = getRequest();
    expect(request.request.params.get('cohort_id')).toBe(COHORT);
    expect(request.request.params.get('peer_ids')).toBe(PEER);
    request.flush(feed([wireNote('own'), wireNote('peer', PEER)], true));
    await settle();
    expect(service.notes().map(note => note.authorId)).toEqual([OWNER, PEER]);
    expect(service.visibilityPartial()).toBe(true);
    http.expectNone(request => request.url.includes('profile'));
  });

  it('keeps non-admin own-only discovery and never forwards admin filters', async () => {
    service.configure(true, null, roster, 'ADMIN');
    TestBed.tick();
    const own = getRequest();
    expect(own.request.params.keys()).toEqual([]);
    service.configure(true, COHORT, [{ ...roster[0], role: 'PROFESSOR' }], 'PROFESSOR');
    TestBed.tick();
    expect(own.cancelled).toBe(true);
    const request = getRequest();
    expect(request.request.params.get('author_role')).toBeNull();
    expect(request.request.params.get('peer_ids')).toBe(PEER);
    request.flush(feed([wireNote('peer', PEER)]));
    await settle();
    expect(service.notes()[0].authorId).toBe(PEER);
  });

  it('discovers all admin-visible roles using server cursors and buffered ten-note reveals', async () => {
    user.update(value => ({ ...value, role: 'ADMIN' }));
    open();
    let previous = 0;
    let requests = 0;
    while (previous < largeRoster.length) {
      const reads = http.match(request => request.method === 'GET');
      expect(reads.length).toBeLessThanOrEqual(1);
      if (reads.length) {
        const request = reads[0];
        const offset = requests * 20;
        expect(request.request.params.get('author_role')).toBe('ALL');
        expect(request.request.params.get('cohort_id')).toBeNull();
        expect(request.request.params.get('peer_ids')).toBeNull();
        expect(request.request.params.get('after')).toBe(
          offset ? largeRoster[offset - 1].userId : null,
        );
        const people = largeRoster.slice(offset, offset + 20).map((person, index) => ({
          user_id: person.userId,
          name: person.name,
          role: ['ADMIN', 'PROFESSOR', 'STUDENT', 'GESTOR'][index % 4],
        }));
        service.loadMore();
        TestBed.tick();
        http.expectNone(request => request.method === 'GET');
        request.flush({
          ...feed([
            wireNote('own'),
            ...people.map(person => wireNote(person.user_id, person.user_id)),
          ]),
          authors: people,
          next_cursor: offset + 20 < largeRoster.length ? people.at(-1)!.user_id : null,
        });
        requests++;
        await settle();
      }
      const count = service.notes().length - 1;
      expect(count - previous).toBeGreaterThan(0);
      expect(count - previous).toBeLessThanOrEqual(10);
      previous = count;
      service.loadMore();
      TestBed.tick();
    }
    expect(requests).toBe(7);
    expect(service.authors()).toHaveLength(125);
    expect(new Set(service.authors().map(person => person.role)).size).toBe(4);
    expect(service.hasMore()).toBe(false);
    http.expectNone(() => true);
  });

  it('cancels admin filter scopes, drops mismatched authors, retries the same cursor and resets on demotion', async () => {
    user.update(value => ({ ...value, role: 'ADMIN' }));
    open();
    const all = getRequest();
    service.configure(true, COHORT, roster, 'PROFESSOR');
    TestBed.tick();
    expect(all.cancelled).toBe(true);
    const professors = getRequest();
    expect(professors.request.params.get('author_role')).toBe('PROFESSOR');
    professors.flush({
      ...feed([wireNote('prof', PEER), wireNote('wrong-role', OTHER)]),
      authors: [
        { user_id: PEER, name: 'Professor Lee', role: 'PROFESSOR' },
        { user_id: OTHER, name: 'Admin', role: 'ADMIN' },
      ],
      next_cursor: PEER,
    });
    await new Promise(resolve => setTimeout(resolve, 0));
    TestBed.tick();
    const failed = getRequest();
    expect(failed.request.params.get('after')).toBe(PEER);
    failed.error(new ProgressEvent('error'));
    await settle();
    service.refresh();
    TestBed.tick();
    const retry = getRequest();
    expect(retry.request.params.get('after')).toBe(PEER);
    retry.flush({ ...feed(), next_cursor: null, authors: [] });
    await settle();
    expect(service.notes().map(note => note.id)).toEqual(['prof']);
    expect(service.authors().map(person => person.role)).toEqual(['PROFESSOR']);
    service.configure(true, null, [], 'ADMIN');
    expect(service.notes()).toEqual([]);
    expect(service.authors()).toEqual([]);
    TestBed.tick();
    const admins = getRequest();
    expect(admins.request.params.get('author_role')).toBe('ADMIN');
    user.update(value => ({ ...value, role: 'STUDENT' }));
    service.configure(true, COHORT, roster, 'ADMIN');
    TestBed.tick();
    expect(admins.cancelled).toBe(true);
    const academic = getRequest();
    expect(academic.request.params.get('author_role')).toBeNull();
    expect(academic.request.params.keys()).toEqual([]);
    academic.flush(feed());
    await settle();
    expect(service.notes()).toEqual([]);
    service.configure(true, COHORT, roster, 'ALL');
    TestBed.tick();
    const students = getRequest();
    expect(students.request.params.get('author_role')).toBeNull();
    expect(students.request.params.get('cohort_id')).toBe(COHORT);
    expect(students.request.params.get('peer_ids')).toBe(PEER);
    students.flush(feed());
    await settle();
  });

  it('R01: keeps publication confirmed while a previously started GET finishes later', async () => {
    open();
    const stale = getRequest();
    service.publish('  New note  ').subscribe();
    const put = http.expectOne(`${URL}/me`);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ text: 'New note' });
    put.flush(wireNote('new'));
    TestBed.tick();
    stale.flush(feed([wireNote('old'), wireNote('peer', PEER)]));
    await settle();
    expect(service.notes().find(note => note.authorId === OWNER)?.id).toBe('new');
    expect(service.notes().some(note => note.authorId === PEER)).toBe(true);
  });

  it('R01: keeps deletion confirmed while a previously started GET finishes later', async () => {
    open();
    const stale = getRequest();
    service.remove('old').subscribe();
    const deletion = http.expectOne(`${URL}/me/old`);
    expect(deletion.request.method).toBe('DELETE');
    deletion.flush(null, { status: 204, statusText: 'No Content' });
    TestBed.tick();
    stale.flush(feed([wireNote('old')]));
    await settle();
    expect(service.notes()).toEqual([]);
  });

  it('accepts a fresh read after mutation and refreshes when the mounted panel reopens', async () => {
    open();
    getRequest().flush(feed());
    await settle();
    service.publish('New').subscribe();
    http.expectOne(`${URL}/me`).flush(wireNote('new'));
    TestBed.tick();
    service.configure(false, COHORT, roster);
    TestBed.tick();
    service.configure(true, COHORT, roster);
    TestBed.tick();
    getRequest().flush(feed([wireNote('another-tab')]));
    await settle();
    expect(service.notes()[0].id).toBe('another-tab');
  });

  it('R02: expires against server time on interaction even when the local clock is skewed', async () => {
    vi.mocked(Date.now).mockReturnValue(NOW - 86_400_000);
    open();
    getRequest().flush(feed([wireNote('own')]));
    await settle();
    expect(service.notes()).toHaveLength(1);
    vi.mocked(Date.now).mockReturnValue(NOW - 86_400_000 + 3_600_000);
    service.touch();
    expect(service.notes()).toEqual([]);
    http.expectNone(() => true);
  });

  it('drops previous cohort peers immediately, cancels its read and requests only the new cohort', async () => {
    open();
    getRequest().flush(feed([wireNote('own'), wireNote('peer', PEER)]));
    await settle();
    service.refresh();
    TestBed.tick();
    const stale = getRequest();
    service.configure(true, OTHER, []);
    expect(service.notes().map(note => note.authorId)).toEqual([OWNER]);
    TestBed.tick();
    expect(stale.cancelled).toBe(true);
    getRequest().flush(feed([wireNote('own')]));
    await settle();
    expect(service.notes().map(note => note.authorId)).toEqual([OWNER]);
  });

  it('R03: receives an ApiError from the real interceptor and exposes only a localized key', async () => {
    open();
    getRequest().flush(
      {
        type: 'https://tpi.utn.frc/errors/notes-unavailable',
        status: 503,
        title: 'Internal detail',
        detail: 'Redis hostname',
      },
      { status: 503, statusText: 'Unavailable' },
    );
    await settle();
    expect(service.feed.error()).toBeInstanceOf(ApiError);
    expect(service.readError()).toBe('chat.notes.errors.unavailable');
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('preserves confirmed data on read and mutation failure, with no automatic retry loop', async () => {
    open();
    getRequest().flush(feed([wireNote('own')]));
    await settle();
    service.publish('Replacement').subscribe({ error: () => undefined });
    http
      .expectOne(`${URL}/me`)
      .flush(
        { type: 'https://tpi.utn.frc/errors/too-many-attempts', status: 429 },
        { status: 429, statusText: 'Too Many Requests' },
      );
    service.refresh();
    TestBed.tick();
    getRequest().error(new ProgressEvent('error'));
    await settle();
    expect(service.notes()[0].id).toBe('own');
    expect(service.readError()).toBe('chat.notes.errors.generic');
    http.expectNone(() => true);
  });

  it('clears notes on an account boundary and ignores completion of the previous account mutation', async () => {
    open();
    getRequest().flush(feed([wireNote('own')]));
    await settle();
    service.publish('Old session').subscribe();
    const pending = http.expectOne(`${URL}/me`);
    user.update(value => ({ ...value, id: OTHER }));
    TestBed.tick();
    expect(service.notes()).toEqual([]);
    pending.flush(wireNote('old-session'));
    TestBed.tick();
    expect(service.notes()).toEqual([]);
    getRequest().flush(feed());
    await settle();
  });
});
