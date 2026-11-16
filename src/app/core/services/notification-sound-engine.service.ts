import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { AppearanceService } from '@2026-p4-fe/ui';

import { onSessionReset } from '../auth/session-reset';
import { environment } from '../../../environments/environment';

/**
 * Notification sound keys. Each key maps to an audio file in
 * `assets/sounds/Sobrio/<key>.mp3` and `assets/sounds/Arcade/<key>.mp3`.
 */
export type NotificationSoundKind =
  | 'Alertas'
  | 'Bienestar'
  | 'Calificaciones'
  | 'Comunidad'
  | 'Desafios'
  | 'Mensajes'
  | 'Sistema'
  | 'Tienda';

/** Chat sounds follow the chat preference, not the global notification sound. */
export function isChatSound(kind: NotificationSoundKind): boolean {
  return kind === 'Mensajes';
}

/** Folder name inside `assets/sounds` for each appearance mode. */
export type NotificationSoundMode = 'Sobrio' | 'Arcade';

export const NOTIFICATION_SOUND_KINDS: readonly NotificationSoundKind[] = [
  'Alertas',
  'Bienestar',
  'Calificaciones',
  'Comunidad',
  'Desafios',
  'Mensajes',
  'Sistema',
  'Tienda',
];

export function soundAssetPath(kind: NotificationSoundKind, mode: NotificationSoundMode): string {
  return `/assets/sounds/${mode}/${kind}.mp3`;
}

/**
 * Legacy export kept for compatibility with existing imports/tests; paths point to
 * the arcade variants of the new sound set.
 */
export const SOUND_ASSET_PATHS: Readonly<Record<NotificationSoundKind, string>> = {
  Alertas: soundAssetPath('Alertas', 'Arcade'),
  Bienestar: soundAssetPath('Bienestar', 'Arcade'),
  Calificaciones: soundAssetPath('Calificaciones', 'Arcade'),
  Comunidad: soundAssetPath('Comunidad', 'Arcade'),
  Desafios: soundAssetPath('Desafios', 'Arcade'),
  Mensajes: soundAssetPath('Mensajes', 'Arcade'),
  Sistema: soundAssetPath('Sistema', 'Arcade'),
  Tienda: soundAssetPath('Tienda', 'Arcade'),
};

const CATEGORY_SOUND: Readonly<Record<string, NotificationSoundKind>> = {
  CHAT: 'Mensajes',
  MESSAGES: 'Mensajes',
  CHALLENGES: 'Desafios',
  COURSES: 'Calificaciones',
  GRADES: 'Calificaciones',
  COMMUNITY: 'Comunidad',
  MARKET: 'Tienda',
  AUCTIONS: 'Tienda',
  ACCOUNT: 'Sistema',
  SYSTEM: 'Sistema',
  OTHER: 'Sistema',
  ALERTS: 'Alertas',
  BIENESTAR: 'Bienestar',
  WELLBEING: 'Bienestar',
  MENSAJES: 'Mensajes',
  DESAFIOS: 'Desafios',
  NOTAS: 'Calificaciones',
  COMUNIDAD: 'Comunidad',
  SUBASTAS: 'Tienda',
  SISTEMA: 'Sistema',
};

/**
 * Maps a notification category or type to a specific sound key.
 */
export function resolveSoundKindFromCategory(
  category: string | null | undefined,
  notificationType?: string | null,
): NotificationSoundKind | null {
  const cat = (category ?? '').toUpperCase().trim();
  if (cat && CATEGORY_SOUND[cat]) {
    return CATEGORY_SOUND[cat];
  }

  const type = (notificationType ?? '').toUpperCase().trim();
  if (type.includes('CHAT') || type.includes('MESSAGE') || type.includes('MENSAJE')) {
    return 'Mensajes';
  }
  if (type.includes('CHALLENGE') || type.includes('DESAFIO')) return 'Desafios';
  if (
    type.includes('COURSE') ||
    type.includes('CURSO') ||
    type.includes('COHORT') ||
    type.includes('GRADE') ||
    type.includes('NOTA') ||
    type.includes('CALIFIC')
  ) {
    return 'Calificaciones';
  }
  if (
    type.includes('MARKET') ||
    type.includes('MERCADO') ||
    type.includes('AUCTION') ||
    type.includes('TRADE') ||
    type.includes('TIENDA') ||
    type.includes('SUBASTA')
  ) {
    return 'Tienda';
  }
  if (type.includes('COMMUNITY') || type.includes('COMUNIDAD')) return 'Comunidad';
  if (type.includes('BIENESTAR') || type.includes('WELLBEING')) return 'Bienestar';
  if (type.includes('ALERT') || type.includes('ALERTA')) return 'Alertas';
  if (
    type.includes('SYSTEM') ||
    type.includes('TERMS') ||
    type.includes('MODERATION') ||
    type.includes('ACCOUNT') ||
    type.includes('USER') ||
    type.includes('CUENTA') ||
    type.includes('PROFILE')
  ) {
    return 'Sistema';
  }

  return null;
}

/** Cooldown window in ms to prevent audio cacophony during event bursts. */
export const AUDIO_COOLDOWN_MS = 400;

/**
 * Fallback Web Audio API chime used when custom sounds feature flag is off or a file fails.
 */
export function playFallbackSynthChime(): void {
  try {
    const audioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!audioContextClass) {
      return;
    }
    const ctx = new audioContextClass();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => undefined);
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.25);
    osc.onended = (): void => {
      ctx.close().catch(() => undefined);
    };
  } catch {
    // Autoplay restriction or unhandled device error: fail silently.
  }
}

/**
 * Central engine for playing notification and chat audio effects.
 *
 * - Appearance-aware: uses `assets/sounds/Sobrio/*.mp3` when appearance is sober and
 *   `assets/sounds/Arcade/*.mp3` when appearance is arcade.
 * - Feature flag controlled: `customNotificationSoundsEnabled` in environment.
 * - Cooldown/idempotency to avoid bursts and duplicates.
 * - Preloads buffers after the first user gesture.
 */
@Injectable({ providedIn: 'root' })
export class NotificationSoundEngineService {
  private readonly appearanceService = inject(AppearanceService, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private readonly customSoundsEnabledState = signal<boolean>(this.loadFeatureFlagInitial());
  private readonly userSoundEnabledState = signal<boolean>(true);

  readonly customSoundsEnabled = this.customSoundsEnabledState.asReadonly();
  readonly userSoundEnabled = this.userSoundEnabledState.asReadonly();

  /** Cache of decoded audio buffers keyed by `mode:kind`. */
  private readonly bufferCache = new Map<string, AudioBuffer>();
  private readonly seenEventIds = new Set<string>();
  private lastPlayedTimestamp = 0;
  private activeSource: AudioBufferSourceNode | null = null;
  private audioContext: AudioContext | null = null;

  constructor() {
    this.preloadOnFirstGesture();
    onSessionReset(() => this.resetSession());
  }

  /** Current sound mode derived from appearance. */
  soundMode(): NotificationSoundMode {
    return this.appearanceService?.appearance() === 'sober' ? 'Sobrio' : 'Arcade';
  }

  isSoberMode(): boolean {
    return this.soundMode() === 'Sobrio';
  }

  setUserSoundEnabled(enabled: boolean): void {
    this.userSoundEnabledState.set(enabled);
  }

  /**
   * Plays a notification/chat sound for the given kind.
   * @returns true if playback was attempted, false if suppressed.
   */
  playSound(kind: NotificationSoundKind, eventId?: string | null): boolean {
    if (!this.userSoundEnabledState() && !isChatSound(kind)) {
      return false;
    }

    const now = Date.now();
    if (eventId) {
      if (this.seenEventIds.has(eventId)) {
        return false;
      }
      this.rememberEventId(eventId);
    }

    if (now - this.lastPlayedTimestamp < AUDIO_COOLDOWN_MS) {
      return false;
    }

    this.lastPlayedTimestamp = now;

    if (!this.customSoundsEnabledState()) {
      playFallbackSynthChime();
      return true;
    }

    return this.playFileAudio(kind, this.soundMode());
  }

  setCustomSoundsEnabled(enabled: boolean): void {
    this.customSoundsEnabledState.set(enabled);
  }

  resetState(): void {
    this.lastPlayedTimestamp = 0;
    this.seenEventIds.clear();
    this.stopActiveAudio();
  }

  resetSession(): void {
    this.resetState();
    this.customSoundsEnabledState.set(this.loadFeatureFlagInitial());
    this.userSoundEnabledState.set(true);
  }

  preloadAllBuffers(): void {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') {
      return;
    }
    const mode = this.soundMode();
    for (const kind of NOTIFICATION_SOUND_KINDS) {
      this.loadBuffer(kind, mode).catch(() => undefined);
    }
  }

  private preloadOnFirstGesture(): void {
    if (typeof window === 'undefined') {
      return;
    }
    const listeners = new AbortController();
    this.destroyRef.onDestroy(() => listeners.abort());
    const preload = (): void => {
      listeners.abort();
      this.preloadAllBuffers();
    };
    for (const gesture of ['pointerdown', 'keydown']) {
      window.addEventListener(gesture, preload, {
        capture: true,
        passive: true,
        signal: listeners.signal,
      });
    }
  }

  private playFileAudio(kind: NotificationSoundKind, mode: NotificationSoundMode): boolean {
    try {
      const ctx = this.getOrCreateAudioContext();
      if (!ctx) {
        return this.playHtmlAudioFallback(kind, mode);
      }

      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => undefined);
      }

      const cacheKey = `${mode}:${kind}`;
      const cachedBuffer = this.bufferCache.get(cacheKey);
      if (cachedBuffer) {
        this.stopActiveAudio();
        const source = ctx.createBufferSource();
        source.buffer = cachedBuffer;
        source.connect(ctx.destination);
        source.onended = (): void => {
          if (this.activeSource === source) {
            this.activeSource = null;
          }
        };
        this.activeSource = source;
        source.start(0);
        return true;
      }

      this.loadBuffer(kind, mode)
        .then(buffer => {
          if (!buffer || !this.audioContext) {
            return;
          }
          this.stopActiveAudio();
          const source = this.audioContext.createBufferSource();
          source.buffer = buffer;
          source.connect(this.audioContext.destination);
          source.onended = (): void => {
            if (this.activeSource === source) {
              this.activeSource = null;
            }
          };
          this.activeSource = source;
          source.start(0);
        })
        .catch(() => {
          this.playHtmlAudioFallback(kind, mode);
        });

      return true;
    } catch {
      return this.playHtmlAudioFallback(kind, mode);
    }
  }

  private playHtmlAudioFallback(kind: NotificationSoundKind, mode: NotificationSoundMode): boolean {
    try {
      const audio = new Audio(soundAssetPath(kind, mode));
      audio.play().catch(() => undefined);
      return true;
    } catch {
      playFallbackSynthChime();
      return false;
    }
  }

  private stopActiveAudio(): void {
    if (this.activeSource) {
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Source node may already be stopped.
      }
      this.activeSource = null;
    }
  }

  private async loadBuffer(
    kind: NotificationSoundKind,
    mode: NotificationSoundMode,
  ): Promise<AudioBuffer | null> {
    const cacheKey = `${mode}:${kind}`;
    const existing = this.bufferCache.get(cacheKey);
    if (existing) {
      return existing;
    }

    const ctx = this.getOrCreateAudioContext();
    if (!ctx) {
      return null;
    }

    const response = await fetch(soundAssetPath(kind, mode));
    const arrayBuffer = await response.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    this.bufferCache.set(cacheKey, audioBuffer);
    return audioBuffer;
  }

  private getOrCreateAudioContext(): AudioContext | null {
    if (this.audioContext && this.audioContext.state !== 'closed') {
      return this.audioContext;
    }
    const audioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!audioContextClass) {
      return null;
    }
    try {
      this.audioContext = new audioContextClass();
      return this.audioContext;
    } catch {
      return null;
    }
  }

  private loadFeatureFlagInitial(): boolean {
    return environment.customNotificationSoundsEnabled ?? true;
  }

  private rememberEventId(eventId: string): void {
    this.seenEventIds.add(eventId);
    if (this.seenEventIds.size > 200) {
      const oldest = this.seenEventIds.values().next().value;
      if (oldest) {
        this.seenEventIds.delete(oldest);
      }
    }
  }
}
