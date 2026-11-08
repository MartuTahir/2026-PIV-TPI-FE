import type { PodiumPresentationFrame } from './podium-scene/presentation';

/** The file is already cut to the stretch the presentation plays. */
const SOUNDTRACK_START_SECONDS = 0;

/** Soundtrack of the presentation. Loaded only on a gesture; continuous across podium shots. */
export class PodiumScore {
  private audio: HTMLAudioElement | null = null;
  private active = false;
  private allowed = false;
  private revision = 0;
  private fadeEnd: number | null = null;

  async enable(): Promise<boolean> {
    const revision = ++this.revision;
    try {
      if (!this.audio) {
        this.audio = new Audio('assets/ranking/audio/podium-epic.webm');
        this.audio.preload = 'none';
        this.audio.addEventListener('timeupdate', this.updateVolume);
      }
      if (!this.active) this.audio.currentTime = SOUNDTRACK_START_SECONDS;
      this.audio.volume = 0.55;
      await this.audio.play();
      if (revision !== this.revision) {
        // Stop/dispose already handled the old request; a newer enable may own this audio now.
        return false;
      }
      this.active = true;
      this.allowed = true;
      return true;
    } catch {
      if (revision === this.revision) this.active = false;
      return false;
    }
  }

  cue(frame: PodiumPresentationFrame): void {
    if (!this.audio || !this.allowed) return;
    if (!this.active) {
      this.active = true;
      this.audio.currentTime = SOUNDTRACK_START_SECONDS;
      this.audio.volume = 0.55;
      const revision = this.revision;
      void this.audio.play().catch(() => {
        if (revision === this.revision) this.active = false;
      });
    }
    // Do not restart the song when the camera switches to the next student.
    this.fadeEnd = frame.tier === null ? this.audio.currentTime + 4 * (1 - frame.progress) : null;
  }

  stop(): void {
    this.revision++;
    this.active = false;
    this.fadeEnd = null;
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = SOUNDTRACK_START_SECONDS;
    }
  }

  pause(hidden: boolean): void {
    if (!this.audio || !this.active) return;
    if (hidden) this.audio.pause();
    else {
      const revision = this.revision;
      void this.audio.play().catch(() => {
        if (revision === this.revision) this.active = false;
      });
    }
  }

  dispose(): void {
    this.stop();
    this.audio?.removeEventListener('timeupdate', this.updateVolume);
    this.audio?.removeAttribute('src');
    this.audio?.load();
    this.audio = null;
    this.allowed = false;
  }

  private readonly updateVolume = (): void => {
    if (!this.audio || this.fadeEnd === null) return;
    this.audio.volume =
      0.55 * Math.max(0, Math.min(1, (this.fadeEnd - this.audio.currentTime) / 4));
  };
}
