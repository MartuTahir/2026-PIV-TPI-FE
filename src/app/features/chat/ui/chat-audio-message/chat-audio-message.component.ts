import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { ChatAudioAttachment } from '../../data-access/chat.models';
import { ChatAudioSourceState } from '../../data-access/chat-audio-playback.service';

/** "1:05": minutes and seconds of a voice note. */
export function formatAudioDuration(durationMs: number | null | undefined): string {
  const seconds = Math.max(0, Math.round((durationMs ?? 0) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * A voice note inside its chat line. The sound needs the session headers, so it is downloaded only
 * when the person asks to hear it; then the native player takes over, with its own keyboard
 * controls. A failed download can be retried.
 */
@Component({
  selector: 'app-chat-audio-message',
  standalone: true,
  imports: [GenericButton, TPipe],
  template: `
    <div class="voice">
      @switch (source()?.status) {
        @case ('ready') {
          <audio
            class="voice__player"
            controls
            autoplay
            [src]="readyUrl()"
            [attr.aria-label]="'chat.audio.playerLabel' | t: { time: duration() }"
          >
            {{ 'chat.audio.noPlayer' | t }}
          </audio>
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

    .voice__player {
      width: 100%;
      max-width: 20rem;
    }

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

  readonly durationMs = computed(() => this.audio().durationMs ?? 0);
  readonly duration = computed(() => formatAudioDuration(this.durationMs()));
  readonly readyUrl = computed(() => {
    const source = this.source();
    return source?.status === 'ready' ? source.url : null;
  });
}
