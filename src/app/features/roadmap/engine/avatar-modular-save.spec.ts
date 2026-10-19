import { afterEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of } from 'rxjs';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import { AvatarModularService } from './avatar-modular.service';
import { MODULAR_CONFIG_KEY, sanitizeConfigModular } from './avatar-config';

describe('AvatarModularService.save', () => {
  afterEach(() => localStorage.removeItem(MODULAR_CONFIG_KEY));

  it('persists the config with the same key the city writes', () => {
    TestBed.configureTestingModule({});
    const srv = TestBed.inject(AvatarModularService);
    const saved = srv.save(sanitizeConfigModular({ characterClass: 'Mage', pet: 'owl' }));
    expect(saved.characterClass).toBe('Mage');
    const raw = JSON.parse(localStorage.getItem(MODULAR_CONFIG_KEY)!) as {
      characterClass: string;
      pet: string;
    };
    expect(raw.characterClass).toBe('Mage');
    expect(raw.pet).toBe('owl');
    // Roundtrip: read returns what was saved.
    expect(srv.read()?.characterClass).toBe('Mage');
  });

  it('sanitizes before persisting (invalid class falls back to Knight)', () => {
    TestBed.configureTestingModule({});
    const srv = TestBed.inject(AvatarModularService);
    const saved = srv.save(sanitizeConfigModular({ characterClass: 'Ninja' }));
    expect(saved.characterClass).toBe('Knight');
    expect(
      (JSON.parse(localStorage.getItem(MODULAR_CONFIG_KEY)!) as { characterClass: string })
        .characterClass,
    ).toBe('Knight');
  });
});

describe('AvatarModularService.applyArchetype', () => {
  it('propagates the class to head, torso, pants, shoes, hair and beard', () => {
    TestBed.configureTestingModule({});
    const srv = TestBed.inject(AvatarModularService);
    const base = sanitizeConfigModular({ characterClass: 'Knight' });
    const next = srv.applyArchetype(base, 'Mage');
    expect(next.characterClass).toBe('Mage');
    expect(next.headStyle).toBe('Mage');
    expect(next.topStyle).toBe('Mage');
    expect(next.pantsStyle).toBe('Mage');
    expect(next.shoesStyle).toBe('Mage');
    expect(next.hairStyle).toBe('default');
    expect(next.beardStyle).toBe('none');
  });

  it('beard according to class and face covering kept', () => {
    TestBed.configureTestingModule({});
    const srv = TestBed.inject(AvatarModularService);
    const base = sanitizeConfigModular({});
    expect(srv.applyArchetype(base, 'Barbarian').beardStyle).toBe('long');
    expect(srv.applyArchetype(base, 'Ranger').beardStyle).toBe('short');
    const withMask = sanitizeConfigModular({ beardStyle: 'mask' });
    expect(srv.applyArchetype(withMask, 'Barbarian').beardStyle).toBe('mask');
  });

  it('keeps accessories, pet, hands and colors when changing archetype', () => {
    TestBed.configureTestingModule({});
    const srv = TestBed.inject(AvatarModularService);
    const loaded = sanitizeConfigModular({
      characterClass: 'Knight',
      hairColor: '#1E1726',
      backItem: 'guitar',
      guitarColor: 'B',
      headItem: 'headphones',
      pet: 'owl',
      rightHandItem: 'mouse_gamer',
      leftHandItem: 'mate_argentino',
    });
    const next = srv.applyArchetype(loaded, 'Mage');
    expect(next.characterClass).toBe('Mage');
    expect(next.headStyle).toBe('Mage');
    expect(next.hairColor).toBe('#1E1726');
    expect(next.backItem).toBe('guitar');
    expect(next.guitarColor).toBe('B');
    expect(next.headItem).toBe('headphones');
    expect(next.pet).toBe('owl');
    expect(next.rightHandItem).toBe('mouse_gamer');
    expect(next.leftHandItem).toBe('mate_argentino');
  });
});

describe('AvatarModularService.applyHead', () => {
  it('resets hair and adjusts beard according to head', () => {
    TestBed.configureTestingModule({});
    const srv = TestBed.inject(AvatarModularService);
    const base = sanitizeConfigModular({ hairStyle: 'mage', beardStyle: 'short' });
    const next = srv.applyHead(base, 'Barbarian');
    expect(next.headStyle).toBe('Barbarian');
    expect(next.hairStyle).toBe('default');
    expect(next.beardStyle).toBe('long');
  });
});

describe('AvatarModularService.useCourse (#203)', () => {
  const pending = new Map<string, Subject<unknown>>();
  const puts: string[] = [];
  const http = {
    get: (url: string): Observable<unknown> => {
      const answer = new Subject<unknown>();
      pending.set(url, answer);
      return answer.asObservable();
    },
    put: (url: string): Observable<unknown> => {
      puts.push(url);
      return of({ data: { avatar: null } });
    },
  };
  const answer = (courseId: string, avatar: unknown): void => {
    const url = `/roadmap/courses/${courseId}/students/me/avatar`;
    pending.get(url)!.next({ data: { avatar } });
    pending.get(url)!.complete();
  };

  afterEach(() => {
    pending.clear();
    puts.length = 0;
    localStorage.removeItem(MODULAR_CONFIG_KEY);
  });

  function service(): AvatarModularService {
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: http }],
    });
    return TestBed.inject(AvatarModularService);
  }

  it('ignores the answer of a course the student already left', async () => {
    const srv = service();
    const first = srv.useCourse('course-a');
    const second = srv.useCourse('course-b');
    answer('course-b', { characterClass: 'Mage' });
    await second;
    answer('course-a', { characterClass: 'Rogue' });
    await first;

    expect(srv.read()?.characterClass).toBe('Mage');
  });

  it('never shows the local avatar of another course when this one has none', async () => {
    localStorage.setItem(MODULAR_CONFIG_KEY, JSON.stringify({ characterClass: 'Mage' }));
    const srv = service();
    const loading = srv.useCourse('course-a');
    answer('course-a', null);
    await loading;

    expect(srv.read()).toBeNull();
  });

  it('falls back to the local avatar outside a course', async () => {
    localStorage.setItem(MODULAR_CONFIG_KEY, JSON.stringify({ characterClass: 'Mage' }));
    const srv = service();
    await srv.useCourse(null);

    expect(srv.read()?.characterClass).toBe('Mage');
  });

  it('keeps an avatar edited inside the course when the backend has none for it yet', async () => {
    const srv = service();
    const first = srv.useCourse('course-a');
    answer('course-a', null);
    await first;

    // The editor saves while the course is bound (the world entered it first).
    srv.save(sanitizeConfigModular({ characterClass: 'Mage' }));
    srv.flush();

    // Back in the world: the backend still reports no avatar for the course, and the local copy is
    // the one the student just made there, so the world must show it.
    const again = srv.useCourse('course-a');
    answer('course-a', null);
    await again;

    expect(srv.read()?.characterClass).toBe('Mage');
  });

  it('uploads the pending save as soon as the editor flushes', async () => {
    const srv = service();
    const loading = srv.useCourse('course-a');
    answer('course-a', null);
    await loading;

    srv.save(sanitizeConfigModular({ characterClass: 'Rogue' }));
    expect(puts).toEqual([]);

    srv.flush();
    expect(puts).toEqual(['/roadmap/courses/course-a/students/me/avatar']);
  });

  it('applies an avatar edited outside a course to the course the student enters', async () => {
    const srv = service();
    await srv.useCourse(null);
    srv.save(sanitizeConfigModular({ characterClass: 'Ranger' }));

    const loading = srv.useCourse('course-a');
    answer('course-a', null);
    await loading;

    expect(srv.read()?.characterClass).toBe('Ranger');
  });

  it('uploads to the course that was active when saved even if the course changes before flush', async () => {
    const srv = service();
    const loading = srv.useCourse('course-a');
    answer('course-a', null);
    await loading;

    srv.save(sanitizeConfigModular({ characterClass: 'Rogue' }));
    expect(puts).toEqual([]);

    // Student switches course before the debounce expires
    void srv.useCourse('course-b');
    srv.flush();

    expect(puts).toEqual(['/roadmap/courses/course-a/students/me/avatar']);
  });
});
