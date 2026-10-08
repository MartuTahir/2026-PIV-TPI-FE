import { firstValueFrom, of, Subject, throwError } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoadmapStore } from './roadmap.store';
import { RoadmapDataPort } from './roadmap-data.port';
import { InMemoryRoadmapAdapter } from './in-memory-roadmap.adapter';
import { Roadmap } from './roadmap.models';
import { COURSE_SEED_ID } from '../mocks/seed';
import { SaveFeedbackService } from '../feedback/save-feedback.service';

const OTHER_COURSE = '22222222-2222-2222-2222-222222222222';

describe('RoadmapStore', () => {
  let store: RoadmapStore;
  let port: RoadmapDataPort;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        RoadmapStore,
        SaveFeedbackService,
        { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
      ],
    });
    store = TestBed.inject(RoadmapStore);
    port = TestBed.inject(RoadmapDataPort);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('open(COURSE_SEED_ID) loads its roadmap, like any other course screen', () => {
    store.open(COURSE_SEED_ID);

    expect(store.courseCohortId()).toBe(COURSE_SEED_ID);
    expect(store.roadmap()?.courseCohortId).toBe(COURSE_SEED_ID);
    expect(store.sections().length).toBeGreaterThan(0);
  });

  it('loadCourses() lists the courses with the real size of their roadmap', async () => {
    store.open(COURSE_SEED_ID);
    await firstValueFrom(port.addSection(OTHER_COURSE, { name: 'Intro', xpThreshold: 0 }));

    store.loadCourses();

    const seed = store.courses().find(c => c.courseCohortId === COURSE_SEED_ID);
    const other = store.courses().find(c => c.courseCohortId === OTHER_COURSE);
    expect(seed?.sections).toBe(store.sections().length);
    expect(seed?.nodes).toBe(store.sections().reduce((n, s) => n + s.activities.length, 0));
    expect(other).toMatchObject({ sections: 1, nodes: 0 });
  });

  it('createCourse() creates the course, reloads the list and returns it', () => {
    let created = '';

    store.createCourse('Álgebra', course => (created = course.courseCohortId));

    expect(created).not.toBe('');
    expect(store.courses().find(c => c.courseCohortId === created)).toMatchObject({
      name: 'Álgebra',
      sections: 0,
      nodes: 0,
    });
  });

  it('removeCourse() removes it from the list, but never the seed course', () => {
    let created = '';
    store.createCourse('Álgebra', course => (created = course.courseCohortId));

    store.removeCourse(created);
    store.removeCourse(COURSE_SEED_ID);

    const ids = store.courses().map(c => c.courseCohortId);
    expect(ids).not.toContain(created);
    expect(ids).toContain(COURSE_SEED_ID);
  });

  it('open() switches the roadmap and the later mutations target that course', async () => {
    await firstValueFrom(port.addSection(OTHER_COURSE, { name: 'Intro', xpThreshold: 0 }));

    store.open(OTHER_COURSE);
    store.addSection({ name: 'Segunda', xpThreshold: 0 });

    expect(store.courseCohortId()).toBe(OTHER_COURSE);
    expect(store.sections().map(s => s.name)).toEqual(['Intro', 'Segunda']);
    const seed = await firstValueFrom(port.getRoadmap(COURSE_SEED_ID));
    expect(seed.sections.some(s => s.name === 'Segunda')).toBe(false);
  });

  it('open() of a course without roadmap leaves it empty instead of showing the previous one', () => {
    store.open(COURSE_SEED_ID);
    expect(store.sections().length).toBeGreaterThan(0);

    store.open(OTHER_COURSE);

    expect(store.courseCohortId()).toBe(OTHER_COURSE);
    expect(store.roadmap()).toBeNull();
    expect(store.sections()).toEqual([]);
  });

  it('the first section added to an empty course creates its roadmap and shows it', () => {
    store.open(OTHER_COURSE);

    store.addSection({ name: 'Intro', xpThreshold: 0 });

    expect(store.roadmap()?.courseCohortId).toBe(OTHER_COURSE);
    expect(store.sections().map(s => s.name)).toEqual(['Intro']);
  });

  it('going back to the seed course shows it again', () => {
    store.open(OTHER_COURSE);
    store.open(COURSE_SEED_ID);

    expect(store.roadmap()?.courseCohortId).toBe(COURSE_SEED_ID);
    expect(store.sections().length).toBeGreaterThan(0);
  });

  it('flags a course without roadmap (404) and builds it from the template', () => {
    store.open(OTHER_COURSE);
    expect(store.roadmap()).toBeNull();
    expect(store.roadmapMissing()).toBe(true);

    store.initFromTemplate();

    expect(store.roadmap()?.courseCohortId).toBe(OTHER_COURSE);
    expect(store.roadmapMissing()).toBe(false);
  });

  it('does not offer the template when the roadmap fails for another reason', () => {
    vi.spyOn(port, 'getRoadmap').mockReturnValue(
      throwError(() => Object.assign(new Error('down'), { status: 503 })),
    );

    store.open(OTHER_COURSE);

    expect(store.roadmapMissing()).toBe(false);
  });

  it('ignores a late answer for a course that is no longer open', () => {
    const late = new Subject<Roadmap>();
    const real = port.getRoadmap.bind(port);
    vi.spyOn(port, 'getRoadmap').mockImplementation(id =>
      id === OTHER_COURSE ? late.asObservable() : real(id),
    );

    store.open(OTHER_COURSE);
    store.open(COURSE_SEED_ID);
    late.next({ courseCohortId: OTHER_COURSE, name: 'Tarde', sections: [], connections: [] });

    expect(store.roadmap()?.courseCohortId).toBe(COURSE_SEED_ID);
  });

  it('updateRules saves the rule, reloads and calls onOk', () => {
    store.open(COURSE_SEED_ID);
    const ids = store.sections().flatMap(s => s.activities.map(a => a.id));
    const [a, b, target] = ids.slice(-3);
    const onOk = vi.fn();

    store.updateRules(target, 'OR', [a, b], onOk);

    expect(onOk).toHaveBeenCalledOnce();
    const node = store
      .sections()
      .flatMap(s => s.activities)
      .find(x => x.id === target);
    expect(node?.prerequisiteMode).toBe('OR');
    const prerequisites = store
      .connections()
      .filter(c => c.nodeDestinationId === target)
      .map(c => c.nodeOriginId);
    expect(prerequisites.sort()).toEqual([a, b].sort());
  });

  it('updateRules reports the rejection (cycle) through onError and keeps the roadmap', () => {
    store.open(COURSE_SEED_ID);
    const ids = store.sections().flatMap(s => s.activities.map(a => a.id));
    const [a, b] = ids.slice(-2);
    store.updateRules(b, 'AND', [a]);
    const before = store.roadmap();
    const onOk = vi.fn();
    const onError = vi.fn();

    store.updateRules(a, 'AND', [b], onOk, onError);

    expect(onOk).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ status: 409 }));
    expect(store.roadmap()).toEqual(before);
  });

  it('updateAvailability saves the flag, reloads and calls onOk (T-41.3)', () => {
    store.open(COURSE_SEED_ID);
    const target = store.sections().flatMap(s => s.activities.map(a => a.id))[0];
    const onOk = vi.fn();

    store.updateAvailability(target, false, onOk);

    expect(onOk).toHaveBeenCalledOnce();
    const node = store
      .sections()
      .flatMap(s => s.activities)
      .find(x => x.id === target);
    expect(node?.available).toBe(false);
  });

  it('level() loads the backend level of the open course (HU-38)', () => {
    const level = {
      level: 2,
      totalXp: 600,
      currentLevelXp: 500,
      nextLevelXp: 1200,
      xpToNextLevel: 600,
      maxLevel: false,
    };
    const spy = vi.spyOn(port, 'getMyLevel').mockReturnValue(of(level));

    expect(store.level()).toBeUndefined(); // nothing is fetched before a screen opens a course
    store.open(OTHER_COURSE);
    TestBed.tick();

    expect(spy).toHaveBeenCalledWith(OTHER_COURSE);
    expect(store.level()).toEqual(level);
  });

  it('level() stays empty when the backend refuses it (teacher, or student not enrolled)', () => {
    vi.spyOn(port, 'getMyLevel').mockReturnValue(throwError(() => ({ status: 403 })));

    store.open(OTHER_COURSE);
    TestBed.tick();

    expect(store.level()).toBeUndefined();
  });

  it('completedNodeIds() keeps only the nodes the backend reports as completed', () => {
    vi.spyOn(port, 'getProgress').mockReturnValue(
      of({
        studentId: 'stu-demo',
        courseCohortId: OTHER_COURSE,
        xpTotal: 120,
        currentLives: 3,
        nodes: [
          { nodeId: 'read-content', status: 'completed' },
          { nodeId: 'approved-challenge', status: 'completed' },
          { nodeId: 'next-challenge', status: 'enabled' },
          { nodeId: 'far-challenge', status: 'locked' },
        ],
      }),
    );

    store.open(OTHER_COURSE);
    TestBed.tick();

    expect([...store.completedNodeIds()]).toEqual(['read-content', 'approved-challenge']);
  });
});
