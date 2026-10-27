import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { API_BASE_URL } from '../../core/http/api-base-url.token';
import { BankDataPort } from './data-access/bank/bank-data.port';
import { BadgesDataPort } from './data-access/badges/badges-data.port';
import { HttpBadgesAdapter } from './data-access/badges-http/http-badges.adapter';
import { GroupProgressDataPort } from './data-access/group-progress/group-progress-data.port';
import { HttpGroupProgressAdapter } from './data-access/group-progress/http-group-progress.adapter';
import { InventoryDataPort } from './data-access/inventory/inventory-data.port';
import { HttpInventoryAdapter } from './data-access/inventory/inventory-http.adapter';
import { RoadmapDataPort } from './data-access/roadmap/roadmap-data.port';
import { HttpRoadmapAdapter } from './data-access/roadmap-http/http-roadmap.adapter';
import { ROADMAP_DATA_PROVIDERS, ROADMAP_PROVIDERS } from './roadmap.providers';

const COURSE = '10000000-0000-4000-8000-000000000001';
const STUDENT = '20000000-0000-4000-8000-000000000001';

/** B3: production wiring cannot make a mock/localStorage balance authoritative. */
describe('Roadmap production data providers', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: '/api' },
        ...ROADMAP_PROVIDERS,
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('binds progress, inventory, badges and group progress to HTTP adapters', () => {
    expect(TestBed.inject(RoadmapDataPort)).toBeInstanceOf(HttpRoadmapAdapter);
    expect(TestBed.inject(InventoryDataPort)).toBeInstanceOf(HttpInventoryAdapter);
    expect(TestBed.inject(BadgesDataPort)).toBeInstanceOf(HttpBadgesAdapter);
    expect(TestBed.inject(GroupProgressDataPort)).toBeInstanceOf(HttpGroupProgressAdapter);
  });

  it('does not expose the mock bank through either production provider list', () => {
    expect(TestBed.inject(BankDataPort, null)).toBeNull();
    expect(ROADMAP_PROVIDERS).toEqual(expect.arrayContaining(ROADMAP_DATA_PROVIDERS));
  });

  it('does not read localStorage to construct the production data ports', () => {
    const read = vi.spyOn(localStorage, 'getItem').mockImplementation(() => {
      throw new Error('browser storage is unavailable');
    });
    expect(TestBed.inject(RoadmapDataPort)).toBeInstanceOf(HttpRoadmapAdapter);
    expect(TestBed.inject(InventoryDataPort)).toBeInstanceOf(HttpInventoryAdapter);
    expect(read).not.toHaveBeenCalled();
  });

  it('uses the supplied session/course context and server progress despite poisoned mock storage', async () => {
    localStorage.setItem(
      `bank-mock-v2-${COURSE}-${STUDENT}`,
      JSON.stringify({ coins: 999999, xp: 999999, lives: 999, lastFetch: Date.now() }),
    );
    const result = firstValueFrom(TestBed.inject(RoadmapDataPort).getProgress(STUDENT, COURSE));
    const req = http.expectOne(`/api/roadmap/courses/${COURSE}/students/${STUDENT}/progress`);
    expect(req.request.method).toBe('GET');
    req.flush({
      success: true,
      timestamp: '2026-10-27T12:00:00Z',
      data: {
        studentId: STUDENT,
        courseId: COURSE,
        xpTotal: 42,
        currentLives: 2,
        nodes: [],
      },
    });
    expect(await result).toMatchObject({
      studentId: STUDENT,
      courseCohortId: COURSE,
      xpTotal: 42,
      currentLives: 2,
    });
  });

  it('reads the inventory balance from the server rather than the old bank cache', async () => {
    localStorage.setItem(
      `bank-mock-v2-${COURSE}-${STUDENT}`,
      JSON.stringify({ coins: 999999, xp: 999999, lives: 999, lastFetch: Date.now() }),
    );
    const result = firstValueFrom(TestBed.inject(InventoryDataPort).getInventory(COURSE));
    http.expectOne(`/api/roadmap/courses/${COURSE}/inventory`).flush({
      courseId: COURSE,
      studentId: STUDENT,
      currentLives: 2,
      reservedLives: 1,
      freeLives: 1,
      availableBalance: 17,
      items: [],
      stale: false,
      retrievedAt: '2026-10-27T12:00:00Z',
      notice: null,
    });
    expect(await result).toMatchObject({ currentLives: 2, availableBalance: 17, stale: false });
  });

  it('propagates an unavailable backend instead of falling back to a saved mock balance', async () => {
    localStorage.setItem(
      `bank-mock-v2-${COURSE}-${STUDENT}`,
      JSON.stringify({ coins: 999999, xp: 999999, lives: 999, lastFetch: Date.now() }),
    );
    const result = firstValueFrom(TestBed.inject(RoadmapDataPort).getProgress(STUDENT, COURSE));
    const failure = expect(result).rejects.toMatchObject({ status: 503 });
    http
      .expectOne(`/api/roadmap/courses/${COURSE}/students/${STUDENT}/progress`)
      .flush({}, { status: 503, statusText: 'Unavailable' });
    await failure;
  });
});
