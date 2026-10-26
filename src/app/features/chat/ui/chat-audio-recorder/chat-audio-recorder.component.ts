import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CHAT_AUDIO_MAX_BYTES } from '../../data-access/chat.models';
import { formatAudioDuration } from '../chat-audio-message/chat-audio-message.component';

/** A voice note ready to be sent. */
export interface ChatRecordedAudio {
  readonly blob: Blob;
  readonly durationMs: number;
}

/** Where the recorder is: waiting, asking for the microphone, recording or showing the take. */
type RecorderPhase = 'idle' | 'starting' | 'recording' | 'preview';

/** Why there is nothing to record or send. */
type RecorderProblem = 'unsupported' | 'denied' | 'device' | 'tooLarge' | 'empty';

/** Formats the backend stores, best first. Whatever the browser picks must be one of them. */
const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/ogg',
];

/**
 * Records a voice note with the microphone: ask for permission, record with a running time,
 * stop or cancel, listen to the take and send or discard it. The browser keeps the microphone only
 * while recording: every track is stopped and the preview URL freed when the take ends or the
 * component goes away. It reads no service; the container uploads what `recorded` hands up.
 */
@Component({
  selector: 'app-chat-audio-recorder',
  standalone: true,
  imports: [GenericButton, GenericCallout, TPipe],
  template: `
    <section class="recorder" [attr.aria-label]="'chat.audio.recorderLabel' | t">
      <p class="recorder__status" role="status">
        @switch (phase()) {
          @case ('starting') {
            {{ 'chat.audio.asking' | t }}
          }
          @case ('recording') {
            {{ 'chat.audio.recording' | t: { time: elapsedText() } }}
          }
          @case ('preview') {
            {{ 'chat.audio.ready' | t: { time: elapsedText() } }}
          }
          @default {
            {{ 'chat.audio.idle' | t }}
          }
        }
      </p>

      @if (previewUrl(); as url) {
        <audio
          class="recorder__preview"
          controls
          [src]="url"
          [attr.aria-label]="'chat.audio.previewLabel' | t"
        >
          {{ 'chat.audio.noPlayer' | t }}
        </audio>
      }

      @if (problem(); as reason) {
        <generic-callout tone="danger" [title]="'chat.audio.errorTitle' | t">
          <p>{{ 'chat.audio.errors.' + reason | t }}</p>
        </generic-callout>
      }
      @if (error(); as message) {
        <generic-callout tone="danger" [title]="'chat.audio.errorTitle' | t">
          <p>{{ message }}</p>
        </generic-callout>
      }

      <div class="recorder__actions">
        @switch (phase()) {
          @case ('recording') {
            <generic-button variant="ghost" size="sm" type="button" (click)="cancel()">
              {{ 'chat.audio.cancel' | t }}
            </generic-button>
            <generic-button size="sm" type="button" (click)="stop()">
              {{ 'chat.audio.stop' | t }}
            </generic-button>
          }
          @case ('preview') {
            <generic-button
              variant="ghost"
              size="sm"
              type="button"
              [disabled]="busy()"
              (click)="discard()"
            >
              {{ 'chat.audio.discard' | t }}
            </generic-button>
            <generic-button size="sm" type="button" [disabled]="!canSend()" (click)="send()">
              {{ (busy() ? 'chat.audio.sending' : 'chat.audio.send') | t }}
            </generic-button>
          }
          @default {
            <generic-button variant="ghost" size="sm" type="button" (click)="closed.emit()">
              {{ 'chat.audio.close' | t }}
            </generic-button>
            <generic-button
              size="sm"
              type="button"
              [disabled]="phase() === 'starting' || problem() === 'unsupported'"
              (click)="start()"
            >
              {{ 'chat.audio.record' | t }}
            </generic-button>
          }
        }
      </div>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .recorder {
      display: grid;
      gap: var(--space-2);
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-control, 0.375rem);
      background: var(--tpi-surface);
    }

    .recorder__status {
      margin: 0;
      font-size: var(--fs-small);
    }

    .recorder__preview {
      width: 100%;
    }

    .recorder__actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--space-2);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatAudioRecorderComponent {
  /** True while the take is being uploaded and sent. */
  readonly busy = input(false);
  /** Why the last send failed, already in words for the person. */
  readonly error = input<string | null>(null);

  /** The person sends the take. */
  readonly recorded = output<ChatRecordedAudio>();
  /** The person closes the recorder without sending. */
  readonly closed = output<void>();

  readonly phase = signal<RecorderPhase>('idle');
  readonly problem = signal<RecorderProblem | null>(supportsRecording() ? null : 'unsupported');
  readonly elapsedMs = signal(0);
  readonly previewUrl = signal<string | null>(null);

  readonly elapsedText = computed(() => formatAudioDuration(this.elapsedMs()));
  readonly canSend = computed(
    () => this.phase() === 'preview' && this.take !== null && !this.busy() && !this.problem(),
  );

  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private take: ChatRecordedAudio | null = null;
  /** The take was cancelled: what the recorder hands over when it stops is thrown away. */
  private cancelling = false;
  /**
   * Counts the microphone requests. Closing or cancelling bumps it, so a permission granted after
   * that finds a newer number and lets the microphone go instead of recording without a screen.
   */
  private attempt = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.attempt++;
      this.cancelling = true;
      this.release();
      this.clearTake();
    });
  }

  /** Asks for the microphone and starts recording. */
  async start(): Promise<void> {
    if (!supportsRecording()) {
      this.problem.set('unsupported');
      return;
    }
    this.problem.set(null);
    this.clearTake();
    this.phase.set('starting');
    const attempt = ++this.attempt;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (failure) {
      if (attempt !== this.attempt) return;
      this.phase.set('idle');
      this.problem.set(isPermissionDenied(failure) ? 'denied' : 'device');
      return;
    }
    if (attempt !== this.attempt) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    this.stream = stream;
    const mimeType = MIME_CANDIDATES.find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) {
      this.release();
      this.phase.set('idle');
      this.problem.set('unsupported');
      return;
    }
    this.chunks = [];
    this.cancelling = false;
    const recorder = new MediaRecorder(this.stream, { mimeType });
    recorder.ondataavailable = (event: BlobEvent): void => {
      if (event.data.size > 0) this.chunks.push(event.data);
    };
    recorder.onstop = (): void => this.finish(mimeType);
    this.recorder = recorder;
    this.startedAt = Date.now();
    this.elapsedMs.set(0);
    this.timer = setInterval(() => this.elapsedMs.set(Date.now() - this.startedAt), 250);
    recorder.start();
    this.phase.set('recording');
  }

  /** Ends the take and shows it for listening before sending. */
  stop(): void {
    if (this.recorder?.state === 'recording') this.recorder.stop();
  }

  /** Throws the take away while it is being recorded. */
  cancel(): void {
    this.attempt++;
    this.cancelling = true;
    this.stop();
    this.release();
    this.phase.set('idle');
    this.elapsedMs.set(0);
  }

  /** Throws away the take already recorded. */
  discard(): void {
    this.clearTake();
    this.problem.set(null);
    this.phase.set('idle');
    this.elapsedMs.set(0);
  }

  send(): void {
    if (this.take && this.canSend()) this.recorded.emit(this.take);
  }

  /** Forgets the take once it was sent. */
  reset(): void {
    this.discard();
  }

  private finish(mimeType: string): void {
    const durationMs = Date.now() - this.startedAt;
    this.release();
    if (this.cancelling) {
      this.chunks = [];
      return;
    }
    const blob = new Blob(this.chunks, { type: mimeType.split(';')[0] });
    this.chunks = [];
    this.elapsedMs.set(durationMs);
    if (blob.size === 0) {
      this.phase.set('idle');
      this.problem.set('empty');
      return;
    }
    this.take = { blob, durationMs };
    this.previewUrl.set(URL.createObjectURL(blob));
    this.phase.set('preview');
    if (blob.size > CHAT_AUDIO_MAX_BYTES) this.problem.set('tooLarge');
  }

  /** Lets the microphone go: the browser stops showing that it is in use. */
  private release(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    if (this.recorder) {
      this.recorder.ondataavailable = null;
      if (this.recorder.state !== 'inactive') {
        this.recorder.stop();
      }
      this.recorder = null;
    }
  }

  private clearTake(): void {
    const url = this.previewUrl();
    if (url) URL.revokeObjectURL(url);
    this.previewUrl.set(null);
    this.take = null;
  }
}

function supportsRecording(): boolean {
  return (
    typeof MediaRecorder !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  );
}

function isPermissionDenied(failure: unknown): boolean {
  const name = (failure as { name?: unknown } | null)?.name;
  return name === 'NotAllowedError' || name === 'SecurityError';
}
