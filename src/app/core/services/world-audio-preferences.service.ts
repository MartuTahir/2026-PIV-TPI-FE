import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class WorldAudioPreferences {
  private readonly musicValue = signal(this.read('world_music_volume', 30));
  private readonly effectsValue = signal(this.read('world_effects_volume', 50));
  readonly music = this.musicValue.asReadonly();
  readonly effects = this.effectsValue.asReadonly();

  setMusic(value: number): void {
    if (!Number.isFinite(value)) return;
    this.musicValue.set(this.clamp(value));
    this.save('world_music_volume', this.music());
  }

  setEffects(value: number): void {
    if (!Number.isFinite(value)) return;
    this.effectsValue.set(this.clamp(value));
    this.save('world_effects_volume', this.effects());
  }

  private clamp(value: number): number {
    return Math.round(Math.min(100, Math.max(0, value)));
  }

  private read(key: string, fallback: number): number {
    try {
      const saved = localStorage.getItem(key);
      if (saved === null || saved.trim() === '') return fallback;
      const value = Number(saved);
      return Number.isFinite(value) ? this.clamp(value) : fallback;
    } catch {
      return fallback;
    }
  }

  private save(key: string, value: number): void {
    try {
      localStorage.setItem(key, String(value));
    } catch {
      // The in-memory preference still works when storage is unavailable.
    }
  }
}
