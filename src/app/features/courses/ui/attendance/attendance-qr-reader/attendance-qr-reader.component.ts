import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

/** Milliseconds between two reads of the camera picture. */
const READ_EVERY_MS = 250;

/** A code the browser found in the picture. */
interface DetectedCode {
  rawValue: string;
}

/** The part of the browser `BarcodeDetector` this reader uses. */
interface CodeDetector {
  detect(source: HTMLVideoElement): Promise<DetectedCode[]>;
}

/** Constructor of the browser `BarcodeDetector`, which TypeScript does not describe yet. */
type CodeDetectorConstructor = new (options: { formats: string[] }) => CodeDetector;

/** Why the camera could not be used. */
export type QrReaderFailure = 'unsupported' | 'denied';

/**
 * Whether this browser can read QR codes with the camera inside the page: it needs the
 * built-in `BarcodeDetector`, camera access and a secure page (https or localhost).
 */
export function qrReaderSupported(view: (Window & typeof globalThis) | null): boolean {
  return (
    !!view &&
    view.isSecureContext &&
    'BarcodeDetector' in view &&
    typeof view.navigator.mediaDevices?.getUserMedia === 'function'
  );
}

/**
 * Camera view that reads QR codes with the detector built into the browser, without any extra
 * library. It reads only while `active` is true and reports each code once; the parent turns it
 * on again to read the next one.
 */
@Component({
  selector: 'app-attendance-qr-reader',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <video #camera class="camera" playsinline muted [attr.aria-label]="label()"></video>
  `,
  styles: `
    :host {
      display: block;
    }

    .camera {
      display: block;
      width: 100%;
      aspect-ratio: 1;
      object-fit: cover;
      border-radius: var(--radius-card);
      background: var(--bg-surface);
    }
  `,
})
export class AttendanceQrReaderComponent {
  private readonly document = inject(DOCUMENT);

  /** Whether the camera is on and reading. */
  readonly active = input<boolean>(false);
  /** Accessible name of the camera view. */
  readonly label = input<string>('');

  /** Text of the QR that was read. */
  readonly scanned = output<string>();
  /** The camera could not be used. */
  readonly failed = output<QrReaderFailure>();

  private readonly camera = viewChild<ElementRef<HTMLVideoElement>>('camera');
  private stream: MediaStream | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private reading = false;

  constructor() {
    effect(() => {
      if (this.active()) void this.start();
      else this.stop();
    });
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  private async start(): Promise<void> {
    const view = this.document.defaultView;
    if (!view || !qrReaderSupported(view)) {
      this.failed.emit('unsupported');
      return;
    }
    if (this.stream) return;
    try {
      this.stream = await view.navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
    } catch {
      this.failed.emit('denied');
      return;
    }
    if (!this.active()) {
      this.stop();
      return;
    }
    const video = this.camera()?.nativeElement;
    if (!video) {
      this.stop();
      return;
    }
    video.srcObject = this.stream;
    await video.play().catch(() => undefined);
    const Detector = (view as unknown as { BarcodeDetector: CodeDetectorConstructor })
      .BarcodeDetector;
    const detector = new Detector({ formats: ['qr_code'] });
    this.timer = setInterval(() => void this.read(detector, video), READ_EVERY_MS);
  }

  private async read(detector: CodeDetector, video: HTMLVideoElement): Promise<void> {
    if (this.reading || video.readyState < 2) return;
    this.reading = true;
    try {
      const codes = await detector.detect(video);
      const text = codes[0]?.rawValue;
      if (text && this.active()) {
        this.stop();
        this.scanned.emit(text);
      }
    } catch {
      // A picture the detector could not read: the next one is tried.
    } finally {
      this.reading = false;
    }
  }

  private stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    const video = this.camera()?.nativeElement;
    if (video) video.srcObject = null;
  }
}
