import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { GenericInput } from '@2026-p4-fe/ui';

import { WholeNumberFieldDirective } from './whole-number-field.directive';

@Component({
  imports: [GenericInput, WholeNumberFieldDirective],
  template: `
    <generic-input [appWholeNumber]="300" [value]="value()" (valueChange)="value.set($event)" />
  `,
})
class HostComponent {
  readonly value = signal('');
}

describe('WholeNumberFieldDirective', () => {
  let fixture: ComponentFixture<HostComponent>;
  let input: HTMLInputElement;

  /** Sends what a keystroke or a paste sends before the browser applies it, at the caret. */
  function insert(data: string, inputType = 'insertText'): boolean {
    const event = new InputEvent('beforeinput', {
      data,
      inputType,
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(event);
    if (!event.defaultPrevented) input.value += data;
    return event.defaultPrevented;
  }

  function create(value = ''): void {
    fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.value.set(value);
    fixture.detectChanges();
    input = (fixture.nativeElement as HTMLElement).querySelector('input')!;
    input.setSelectionRange(input.value.length, input.value.length);
  }

  it('lets a digit through while the number stays within the maximum', () => {
    create('30');

    expect(insert('0')).toBe(false);
    expect(input.value).toBe('300');
  });

  it('refuses the keystroke that would pass the maximum', () => {
    create('300');

    expect(insert('1')).toBe(true);
    expect(input.value).toBe('300');
  });

  it('refuses letters, signs and decimal marks', () => {
    create('5');

    for (const typed of ['a', '-', '+', '.', ',', 'e']) {
      expect(insert(typed)).toBe(true);
    }
    expect(input.value).toBe('5');
  });

  it('refuses leading zeros past the length of the maximum', () => {
    create('005');

    expect(insert('0')).toBe(true);
    expect(input.value).toBe('005');
  });

  it('cleans a pasted number of its marks and keeps it when it fits', () => {
    create();

    expect(insert(' 2 5 ', 'insertFromPaste')).toBe(true);
    expect(input.value).toBe('25');
    expect(fixture.componentInstance.value()).toBe('25');
  });

  it('refuses a pasted number above the maximum as a whole', () => {
    create('1');

    expect(insert('1.000', 'insertFromPaste')).toBe(true);
    expect(input.value).toBe('1');
  });

  it('replaces the selected digits instead of adding to them', () => {
    create('300');
    input.setSelectionRange(0, 3);

    expect(insert('9')).toBe(false);
  });

  it('leaves deleting alone', () => {
    create('300');
    const event = new InputEvent('beforeinput', {
      inputType: 'deleteContentBackward',
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
  });
});
