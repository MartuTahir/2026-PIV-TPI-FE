import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { AppearanceService } from '@2026-p4-fe/ui';

import { onSessionReset } from '../auth/session-reset';
import { environment } from '../../../environments/environment';

/** Available custom notification sound kinds. */
export type NotificationSoundKind =
  'CHAT_INDIVIDUAL' | 'CHAT_GROUP' | 'CHALLENGES' | 'COURSES' | 'MARKET' | 'ACCOUNT' | 'SYSTEM';

/** Chat chimes follow the chat preference, not the global sound. */
export function isChatSound(kind: NotificationSoundKind): boolean {
  return kind === 'CHAT_INDIVIDUAL' || kind === 'CHAT_GROUP';
}

/** Mapping from sound kind to static asset path for Arcade mode. */
export const SOUND_ASSET_PATHS: Readonly<Record<NotificationSoundKind, string>> = {
  CHAT_INDIVIDUAL: '/assets/sounds/chat-individual.mp3',
  CHAT_GROUP: '/assets/sounds/chat-group.mp3',
  CHALLENGES: '/assets/sounds/challenges.mp3',
  COURSES: '/assets/sounds/courses.mp3',
  MARKET: '/assets/sounds/market.mp3',
  ACCOUNT: '/assets/sounds/account.mp3',
  SYSTEM: '/assets/sounds/system.mp3',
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
  ) {
    return 'MARKET';
  }
  if (
    type.includes('ACCOUNT') ||
    type.includes('USER') ||
    type.includes('CUENTA') ||
    type.includes('PROFILE')
  ) {
    return 'ACCOUNT';
  }
  if (
    type.includes('SYSTEM') ||
    type.includes('ALERT') ||
    type.includes('TERMS') ||
    type.includes('MODERATION')
  ) {
    return 'SYSTEM';
  }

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
 * Synthesizes subtle, professional notification chimes for Sober mode.
 * Each kind has a distinct acoustic profile using Web Audio API:
 * - CHAT_INDIVIDUAL: Soft pure sine blip (523Hz - C5) (80ms).
 * - CHAT_GROUP: Subtle double-tap tone (659Hz -> 784Hz).
 * - CHALLENGES: Motivating ascending triad arpeggio (C5 -> E5 -> G5).
 * - COURSES: Warm marimba-like harmonic chime (F5 -> A5, triangle wave).
 * - MARKET: Crisp, high-frequency subtle coin ping (987Hz -> 1318Hz).
 * - ACCOUNT: Gentle falling water-drop tone (587Hz sliding to 440Hz).
 * - SYSTEM: Neutral, soft harmonic alert (A4 440Hz + C#5 554Hz).
 */
export function playSoberChime(ctx: AudioContext, kind: NotificationSoundKind): void {
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => undefined);
    }
    const now = ctx.currentTime;

    switch (kind) {
      case 'CHAT_INDIVIDUAL': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, now);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.08);
        break;
      }

      case 'CHAT_GROUP': {
        const notes = [
          { freq: 659.25, time: 0, dur: 0.06 },
          { freq: 783.99, time: 0.07, dur: 0.07 },
        ];
        for (const note of notes) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(note.freq, now + note.time);
          gain.gain.setValueAtTime(0.15, now + note.time);
          gain.gain.exponentialRampToValueAtTime(0.001, now + note.time + note.dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + note.time);
          osc.stop(now + note.time + note.dur);
        }
        break;
      }

      case 'CHALLENGES': {
        const notes = [
          { freq: 523.25, time: 0, dur: 0.08 },
          { freq: 659.25, time: 0.06, dur: 0.08 },
          { freq: 783.99, time: 0.12, dur: 0.12 },
        ];
        for (const note of notes) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(note.freq, now + note.time);
          gain.gain.setValueAtTime(0.15, now + note.time);
          gain.gain.exponentialRampToValueAtTime(0.001, now + note.time + note.dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + note.time);
          osc.stop(now + note.time + note.dur);
        }
        break;
      }

      case 'COURSES': {
        const notes = [
          { freq: 698.46, time: 0, dur: 0.09 },
          { freq: 880.0, time: 0.08, dur: 0.14 },
        ];
        for (const note of notes) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(note.freq, now + note.time);
          gain.gain.setValueAtTime(0.14, now + note.time);
          gain.gain.exponentialRampToValueAtTime(0.001, now + note.time + note.dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + note.time);
          osc.stop(now + note.time + note.dur);
        }
        break;
      }

      case 'MARKET': {
        const notes = [
          { freq: 987.77, time: 0, dur: 0.05 },
          { freq: 1318.51, time: 0.05, dur: 0.09 },
        ];
        for (const note of notes) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(note.freq, now + note.time);
          gain.gain.setValueAtTime(0.13, now + note.time);
          gain.gain.exponentialRampToValueAtTime(0.001, now + note.time + note.dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + note.time);
          osc.stop(now + note.time + note.dur);
        }
        break;
      }

      case 'ACCOUNT': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.exponentialRampToValueAtTime(440.0, now + 0.1);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.1);
        break;
      }

      case 'SYSTEM': {
        const freqs = [440.0, 554.37];
        for (const freq of freqs) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          gain.gain.setValueAtTime(0.11, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.16);
        }
        break;
      }
    }
  } catch {
    // Autoplay restriction or audio device failure: catch quietly.
  }
}

/**
 * Central engine for playing notification and chat audio effects across microservices.
 *
 * Highlights:
 * - Appearance-Aware: Plays subtle synthesized tones in Sober mode, custom sound files in Arcade mode.
 * - Feature Flag controlled: `customNotificationSoundsEnabled` in environment.
 * - Anti-Burst Protection: Cooldown of 400ms prevents sound storm when multiple messages arrive.
 * - Idempotency: Dedupes by message/notification ID to avoid double-play.
 * - Audio Preloading: Fetches and decodes the sounds after the first user gesture, so they stay
 *   off the initial page load and the AudioContext is not created before the browser allows it.
 * - Monophonic Voice: Stops or interrupts preceding sound to avoid overlapping audio cacophony.
 */
@Injectable({ providedIn: 'root' })
export class NotificationSoundEngineService {
  private readonly appearanceService = inject(AppearanceService, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private readonly customSoundsEnabledState = signal<boolean>(this.loadFeatureFlagInitial());
  private readonly userSoundEnabledState = signal<boolean>(true);

  /** Readonly signal exposing the feature flag status. */
  readonly customSoundsEnabled = this.customSoundsEnabledState.asReadonly();

  /** Readonly signal exposing whether user notification sounds are enabled. */
  readonly userSoundEnabled = this.userSoundEnabledState.asReadonly();

  /** Cache of decoded audio buffers for zero-latency Web Audio API playback in Arcade mode. */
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
    this.preloadOnFirstGesture();
    onSessionReset(() => this.resetSession());
  }

  /**
   * Returns true if Sober appearance is active, false for Arcade (default).
   */
  isSoberMode(): boolean {
    return this.appearanceService?.appearance() === 'sober';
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

    // 4. Mode-based sound playback:
    // SOBER mode -> Plays subtle, professional synthesized chimes per category.
    // ARCADE mode -> Plays the custom sound effects (Discord/arcade).
    this.lastPlayedTimestamp = now;
    if (this.isSoberMode()) {
      return this.playSoberAudio(kind);
    }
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
   * Preloads all custom sound files into memory.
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

  /**
   * Waits for the first pointer or key press before preloading: browsers only let an
   * AudioContext start after a gesture, and nothing can play before one anyway.
   */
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

  private playSoberAudio(kind: NotificationSoundKind): boolean {
    try {
      this.stopActiveAudio();
      const ctx = this.getOrCreateAudioContext();
      if (!ctx) {
        return false;
      }
      playSoberChime(ctx, kind);
      return true;
    } catch {
      return false;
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
