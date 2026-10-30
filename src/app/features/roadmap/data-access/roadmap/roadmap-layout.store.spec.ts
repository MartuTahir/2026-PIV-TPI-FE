import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import type { RoadmapLayoutDocument } from '../../domain/roadmap-layout.models';
import { RoadmapDataPort } from './roadmap-data.port';
import { RoadmapLayoutStore } from './roadmap-layout.store';

describe('RoadmapLayoutStore fallback', () => {
  const key = 'roadmap.layout.store.spec';
  afterEach(() => {
    localStorage.removeItem(key);
    localStorage.removeItem(`${key}.routes`);
    TestBed.resetTestingModule();
  });

  it('keeps local data and persists edits when the endpoint is unavailable', async () => {
    localStorage.setItem(key, JSON.stringify([['section', { x: 3, y: 4 }]]));
    const port = { loadLayout: () => throwError(() => ({ status: 501 })) };
    TestBed.configureTestingModule({
      providers: [RoadmapLayoutStore, { provide: RoadmapDataPort, useValue: port }],
    });
    const store = TestBed.inject(RoadmapLayoutStore);
    store.configure('roadmap', key, true, new Map());
    await Promise.resolve();
    expect(store.regionOffsets().get('section')).toEqual({ x: 3, y: 4 });
    store.setOffsets(new Map([['section', { x: 5, y: 6 }]]));
    expect(JSON.parse(localStorage.getItem(key) ?? '[]')).toEqual([['section', { x: 5, y: 6 }]]);
  });

  it('migrates local data on 404 with a wildcard and clears it only on success', async () => {
    localStorage.setItem(key, JSON.stringify([['section', { x: 3, y: 4 }]]));
    let match = '';
    const port = {
      loadLayout: () => of(null),
      saveLayout: (_id: string, document: RoadmapLayoutDocument, etag: string) => {
        match = etag;
        return of({ document, etag: '"1"' });
      },
    };
    TestBed.configureTestingModule({
      providers: [RoadmapLayoutStore, { provide: RoadmapDataPort, useValue: port }],
    });
    const store = TestBed.inject(RoadmapLayoutStore);
    store.configure('roadmap', key, true, new Map());
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(match).toBe('*');
    expect(localStorage.getItem(key)).toBeNull();
  });

  it('never migrates for read-only users and retains data on failed migration', async () => {
    localStorage.setItem(key, JSON.stringify([['section', { x: 3, y: 4 }]]));
    let saves = 0;
    const port = {
      loadLayout: () => of(null),
      saveLayout: () => {
        saves++;
        return throwError(() => ({ status: 501 }));
      },
    };
    TestBed.configureTestingModule({
      providers: [RoadmapLayoutStore, { provide: RoadmapDataPort, useValue: port }],
    });
    const store = TestBed.inject(RoadmapLayoutStore);
    store.configure('roadmap', key, false, new Map());
    await Promise.resolve();
    await Promise.resolve();
    expect(saves).toBe(0);
    store.configure('roadmap', key, true, new Map());
    await Promise.resolve();
    await Promise.resolve();
    expect(saves).toBe(1);
    expect(localStorage.getItem(key)).not.toBeNull();
  });

  it('converts legacy route format with start, end, basis, and sourceSide/targetSide to sourceAnchor/targetAnchor', () => {
    const legacy = [
      [
        'rel-1',
        {
          sourceSide: 'right',
          targetSide: 'left',
          waypoints: [{ x: 100, y: 50 }],
          start: { x: 40, y: 50 },
          end: { x: 160, y: 50 },
          basis: { source: { x: 0, y: 0, width: 40, height: 40 } },
        },
      ],
    ];
    localStorage.setItem(`${key}.routes`, JSON.stringify(legacy));
    TestBed.configureTestingModule({
      providers: [RoadmapLayoutStore],
    });
    const store = TestBed.inject(RoadmapLayoutStore);
    store.configure('roadmap', key, true, new Map());
    const route = store.edgeRoutes().get('rel-1');
    expect(route).toBeDefined();
    expect(route!.sourceAnchor).toEqual({ side: 'right', t: 0.5 });
    expect(route!.targetAnchor).toEqual({ side: 'left', t: 0.5 });
    expect(route!.waypoints).toEqual([{ x: 100, y: 50 }]);
    const routeObj = route as unknown as Record<string, unknown>;
    expect(routeObj['start']).toBeUndefined();
    expect(routeObj['end']).toBeUndefined();
    expect(routeObj['basis']).toBeUndefined();
  });

  it('clears both regionOffsets and edgeRoutes on reset', async () => {
    TestBed.configureTestingModule({
      providers: [RoadmapLayoutStore],
    });
    const store = TestBed.inject(RoadmapLayoutStore);
    store.configure('roadmap', key, true, new Map());
    store.setOffsets(new Map([['section-1', { x: 20, y: 30 }]]));
    store.setRoutes(
      new Map([
        [
          'rel-1',
          {
            sourceAnchor: { side: 'right', t: 0.5 },
            targetAnchor: { side: 'left', t: 0.5 },
            waypoints: [{ x: 100, y: 50 }],
          },
        ],
      ]),
    );
    expect(store.regionOffsets().size).toBe(1);
    expect(store.edgeRoutes().size).toBe(1);
    await store.reset();
    expect(store.regionOffsets().size).toBe(0);
    expect(store.edgeRoutes().size).toBe(0);
  });
});
