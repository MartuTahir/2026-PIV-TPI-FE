import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import { ToastService } from '../../../core/services/toast.service';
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

describe('AvatarModularService global avatar (#203)', () => {
  const pending: Subject<unknown>[] = [];
  const gets: string[] = [];
  const puts: string[] = [];
  const http = {
    get: (url: string): Observable<unknown> => {
      gets.push(url);
      const answer = new Subject<unknown>();
      pending.push(answer);
      return answer.asObservable();
    },
    put: (url: string): Observable<unknown> => {
      puts.push(url);
      return of({ data: { avatar: null } });
    },
  };

  afterEach(() => {
    pending.length = 0;
    gets.length = 0;
    puts.length = 0;
    localStorage.removeItem(MODULAR_CONFIG_KEY);
  });

  function service(): AvatarModularService {
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: http }],
    });
    return TestBed.inject(AvatarModularService);
  }

  function answer(index: number, avatar: unknown): void {
    pending[index].next({ data: { avatar } });
    pending[index].complete();
  }

  it('loads the one global avatar from the backend', async () => {
    const srv = service();
    const loading = srv.load();
    answer(0, { characterClass: 'Mage' });
    await loading;

    expect(gets).toEqual(['/roadmap/students/me/avatar']);
    expect(srv.read()?.characterClass).toBe('Mage');
  });

  it('treats a null backend answer as no avatar, even if the local cache has one', async () => {
    localStorage.setItem(MODULAR_CONFIG_KEY, JSON.stringify({ characterClass: 'Mage' }));
    const srv = service();
    const loading = srv.load();
    answer(0, null);
    await loading;

    expect(srv.read()).toBeNull();
  });

  it('falls back to the local cache only when the backend does not answer', async () => {
    localStorage.setItem(MODULAR_CONFIG_KEY, JSON.stringify({ characterClass: 'Mage' }));
    const srv = service();
    const loading = srv.load();
    pending[0].error(new Error('offline'));
    await loading;

    expect(srv.read()?.characterClass).toBe('Mage');
  });

  it('does not let a slower load replace an avatar the student just saved', async () => {
    const srv = service();
    const loading = srv.load();
    srv.save(sanitizeConfigModular({ characterClass: 'Rogue' }));
    answer(0, { characterClass: 'Mage' });
    await loading;

    expect(srv.read()?.characterClass).toBe('Rogue');
  });

  it('uploads the pending save to the global endpoint as soon as the editor flushes', () => {
    const srv = service();
    srv.save(sanitizeConfigModular({ characterClass: 'Rogue' }));
    expect(puts).toEqual([]);

    srv.flush();
    expect(puts).toEqual(['/roadmap/students/me/avatar']);
  });
});

describe('AvatarModularService upload failures', () => {
  let failures: number;
  let puts: unknown[];
  const toast = { error: vi.fn() };
  const http = {
    get: (): Observable<unknown> => of({ data: { avatar: null } }),
    put: (_url: string, body: unknown): Observable<unknown> => {
      puts.push(body);
      return failures-- > 0
        ? throwError(() => new Error('offline'))
        : of({ data: { avatar: null } });
    },
  };

  function service(): AvatarModularService {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: HttpGenericService, useValue: http },
        { provide: ToastService, useValue: toast },
      ],
    });
    return TestBed.inject(AvatarModularService);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    puts = [];
    toast.error.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.removeItem(MODULAR_CONFIG_KEY);
  });

  it('retries a failed upload and clears the failure once it goes through', () => {
    failures = 1;
    const srv = service();
    srv.save(sanitizeConfigModular({ characterClass: 'Rogue' }));

    vi.advanceTimersByTime(400);
    expect(puts).toHaveLength(1);
    expect(srv.saveFailed()).toBe(true);

    vi.advanceTimersByTime(3000);
    expect(puts).toHaveLength(2);
    expect(srv.saveFailed()).toBe(false);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('tells the student when the upload never goes through, and stops retrying', () => {
    failures = 99;
    const srv = service();
    srv.save(sanitizeConfigModular({ characterClass: 'Rogue' }));

    vi.advanceTimersByTime(60_000);

    expect(puts).toHaveLength(3);
    expect(srv.saveFailed()).toBe(true);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error.mock.calls[0][0]).toBe('No pudimos guardar tu avatar');
  });

  it('sends the newer edit, not the failed one, when the student keeps changing it', () => {
    failures = 1;
    const srv = service();
    srv.save(sanitizeConfigModular({ characterClass: 'Rogue' }));
    vi.advanceTimersByTime(400);
    srv.save(sanitizeConfigModular({ characterClass: 'Mage' }));

    vi.advanceTimersByTime(400);

    expect(puts).toHaveLength(2);
    expect((puts[1] as { avatar: { characterClass: string } }).avatar.characterClass).toBe('Mage');
    expect(srv.saveFailed()).toBe(false);
  });
});
