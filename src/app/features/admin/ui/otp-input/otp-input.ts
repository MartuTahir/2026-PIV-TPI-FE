import { ChangeDetectionStrategy, Component, ElementRef, model, viewChildren } from '@angular/core';

const LENGTH = 6;

/** Six-box entry for the one-time verification code sent by email. */
@Component({
  selector: 'app-otp-input',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './otp-input.html',
  styleUrl: './otp-input.css',
})
export class OtpInput {
  readonly value = model('');
  protected readonly boxes = Array.from({ length: LENGTH });
  private readonly inputs = viewChildren<ElementRef<HTMLInputElement>>('box');

  protected digitAt(index: number): string {
    return this.value().charAt(index);
  }

  protected onInput(index: number, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    const digit = raw.replace(/\D/g, '').slice(-1);
    const digits = this.value().padEnd(LENGTH, ' ').split('');
    digits[index] = digit || ' ';
    this.value.set(digits.join('').trimEnd());

    if (digit && index < LENGTH - 1) {
      this.inputs()[index + 1]?.nativeElement.focus();
    }
  }

  protected onKeydown(index: number, event: KeyboardEvent): void {
    if (event.key === 'Backspace' && !this.digitAt(index) && index > 0) {
      this.inputs()[index - 1]?.nativeElement.focus();
    }
  }

  protected onPaste(event: ClipboardEvent): void {
    const pasted = event.clipboardData?.getData('text').replace(/\D/g, '').slice(0, LENGTH);
    if (!pasted) return;
    event.preventDefault();
    this.value.set(pasted);
    this.inputs()[Math.min(pasted.length, LENGTH - 1)]?.nativeElement.focus();
  }
}
