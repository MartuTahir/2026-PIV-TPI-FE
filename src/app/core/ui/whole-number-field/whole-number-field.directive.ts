import { Directive, input } from '@angular/core';

/**
 * Keeps a field to a whole number no greater than `max`, at the source: a letter, a sign, a
 * decimal mark or a keystroke that would pass the maximum never enters the field, and a pasted
 * number arrives without its spaces or thousands marks (`1.000` becomes `1000`) or is refused when
 * it is too big. The minimum cannot be enforced while typing (`5` is on its way to `50`), so it
 * stays a validation error of the form.
 *
 * Put it on a `generic-input`: `<generic-input inputmode="numeric" [appWholeNumber]="300" />`.
 */
@Directive({
  selector: 'generic-input[appWholeNumber]',
  host: { '(beforeinput)': 'filter($event)' },
})
export class WholeNumberFieldDirective {
  /** Largest value the field takes. */
  readonly max = input.required<number>({ alias: 'appWholeNumber' });

  protected filter(event: InputEvent): void {
    const control = event.target;
    if (!(control instanceof HTMLInputElement) || !event.inputType.startsWith('insert')) return;

    const typed = event.data ?? event.dataTransfer?.getData('text/plain') ?? '';
    const digits = typed.replace(/\D/g, '');
    const start = control.selectionStart ?? control.value.length;
    const end = control.selectionEnd ?? start;
    const next = control.value.slice(0, start) + digits + control.value.slice(end);
    // Leading zeros count too: a field of up to 300 takes three characters, never `0000005`.
    const fits =
      next === '' || (Number(next) <= this.max() && next.length <= String(this.max()).length);
    if (digits === typed && fits) return;

    event.preventDefault();
    if (!digits || !fits) return;
    control.setRangeText(digits, start, end, 'end');
    control.dispatchEvent(new Event('input', { bubbles: true }));
  }
}
