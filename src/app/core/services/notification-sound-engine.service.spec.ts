import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AUDIO_COOLDOWN_MS,
  CUSTOM_SOUNDS_STORAGE_KEY,
  NotificationSoundEngineService,
  playFallbackSynthChime,
  resolveSoundKindFromCategory,
} from './notification-sound-engine.service';

interface PrivateSoundEngine {
  playCustomAudio: (kind: string) => boolean;
  lastPlayedTimestamp: number;
}

const storageMap = new Map<string, string>();
const storageMock = {
  getItem: (k: string): string | null => storageMap.get(k) ?? null,
  setItem: (k: string, v: string): void => {
    storageMap.set(k, v);
  },
  removeItem: (k: string): void => {
    storageMap.delete(k);
  },
  clear: (): void => {
    storageMap.clear();
  },
};
if (typeof globalThis.localStorage === 'undefined') {
  Object.defineProperty(globalThis, 'localStorage', { value: storageMock, writable: true });
}

describe('NotificationSoundEngineService', () => {
  let service: NotificationSoundEngineService;

  beforeEach(() => {
    localStorage.removeItem(CUSTOM_SOUNDS_STORAGE_KEY);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [NotificationSoundEngineService],
    });
    service = TestBed.inject(NotificationSoundEngineService);
    service.resetState();
  });

  afterEach(() => {
    localStorage.removeItem(CUSTOM_SOUNDS_STORAGE_KEY);
    service.resetState();
    vi.restoreAllMocks();
  });

  it('initializes with custom sounds feature flag enabled', () => {
    expect(service.customSoundsEnabled()).toBe(true);
  });

  it('allows toggling feature flag programmatically', () => {
    service.setCustomSoundsEnabled(false);
    expect(service.customSoundsEnabled()).toBe(false);
    expect(localStorage.getItem(CUSTOM_SOUNDS_STORAGE_KEY)).toBe('false');

    service.setCustomSoundsEnabled(true);
    expect(service.customSoundsEnabled()).toBe(true);
    expect(localStorage.getItem(CUSTOM_SOUNDS_STORAGE_KEY)).toBe('true');
  });

  it('plays sound and suppresses immediate burst within cooldown window', () => {
    const priv = service as unknown as PrivateSoundEngine;
    const playSpy = vi.spyOn(priv, 'playCustomAudio').mockReturnValue(true);

    // First event triggers playback
    const firstResult = service.playSound('CHAT_INDIVIDUAL', 'msg-1');
    expect(firstResult).toBe(true);
    expect(playSpy).toHaveBeenCalledWith('CHAT_INDIVIDUAL');

    // Immediate second event within cooldown is suppressed
    const burstResult = service.playSound('CHAT_INDIVIDUAL', 'msg-2');
    expect(burstResult).toBe(false);
    expect(playSpy).toHaveBeenCalledTimes(1);
  });

  it('suppresses duplicate event IDs even after cooldown', () => {
    const priv = service as unknown as PrivateSoundEngine;
    const playSpy = vi.spyOn(priv, 'playCustomAudio').mockReturnValue(true);

    const first = service.playSound('CHALLENGES', 'challenge-event-1');
    expect(first).toBe(true);

    // Fast-forward lastPlayedTimestamp to bypass cooldown
    priv.lastPlayedTimestamp = Date.now() - (AUDIO_COOLDOWN_MS + 100);

    // Same event ID must not play again
    const second = service.playSound('CHALLENGES', 'challenge-event-1');
    expect(second).toBe(false);
    expect(playSpy).toHaveBeenCalledTimes(1);
  });

  it('delegates to fallback synthesizer chime when feature flag is disabled', () => {
    service.setCustomSoundsEnabled(false);
    const priv = service as unknown as PrivateSoundEngine;
    const customSpy = vi.spyOn(priv, 'playCustomAudio');

    const result = service.playSound('COURSES', 'course-evt-1');
    expect(result).toBe(true);
    expect(customSpy).not.toHaveBeenCalled();
  });

  it('supports fallback synth chime without throwing exceptions', () => {
    expect(() => playFallbackSynthChime()).not.toThrow();
  });

  it('suppresses audio when user sound preference is disabled (HU2/29 CA4 / BR-02)', () => {
    service.setUserSoundEnabled(false);
    expect(service.userSoundEnabled()).toBe(false);

    const priv = service as unknown as PrivateSoundEngine;
    const playSpy = vi.spyOn(priv, 'playCustomAudio');

    const result = service.playSound('CHAT_INDIVIDUAL', 'msg-user-1');
    expect(result).toBe(false);
    expect(playSpy).not.toHaveBeenCalled();
  });

  describe('resolveSoundKindFromCategory', () => {
    it('resolves CHALLENGES', () => {
      expect(resolveSoundKindFromCategory('CHALLENGES')).toBe('CHALLENGES');
      expect(resolveSoundKindFromCategory(null, 'DESAFIO_COMPLETADO')).toBe('CHALLENGES');
    });

    it('resolves COURSES', () => {
      expect(resolveSoundKindFromCategory('COURSES')).toBe('COURSES');
      expect(resolveSoundKindFromCategory(null, 'NEW_COURSE_PUBLISHED')).toBe('COURSES');
    });

    it('resolves MARKET', () => {
      expect(resolveSoundKindFromCategory('MARKET')).toBe('MARKET');
      expect(resolveSoundKindFromCategory(null, 'ITEM_AUCTION_WON')).toBe('MARKET');
    });

    it('resolves ACCOUNT', () => {
      expect(resolveSoundKindFromCategory('ACCOUNT')).toBe('ACCOUNT');
      expect(resolveSoundKindFromCategory(null, 'USER_PASSWORD_CHANGED')).toBe('ACCOUNT');
    });

    it('resolves SYSTEM and ALERTS', () => {
      expect(resolveSoundKindFromCategory('SYSTEM')).toBe('SYSTEM');
      expect(resolveSoundKindFromCategory('ALERTS')).toBe('SYSTEM');
      expect(resolveSoundKindFromCategory(null, 'TERMS_VERSION_SCHEDULED')).toBe('SYSTEM');
    });

    it('returns null for unknown categories', () => {
      expect(resolveSoundKindFromCategory('UNKNOWN_CAT')).toBeNull();
      expect(resolveSoundKindFromCategory(null, 'UNKNOWN_TYPE')).toBeNull();
    });
  });
});
