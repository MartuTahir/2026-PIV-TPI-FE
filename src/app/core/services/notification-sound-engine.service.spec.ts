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
  playFallbackSynthChime,
  resolveSoundKindFromCategory,
  soundAssetPath,
} from './notification-sound-engine.service';

interface PrivateSoundEngine {
  playFileAudio: (kind: string, mode: string) => boolean;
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

  it('maps sounds to appearance mode folders', () => {
    expect(service.soundMode()).toBe('Arcade');
    expect(soundAssetPath('Mensajes', 'Arcade')).toBe('/assets/sounds/Arcade/Mensajes.mp3');
    appearanceSignal.set('sober');
    expect(service.soundMode()).toBe('Sobrio');
    expect(soundAssetPath('Mensajes', 'Sobrio')).toBe('/assets/sounds/Sobrio/Mensajes.mp3');
  });

  describe('preloading the sound files', () => {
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
    const playSpy = vi.spyOn(priv, 'playFileAudio').mockReturnValue(true);

    const firstResult = service.playSound('Mensajes', 'msg-1');
    expect(firstResult).toBe(true);
    expect(playSpy).toHaveBeenCalledWith('Mensajes', 'Arcade');

    const burstResult = service.playSound('Mensajes', 'msg-2');
    expect(burstResult).toBe(false);
    expect(playSpy).toHaveBeenCalledTimes(1);
  });

  it('suppresses duplicate event IDs even after cooldown', () => {
    const priv = service as unknown as PrivateSoundEngine;
    const playSpy = vi.spyOn(priv, 'playFileAudio').mockReturnValue(true);

    expect(service.playSound('Desafios', 'challenge-event-1')).toBe(true);
    priv.lastPlayedTimestamp = Date.now() - (AUDIO_COOLDOWN_MS + 100);
    expect(service.playSound('Desafios', 'challenge-event-1')).toBe(false);
    expect(playSpy).toHaveBeenCalledTimes(1);
  });

  it('delegates to fallback synthesizer chime when feature flag is disabled', () => {
    service.setCustomSoundsEnabled(false);
    const priv = service as unknown as PrivateSoundEngine;
    const fileSpy = vi.spyOn(priv, 'playFileAudio');

    expect(service.playSound('Calificaciones', 'course-evt-1')).toBe(true);
    expect(fileSpy).not.toHaveBeenCalled();
  });

  it('supports fallback synth chime without throwing exceptions', () => {
    expect(() => playFallbackSynthChime()).not.toThrow();
  });

  it('suppresses non-chat audio when the global sound preference is disabled', () => {
    service.setUserSoundEnabled(false);
    const priv = service as unknown as PrivateSoundEngine;
    const playSpy = vi.spyOn(priv, 'playFileAudio');

    expect(service.playSound('Desafios', 'challenge-user-1')).toBe(false);
    expect(playSpy).not.toHaveBeenCalled();
  });

  it('keeps the chat chime independent from the global sound preference', () => {
    service.setUserSoundEnabled(false);
    const priv = service as unknown as PrivateSoundEngine;
    const playSpy = vi.spyOn(priv, 'playFileAudio').mockReturnValue(true);

    expect(service.playSound('Mensajes', 'msg-user-1')).toBe(true);
    expect(playSpy).toHaveBeenCalledWith('Mensajes', 'Arcade');
  });

  it('uses sober folder when appearance is sober', () => {
    appearanceSignal.set('sober');
    const priv = service as unknown as PrivateSoundEngine;
    const playSpy = vi.spyOn(priv, 'playFileAudio').mockReturnValue(true);

    expect(service.playSound('Sistema', 'sober-evt-1')).toBe(true);
    expect(playSpy).toHaveBeenCalledWith('Sistema', 'Sobrio');
  });

  describe('resolveSoundKindFromCategory', () => {
    it('resolves new category mappings', () => {
      expect(resolveSoundKindFromCategory('CHALLENGES')).toBe('Desafios');
      expect(resolveSoundKindFromCategory('COURSES')).toBe('Calificaciones');
      expect(resolveSoundKindFromCategory('GRADES')).toBe('Calificaciones');
      expect(resolveSoundKindFromCategory('MARKET')).toBe('Tienda');
      expect(resolveSoundKindFromCategory('COMMUNITY')).toBe('Comunidad');
      expect(resolveSoundKindFromCategory('ALERTS')).toBe('Alertas');
      expect(resolveSoundKindFromCategory('BIENESTAR')).toBe('Bienestar');
      expect(resolveSoundKindFromCategory('CHAT')).toBe('Mensajes');
      expect(resolveSoundKindFromCategory('SYSTEM')).toBe('Sistema');
    });

    it('falls back to heuristics and returns null for unknown', () => {
      expect(resolveSoundKindFromCategory(null, 'DESAFIO_COMPLETADO')).toBe('Desafios');
      expect(resolveSoundKindFromCategory('UNKNOWN_CAT')).toBeNull();
      expect(resolveSoundKindFromCategory(null, 'UNKNOWN_TYPE')).toBeNull();
    });
  });
});
