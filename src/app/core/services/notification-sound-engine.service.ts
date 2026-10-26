import { Injectable, signal } from '@angular/core';

import { onSessionReset } from '../auth/session-reset';
import { environment } from '../../../environments/environment';

/** Available custom notification sound kinds. */
export type NotificationSoundKind =
  'CHAT_INDIVIDUAL' | 'CHAT_GROUP' | 'CHALLENGES' | 'COURSES' | 'MARKET' | 'ACCOUNT' | 'SYSTEM';

/** Chat chimes follow the chat preference, not the global sound. */
export function isChatSound(kind: NotificationSoundKind): boolean {
  return kind === 'CHAT_INDIVIDUAL' || kind === 'CHAT_GROUP';
}

/** Mapping from sound kind to static asset path. */
export const SOUND_ASSET_PATHS: Readonly<Record<NotificationSoundKind, string>> = {
  CHAT_INDIVIDUAL: '/assets/sounds/chat-individual.wav',
  CHAT_GROUP: '/assets/sounds/chat-group.wav',
  CHALLENGES: '/assets/sounds/challenges.wav',
  COURSES: '/assets/sounds/courses.wav',
  MARKET: '/assets/sounds/market.wav',
  ACCOUNT: '/assets/sounds/account.wav',
  SYSTEM: '/assets/sounds/system.wav',
};

/**
 * Maps a notification category or type to a specific sound kind.
 */
export function resolveSoundKindFromCategory(
  category: string | null | undefined,
  notificationType?: string | null,
): NotificationSoundKind | null {
  const cat = (category ?? '').toUpperCase().trim();
  if (cat === 'CHALLENGES') return 'CHALLENGES';
  if (cat === 'COURSES') return 'COURSES';
  if (cat === 'MARKET') return 'MARKET';
  if (cat === 'ACCOUNT') return 'ACCOUNT';
  if (cat === 'SYSTEM' || cat === 'ALERTS') return 'SYSTEM';

  const type = (notificationType ?? '').toUpperCase().trim();
  if (type.includes('CHALLENGE') || type.includes('DESAFIO')) return 'CHALLENGES';
  if (type.includes('COURSE') || type.includes('CURSO') || type.includes('COHORT'))
    return 'COURSES';
  if (
    type.includes('MARKET') ||
    type.includes('MERCADO') ||
    type.includes('AUCTION') ||
    type.includes('TRADE')
  )
    return 'MARKET';
  if (
    type.includes('ACCOUNT') ||
    type.includes('USER') ||
    type.includes('CUENTA') ||
    type.includes('PROFILE')
  )
    return 'ACCOUNT';
  if (
    type.includes('SYSTEM') ||
    type.includes('ALERT') ||
    type.includes('TERMS') ||
    type.includes('MODERATION')
  )
    return 'SYSTEM';

  return null;
}

/** Cooldown window in ms to prevent audio cacophony during event bursts. */
export const AUDIO_COOLDOWN_MS = 400;

/**
 * Fallback Web Audio API chime implementation used when custom sounds feature flag is off.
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
    osc.frequency.setValueAtTime(587.33, now); // D5
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.12); // A5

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
 * Central engine for playing notification and chat audio effects across microservices.
 *
 * Highlights:
 * - Feature Flag controlled: `customNotificationSoundsEnabled` in environment.
 * - Anti-Burst Protection: Cooldown of 400ms prevents sound storm when multiple messages arrive.
 * - Idempotency: Dedupes by message/notification ID to avoid double-play.
 * - Audio Preloading: Preloads and caches decoded AudioBuffers for zero-latency playback.
 * - Monophonic Voice: Stops or interrupts preceding sound to avoid overlapping audio cacophony.
 */
@Injectable({ providedIn: 'root' })
export class NotificationSoundEngineService {
  private readonly customSoundsEnabledState = signal<boolean>(this.loadFeatureFlagInitial());
  private readonly userSoundEnabledState = signal<boolean>(true);

  /** Readonly signal exposing the feature flag status. */
  readonly customSoundsEnabled = this.customSoundsEnabledState.asReadonly();

  /** Readonly signal exposing whether user notification sounds are enabled. */
  readonly userSoundEnabled = this.userSoundEnabledState.asReadonly();

  /** Cache of decoded audio buffers for zero-latency Web Audio API playback. */
  private readonly bufferCache = new Map<NotificationSoundKind, AudioBuffer>();

  /** Deduplication ring buffer for processed event/message IDs. */
  private readonly seenEventIds = new Set<string>();

  /** Timestamp of the last audio playback to enforce cooldown. */
  private lastPlayedTimestamp = 0;

  /** Active audio source node currently playing, if any. */
  private activeSource: AudioBufferSourceNode | null = null;

  /** Shared AudioContext instance. */
  private audioContext: AudioContext | null = null;

  constructor() {
    this.preloadAllBuffers();
    onSessionReset(() => this.resetSession());
  }

  /**
   * Sets whether user notification sound is enabled globally (HU2/29 CA4).
   */
  setUserSoundEnabled(enabled: boolean): void {
    this.userSoundEnabledState.set(enabled);
  }

  /**
   * Triggers a notification sound of the given kind.
   *
   * @param kind Category or chat type to play.
   * @param eventId Optional unique ID (messageId / notificationId) for idempotency.
   * @returns true if the sound was played, false if suppressed (cooldown, flag, duplicate, error).
   */
  playSound(kind: NotificationSoundKind, eventId?: string | null): boolean {
    // 0. User Sound Preference check: if sound is disabled, suppress audio (HU2/29 CA4).
    // The chat chime has its own preference, checked by the chat before it asks for a sound.
    if (!this.userSoundEnabledState() && !isChatSound(kind)) {
      return false;
    }

    const now = Date.now();

    // 1. Idempotency check: duplicate event IDs must not trigger audio.
    if (eventId) {
      if (this.seenEventIds.has(eventId)) {
        return false;
      }
      this.rememberEventId(eventId);
    }

    // 2. Audio Cooldown check: enforce minimum interval between sounds.
    if (now - this.lastPlayedTimestamp < AUDIO_COOLDOWN_MS) {
      return false;
    }

    // 3. Feature Flag check: if disabled, use fallback synthesizer chime.
    if (!this.customSoundsEnabledState()) {
      this.lastPlayedTimestamp = now;
      playFallbackSynthChime();
      return true;
    }

    // 4. Custom sound playback via Web Audio API or HTMLAudio fallback.
    this.lastPlayedTimestamp = now;
    return this.playCustomAudio(kind);
  }

  /**
   * Programmatically toggle or configure the custom sounds feature flag.
   */
  setCustomSoundsEnabled(enabled: boolean): void {
    this.customSoundsEnabledState.set(enabled);
  }

  /**
   * Resets cooldown and deduplication state (useful for test isolation).
   */
  resetState(): void {
    this.lastPlayedTimestamp = 0;
    this.seenEventIds.clear();
    this.stopActiveAudio();
  }

  /** Restores the environment flag and the default user sound when the session ends. */
  resetSession(): void {
    this.resetState();
    this.customSoundsEnabledState.set(this.loadFeatureFlagInitial());
    this.userSoundEnabledState.set(true);
  }

  /**
   * Preloads all custom WAV files into memory.
   */
  preloadAllBuffers(): void {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') {
      return;
    }
    const kinds = Object.keys(SOUND_ASSET_PATHS) as NotificationSoundKind[];
    for (const kind of kinds) {
      this.loadBuffer(kind).catch(() => undefined);
    }
  }

  private playCustomAudio(kind: NotificationSoundKind): boolean {
    try {
      const ctx = this.getOrCreateAudioContext();
      if (!ctx) {
        return this.playHtmlAudioFallback(kind);
      }

      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => undefined);
      }

      const cachedBuffer = this.bufferCache.get(kind);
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

      // If buffer is still downloading, fetch and play immediately.
      this.loadBuffer(kind)
        .then(buffer => {
          if (!buffer || !this.audioContext) {
            return;
          }
          this.stopActiveAudio();
          const source = this.audioContext.createBufferSource();
          source.buffer = buffer;
          source.connect(this.audioContext.destination);
          this.activeSource = source;
          source.start(0);
        })
        .catch(() => {
          this.playHtmlAudioFallback(kind);
        });

      return true;
    } catch {
      return this.playHtmlAudioFallback(kind);
    }
  }

  private playHtmlAudioFallback(kind: NotificationSoundKind): boolean {
    try {
      const path = SOUND_ASSET_PATHS[kind];
      const audio = new Audio(path);
      audio.play().catch(() => undefined);
      return true;
    } catch {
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

  private async loadBuffer(kind: NotificationSoundKind): Promise<AudioBuffer | null> {
    const existing = this.bufferCache.get(kind);
    if (existing) {
      return existing;
    }

    const ctx = this.getOrCreateAudioContext();
    if (!ctx) {
      return null;
    }

    const path = SOUND_ASSET_PATHS[kind];
    const response = await fetch(path);
    const arrayBuffer = await response.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    this.bufferCache.set(kind, audioBuffer);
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
