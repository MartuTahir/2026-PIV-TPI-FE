import type { PodiumPresentationFrame } from './podium-scene/presentation';

/** The file is already cut to the stretch the presentation plays. */
const SOUNDTRACK_START_SECONDS = 0;

/** Soundtrack of the presentation. Loaded only on a gesture; continuous across podium shots. */
export class PodiumScore {
  private audio: HTMLAudioElement | null = null;
  private active = false;
  private allowed = false;
  private revision = 0;
<<<<<<< HEAD
  private fadeEnd: number | null = null;

  async enable(): Promise<boolean> {
    const revision = ++this.revision;
=======
  private hidden = false;
  private visibilityRevision = 0;
  private fadeEnd: number | null = null;

  /** Undefined means the request was superseded and must not change the caller's state. */
  async enable(): Promise<boolean | undefined> {
    const revision = ++this.revision;
    const visibilityRevision = this.visibilityRevision;
>>>>>>> origin/develop
    try {
      if (!this.audio) {
        this.audio = new Audio('assets/ranking/audio/podium-epic.webm');
        this.audio.preload = 'none';
        this.audio.addEventListener('timeupdate', this.updateVolume);
      }
      if (!this.active) this.audio.currentTime = SOUNDTRACK_START_SECONDS;
      this.audio.volume = 0.55;
<<<<<<< HEAD
      await this.audio.play();
      if (revision !== this.revision) {
        this.audio.pause();
        return false;
      }
      this.active = true;
      this.allowed = true;
      return true;
    } catch {
      this.active = false;
      return false;
    }
=======
      this.active = true;
      if (!this.hidden) await this.audio.play();
    } catch {
      // Hiding the tab can abort play(). Keep the intent so visibility can resume it.
      if (revision === this.revision && visibilityRevision === this.visibilityRevision)
        this.active = false;
    }
    if (revision !== this.revision) return undefined;
    if (!this.active) return false;
    this.allowed = true;
    return true;
>>>>>>> origin/develop
  }

  cue(frame: PodiumPresentationFrame): void {
    if (!this.audio || !this.allowed) return;
    if (!this.active) {
      this.active = true;
      this.audio.currentTime = SOUNDTRACK_START_SECONDS;
      this.audio.volume = 0.55;
<<<<<<< HEAD
      void this.audio.play().catch(() => {
        this.active = false;
      });
=======
      if (!this.hidden) this.playInBackground(this.audio);
>>>>>>> origin/develop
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
<<<<<<< HEAD
    if (!this.audio || !this.active) return;
    if (hidden) this.audio.pause();
    else
      void this.audio.play().catch(() => {
        this.active = false;
      });
=======
    if (hidden === this.hidden) return;
    this.hidden = hidden;
    this.visibilityRevision++;
    if (!this.audio || !this.active) return;
    if (hidden) this.audio.pause();
    else this.playInBackground(this.audio);
  }

  private playInBackground(audio: HTMLAudioElement): void {
    const revision = this.revision;
    const visibilityRevision = this.visibilityRevision;
    void audio.play().catch(() => {
      if (revision === this.revision && visibilityRevision === this.visibilityRevision)
        this.active = false;
    });
>>>>>>> origin/develop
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
