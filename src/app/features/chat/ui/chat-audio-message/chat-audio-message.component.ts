import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { GenericButton, GenericButtonStyle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { ChatAudioAttachment } from '../../data-access/chat.models';
import { ChatAudioSourceState } from '../../data-access/chat-audio-playback.service';

/** "1:05": minutes and seconds of a voice note. */
export function formatAudioDuration(durationMs: number | null | undefined): string {
  const seconds = Math.max(0, Math.round((durationMs ?? 0) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Number of decorative waveform bars shown in the player. */
const PLAYER_BAR_COUNT = 28;

/**
 * A voice note inside its chat line. The sound needs the session headers, so it is downloaded only
 * when the person asks to hear it. A custom player shows a waveform and progress bar.
 * A failed download can be retried.
 */
@Component({
  selector: 'app-chat-audio-message',
  standalone: true,
  imports: [GenericButton, GenericButtonStyle, TPipe],
  template: `
    <div class="voice">
      @switch (source()?.status) {
        @case ('ready') {
          <audio
            #player
            class="voice__audio"
            [src]="readyUrl()"
            autoplay
            (ended)="onEnded()"
            (timeupdate)="onTimeUpdate($event)"
            (loadedmetadata)="onMeta($event)"
            [attr.aria-label]="'chat.audio.playerLabel' | t: { time: duration() }"
          >
            {{ 'chat.audio.noPlayer' | t }}
          </audio>
          <div class="voice__player">
            <button
              genericButton
              variant="quiet"
              class="voice__play-btn"
              type="button"
              (click)="togglePlay(player)"
              [attr.aria-label]="(playing() ? 'chat.audio.pause' : 'chat.audio.play') | t"
            >
              @if (playing()) {
                <svg
                  width="10"
                  height="12"
                  viewBox="0 0 10 12"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <rect x="0" y="0" width="3" height="12" rx="1" />
                  <rect x="7" y="0" width="3" height="12" rx="1" />
                </svg>
              } @else {
                <svg
                  width="10"
                  height="12"
                  viewBox="0 0 10 12"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M0.5 0.5l9 5.5-9 5.5V0.5z" />
                </svg>
              }
            </button>
            <div class="voice__body">
              <div class="voice__wave" aria-hidden="true">
                @for (h of barHeights; track $index) {
                  <span
                    class="voice__bar"
                    [class.voice__bar--played]="progress() * PLAYER_BAR_COUNT > $index"
                    [style.--bar-h.px]="h"
                  ></span>
                }
              </div>
              <div class="voice__progress">
                <div class="voice__progress-fill" [style.width.%]="progress() * 100"></div>
              </div>
              <div class="voice__times" aria-hidden="true">
                <span class="voice__time">{{ currentTimeText() }}</span>
                <span class="voice__time">{{ duration() }}</span>
              </div>
            </div>
          </div>
        }
        @case ('loading') {
          <p class="voice__status" role="status">{{ 'chat.audio.loading' | t }}</p>
        }
        @case ('missing') {
          <p class="voice__status" role="alert">{{ 'chat.audio.missing' | t }}</p>
        }
        @default {
          <generic-button variant="secondary" size="sm" type="button" (click)="requestLoad.emit()">
            {{
              (durationMs() ? 'chat.audio.listenWithTime' : 'chat.audio.listen')
                | t: { time: duration() }
            }}
          </generic-button>
          @if (source()?.status === 'failed') {
            <p class="voice__status" role="alert">{{ 'chat.audio.loadFailed' | t }}</p>
          }
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .voice {
      display: grid;
      gap: var(--space-1);
      justify-items: start;
    }

    .voice__audio {
      display: none;
    }

    /* ── Custom player ── */
    .voice__player {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-control, 0.375rem);
      background: var(--tpi-surface);
      min-width: 220px;
      max-width: 300px;
    }

    .voice__play-btn {
      width: 30px !important;
      height: 30px !important;
      border-radius: 50% !important;
      padding: 0 !important;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--tpi-primary);
    }

    .voice__body {
      flex: 1;
      min-width: 0;
      display: grid;
      gap: 2px;
    }

    /* ── Waveform bars ── */
    .voice__wave {
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: 22px;
      width: 100%;
    }

    .voice__bar {
      display: block;
      width: 2px;
      height: var(--bar-h, 6px);
      border-radius: 1px;
      background: var(--tpi-border);
      flex-shrink: 0;
      transition: background 0.15s;
    }

    .voice__bar--played {
      background: var(--tpi-primary);
    }

    /* ── Progress bar ── */
    .voice__progress {
      height: 2px;
      background: var(--tpi-border);
      border-radius: 1px;
      overflow: hidden;
    }

    .voice__progress-fill {
      height: 100%;
      background: var(--tpi-primary);
      border-radius: 1px;
      transition: width 0.1s linear;
    }

    /* ── Times ── */
    .voice__times {
      display: flex;
      justify-content: space-between;
    }

    .voice__time {
      font-size: var(--fs-micro);
      color: var(--tpi-text-secondary);
      font-variant-numeric: tabular-nums;
    }

    /* ── Status text ── */
    .voice__status {
      margin: 0;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatAudioMessageComponent {
  readonly audio = input.required<ChatAudioAttachment>();
  /** Where the sound of this note is; null until the person asks to hear it. */
  readonly source = input<ChatAudioSourceState | null>(null);

  /** The person wants to hear the note: the container downloads it. */
  readonly requestLoad = output<void>();

  readonly playing = signal(false);
  readonly currentTimeMs = signal(0);
  private readonly durationMs2 = signal(0);

  readonly progress = computed(() =>
    this.durationMs2() > 0 ? this.currentTimeMs() / this.durationMs2() : 0,
  );

  readonly currentTimeText = computed(() => formatAudioDuration(this.currentTimeMs()));

  /** Decorative bar heights for the waveform — generated once per instance. */
  readonly barHeights = Array.from(
    { length: PLAYER_BAR_COUNT },
    () => Math.floor(Math.random() * 14) + 4,
  );

  /** Bar count exposed to the template for the played-bar threshold. */
  readonly PLAYER_BAR_COUNT = PLAYER_BAR_COUNT;

  readonly durationMs = computed(() => this.audio().durationMs ?? 0);
  readonly duration = computed(() => formatAudioDuration(this.durationMs()));
  readonly readyUrl = computed(() => {
    const source = this.source();
    return source?.status === 'ready' ? source.url : null;
  });

  togglePlay(audio: HTMLAudioElement): void {
    if (audio.paused) {
      void audio.play();
      this.playing.set(true);
    } else {
      audio.pause();
      this.playing.set(false);
    }
  }

  onTimeUpdate(e: Event): void {
    this.currentTimeMs.set((e.target as HTMLAudioElement).currentTime * 1000);
  }

  onMeta(e: Event): void {
    this.durationMs2.set((e.target as HTMLAudioElement).duration * 1000);
  }

  onEnded(): void {
    this.playing.set(false);
    this.currentTimeMs.set(0);
  }
}
