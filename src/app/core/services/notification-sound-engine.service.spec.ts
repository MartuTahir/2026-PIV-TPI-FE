// @vitest-environment jsdom
import '@angular/compiler';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';
import { AppearanceService } from '@2026-p4-fe/ui';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized
}

import {
  AUDIO_COOLDOWN_MS,
  NotificationSoundEngineService,
  type NotificationSoundKind,
  playFallbackSynthChime,
  playSoberChime,
  resolveSoundKindFromCategory,
} from './notification-sound-engine.service';

interface PrivateSoundEngine {
  playCustomAudio: (kind: string) => boolean;
  playSoberAudio: (kind: string) => boolean;
  lastPlayedTimestamp: number;
}

describe('NotificationSoundEngineService', () => {
  let service: NotificationSoundEngineService;
  let appearanceSignal: ReturnType<typeof signal<'arcade' | 'sober'>>;

  beforeEach(() => {
    appearanceSignal = signal<'arcade' | 'sober'>('arcade');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        NotificationSoundEngineService,
        {
          provide: AppearanceService,
          useValue: { appearance: appearanceSignal },
        },
      ],
    });
    service = TestBed.inject(NotificationSoundEngineService);
    service.resetState();
  });

  afterEach(() => {
    service.resetState();
    vi.restoreAllMocks();
  });

  it('initializes with custom sounds feature flag enabled', () => {
    expect(service.customSoundsEnabled()).toBe(true);
  });

  it('allows toggling feature flag programmatically', () => {
    service.setCustomSoundsEnabled(false);
    expect(service.customSoundsEnabled()).toBe(false);

    service.setCustomSoundsEnabled(true);
    expect(service.customSoundsEnabled()).toBe(true);
  });

  describe('preloading the sound files', () => {
    /** Builds a new engine and returns the spy on its preload. */
    function freshEngine(): () => void {
      const preload = vi
        .spyOn(NotificationSoundEngineService.prototype, 'preloadAllBuffers')
        .mockImplementation(() => undefined);
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [NotificationSoundEngineService] });
      TestBed.inject(NotificationSoundEngineService);
      return preload;
    }

    it('downloads nothing while the page loads', () => {
      const preload = freshEngine();
      expect(preload).not.toHaveBeenCalled();
    });

    it('preloads once, on the first pointer or key press', () => {
      const preload = freshEngine();
      window.dispatchEvent(new Event('pointerdown'));
      window.dispatchEvent(new Event('keydown'));
      expect(preload).toHaveBeenCalledTimes(1);
    });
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

  it('suppresses non-chat audio when the global sound preference is disabled', () => {
    service.setUserSoundEnabled(false);
    expect(service.userSoundEnabled()).toBe(false);

    const priv = service as unknown as PrivateSoundEngine;
    const playSpy = vi.spyOn(priv, 'playCustomAudio');

    expect(service.playSound('CHALLENGES', 'challenge-user-1')).toBe(false);
    expect(playSpy).not.toHaveBeenCalled();
  });

  it('keeps the chat chime independent from the global sound preference', () => {
    service.setUserSoundEnabled(false);
    const priv = service as unknown as PrivateSoundEngine;
    const playSpy = vi.spyOn(priv, 'playCustomAudio').mockReturnValue(true);

    expect(service.playSound('CHAT_INDIVIDUAL', 'msg-user-1')).toBe(true);
    expect(playSpy).toHaveBeenCalledWith('CHAT_INDIVIDUAL');
  });

  describe('Appearance mode sound separation (Arcade vs Sober)', () => {
    it('detects Arcade mode by default and routes to playCustomAudio', () => {
      expect(service.isSoberMode()).toBe(false);

      const priv = service as unknown as PrivateSoundEngine;
      const arcadeSpy = vi.spyOn(priv, 'playCustomAudio').mockReturnValue(true);
      const soberSpy = vi.spyOn(priv, 'playSoberAudio');

      const played = service.playSound('CHAT_GROUP', 'arcade-evt-1');
      expect(played).toBe(true);
      expect(arcadeSpy).toHaveBeenCalledWith('CHAT_GROUP');
      expect(soberSpy).not.toHaveBeenCalled();
    });

    it('detects Sober mode and routes to playSoberAudio without playing arcade WAVs', () => {
      appearanceSignal.set('sober');
      expect(service.isSoberMode()).toBe(true);

      const priv = service as unknown as PrivateSoundEngine;
      const arcadeSpy = vi.spyOn(priv, 'playCustomAudio');
      const soberSpy = vi.spyOn(priv, 'playSoberAudio').mockReturnValue(true);

      const played = service.playSound('CHALLENGES', 'sober-evt-1');
      expect(played).toBe(true);
      expect(soberSpy).toHaveBeenCalledWith('CHALLENGES');
      expect(arcadeSpy).not.toHaveBeenCalled();
    });

    it('synthesizes subtle chimes for all 7 sound kinds in Sober mode safely', () => {
      const mockAudioNode = {
        connect: vi.fn(),
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };

      const mockCtx = {
        state: 'running',
        currentTime: 0,
        createOscillator: vi.fn().mockReturnValue({
          ...mockAudioNode,
          type: 'sine',
          frequency: mockAudioNode,
        }),
        createGain: vi.fn().mockReturnValue({
          ...mockAudioNode,
          gain: mockAudioNode,
        }),
        destination: {},
        resume: vi.fn().mockResolvedValue(undefined),
      } as unknown as AudioContext;

      const kinds: NotificationSoundKind[] = [
        'CHAT_INDIVIDUAL',
        'CHAT_GROUP',
        'CHALLENGES',
        'COURSES',
        'MARKET',
        'ACCOUNT',
        'SYSTEM',
      ];

      for (const kind of kinds) {
        expect(() => playSoberChime(mockCtx, kind)).not.toThrow();
      }

      expect(mockCtx.createOscillator).toHaveBeenCalled();
      expect(mockCtx.createGain).toHaveBeenCalled();
    });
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
