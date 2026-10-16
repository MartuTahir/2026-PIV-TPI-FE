import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import qrcode from 'qrcode-generator';

/** Pixels each QR module takes in the generated image. */
const CELL_SIZE = 10;

/** Quiet zone around the code, in modules, as the QR standard asks. */
const MARGIN_MODULES = 4;

/**
 * Draws a QR code for a text. It only draws: where the text comes from and when it changes is the
 * business of the page that uses it.
 */
@Component({
  selector: 'app-attendance-qr-code',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (imageUrl(); as url) {
      <img class="code" [src]="url" [alt]="alt()" />
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .code {
      display: block;
      width: 100%;
      height: auto;
      image-rendering: pixelated;
    }
  `,
})
export class AttendanceQrCodeComponent {
  /** Text the code carries, normally a URL. */
  readonly value = input.required<string>();
  /** Accessible description of the image. */
  readonly alt = input.required<string>();

  protected readonly imageUrl = computed(() => {
    const text = this.value();
    if (!text) return '';
    // Type 0 lets the library pick the smallest version that fits; M recovers from small smudges.
    const code = qrcode(0, 'M');
    code.addData(text);
    code.make();
    return code.createDataURL(CELL_SIZE, MARGIN_MODULES * CELL_SIZE);
  });
}
