import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  OnDestroy,
  signal,
} from '@angular/core';
import { GenericButton } from '@2026-p4-fe/ui';
import { TPipe } from '../../../../core/i18n';
import {
  IntegrityReviewEvent,
  IntegrityReviewSnapshot,
} from '../data-access/integrity-review.models';

/** Keyboard-operable review of the captured answer snapshots; playback never starts automatically. */
@Component({
  selector: 'app-integrity-snapshot-player',
  standalone: true,
  imports: [GenericButton, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="snapshot-player" [attr.aria-label]="'integrity.player.label' | t">
      <div class="answer" aria-live="polite">
        @if (currentText().before) {
          <span>{{ currentText().before }}</span>
        }
        @if (currentText().pasted) {
          <mark>{{ currentText().pasted }}</mark>
        }
        @if (currentText().after) {
          <span>{{ currentText().after }}</span>
        }
        @if (!currentText().full) {
          <span>{{ 'integrity.player.noSnapshots' | t }}</span>
        }
      </div>
      <div class="controls">
        <generic-button variant="secondary" size="sm" (click)="toggle()">
          {{ (playing() ? 'integrity.player.pause' : 'integrity.player.play') | t }}
        </generic-button>
        <div
          class="progress"
          role="slider"
          tabindex="0"
          [attr.aria-label]="'integrity.player.progress' | t"
          [attr.aria-valuemin]="0"
          [attr.aria-valuemax]="lastIndex()"
          [attr.aria-valuenow]="index()"
          (keydown)="onKeydown($event)"
          (click)="seekFromPointer($event)"
        >
          <span class="progress-value" [style.width.%]="progress()"></span>
        </div>
        <span>{{ index() + 1 }} / {{ snapshots().length }}</span>
      </div>
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .snapshot-player {
        display: grid;
        gap: var(--space-3);
      }
      .answer {
        min-height: 5rem;
        padding: var(--space-3);
        border: 1px solid var(--tpi-border);
        border-radius: var(--radius-control);
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
      .controls {
        display: flex;
        align-items: center;
        gap: var(--space-3);
      }
      .progress {
        position: relative;
        flex: 1;
        height: var(--space-2);
        border-radius: var(--radius-pill);
        background: var(--tpi-border);
        cursor: pointer;
      }
      .progress-value {
        display: block;
        height: 100%;
        border-radius: inherit;
        background: var(--tpi-primary);
      }
      .progress:focus-visible {
        outline: 2px solid var(--tpi-primary);
        outline-offset: 2px;
      }
      mark {
        color: var(--tpi-text);
        background: var(--tpi-warning);
      }
    `,
  ],
})
export class IntegritySnapshotPlayerComponent implements OnDestroy {
  readonly snapshots = input.required<readonly IntegrityReviewSnapshot[]>();
  readonly events = input<readonly IntegrityReviewEvent[]>([]);
  readonly index = signal(0);
  readonly playing = signal(false);
  private playbackTimer: ReturnType<typeof setTimeout> | undefined;
  readonly lastIndex = computed(() => Math.max(0, this.snapshots().length - 1));
  readonly progress = computed(() =>
    this.lastIndex() ? (this.index() / this.lastIndex()) * 100 : 0,
  );
  readonly currentText = computed(() => {
    const snapshots = this.snapshots().map(item => ({ ...item, text: readableAnswer(item.text) }));
    const current = snapshots[this.index()];
    const text = current?.text ?? '';
    const snapshot = snapshots[this.index()];
    const paste = this.events()
      .filter(
        event =>
          event.type === 'PASTE' &&
          event.data['internal'] === false &&
          snapshot &&
          snapshot.seq > event.seq,
      )
      .at(-1);
    const count = Number(paste?.data['length'] ?? 0);
    const previous = paste
      ? snapshots.filter(item => item.seq < paste.seq).at(-1)?.text
      : undefined;
    if (previous !== undefined && count > 0) {
      const prefix = commonPrefix(previous, text);
      const suffix = commonSuffix(previous, text, prefix);
      const insertedLength = text.length - prefix - suffix;
      if (insertedLength > 0)
        return {
          before: text.slice(0, prefix),
          pasted: text.slice(prefix, prefix + insertedLength),
          after: text.slice(prefix + insertedLength),
          full: text,
        };
    }
    const start = Math.max(0, text.length - (Number.isFinite(count) ? count : 0));
    return {
      before: text.slice(0, start),
      pasted: count > 0 ? text.slice(start) : '',
      after: '',
      full: text,
    };
  });

  toggle(): void {
    if (!this.snapshots().length) return;
    this.playing.update(value => !value);
    if (!this.playing() && this.playbackTimer) clearTimeout(this.playbackTimer);
    if (this.playing()) this.advancePlayback();
  }

  ngOnDestroy(): void {
    if (this.playbackTimer) clearTimeout(this.playbackTimer);
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === ' ') {
      event.preventDefault();
      this.toggle();
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.playing.set(false);
      this.index.update(value => Math.min(this.lastIndex(), value + 1));
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.playing.set(false);
      this.index.update(value => Math.max(0, value - 1));
    }
  }

  seekFromPointer(event: MouseEvent): void {
    const element = event.currentTarget as HTMLElement;
    const ratio = Math.max(
      0,
      Math.min(1, (event.clientX - element.getBoundingClientRect().left) / element.clientWidth),
    );
    this.index.set(Math.round(ratio * this.lastIndex()));
  }

  private advancePlayback(): void {
    if (!this.playing()) return;
    this.playbackTimer = setTimeout(() => {
      if (!this.playing()) return;
      if (this.index() >= this.lastIndex()) this.playing.set(false);
      else {
        this.index.update(value => value + 1);
        this.advancePlayback();
      }
    }, 1000);
  }
}

const commonPrefix = (left: string, right: string): number => {
  let index = 0;
  while (index < left.length && index < right.length && left[index] === right[index]) index++;
  return index;
};

const commonSuffix = (left: string, right: string, prefix: number): number => {
  let count = 0;
  while (
    count < left.length - prefix &&
    count < right.length - prefix &&
    left[left.length - 1 - count] === right[right.length - 1 - count]
  )
    count++;
  return count;
};

/**
 * The answer as the student wrote it. The capture keeps the draft answer as it is stored, so an
 * open or numeric answer arrives as JSON (`{"answer":"…"}`, `{"value":3}`); the professor reads
 * its values. A snapshot cut by the size limit is no longer valid JSON and is shown as it came.
 */
export function readableAnswer(text: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return text;
  }
  const values: string[] = [];
  const collect = (value: unknown): void => {
    if (value === null || value === undefined) return;
    if (typeof value === 'object') Object.values(value).forEach(collect);
    else if (typeof value === 'string') values.push(value);
    else if (typeof value === 'number' || typeof value === 'boolean') values.push(String(value));
  };
  collect(parsed);
  return values.join(' · ');
}
