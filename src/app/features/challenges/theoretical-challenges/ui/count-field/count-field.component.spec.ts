import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { CountFieldComponent } from './count-field.component';

describe('CountFieldComponent (HU120)', () => {
  let fixture: ComponentFixture<CountFieldComponent>;
  let emitted: number[];
  let removed: number;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [CountFieldComponent] });
    fixture = TestBed.createComponent(CountFieldComponent);
    fixture.componentRef.setInput('label', 'Opción múltiple');
    fixture.componentRef.setInput('value', 5);
    fixture.componentRef.setInput('max', 25);
    emitted = [];
    removed = 0;
    fixture.componentInstance.valueChange.subscribe(count => emitted.push(count));
    fixture.componentInstance.removed.subscribe(() => removed++);
    fixture.detectChanges();
  });

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const input = (): HTMLInputElement => host().querySelector('input')!;
  const type = (text: string): void => {
    input().value = text;
    input().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  it('is a number field named by its label, with the room left as its max', () => {
    expect(input().type).toBe('number');
    expect(input().value).toBe('5');
    expect(input().getAttribute('max')).toBe('25');
    expect(host().querySelector('label')?.textContent?.trim()).toBe('Opción múltiple');
  });

  it('emits the typed count', () => {
    type('12');

    expect(emitted).toEqual([12]);
  });

  it('keeps two digits, also on screen: a number field ignores maxlength', () => {
    type('123');

    expect(emitted).toEqual([12]);
    expect(input().value).toBe('12');
  });

  it('brings a count past the room left back to it, on screen too', () => {
    type('29');

    expect(emitted).toEqual([25]);
    expect(input().value).toBe('25');
  });

  it('a cleared field emits NaN, so the page can tell it from a 0', () => {
    type('');

    expect(emitted.length).toBe(1);
    expect(Number.isNaN(emitted[0])).toBe(true);
  });

  it('shows its note beside the field, and the hint when there is one', () => {
    fixture.componentRef.setInput('note', '50 %');
    fixture.componentRef.setInput('hint', 'Elegir una respuesta entre varias opciones.');
    fixture.detectChanges();

    expect(host().querySelector('.note')?.textContent?.trim()).toBe('50 %');
    expect(host().querySelector('.hint')?.textContent?.trim()).toBe(
      'Elegir una respuesta entre varias opciones.',
    );
  });

  it('offers ✕ only with its accessible name, and says when it is used', () => {
    expect(host().querySelector('button')).toBeNull();

    fixture.componentRef.setInput('removeLabel', 'Quitar Opción múltiple');
    fixture.detectChanges();
    const remove = host().querySelector<HTMLButtonElement>('button')!;
    remove.click();

    expect(remove.getAttribute('aria-label')).toBe('Quitar Opción múltiple');
    expect(remove.type).toBe('button');
    expect(removed).toBe(1);
  });

  it('turns the field and ✕ off while the request is being sent', () => {
    fixture.componentRef.setInput('removeLabel', 'Quitar Opción múltiple');
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    expect(input().disabled).toBe(true);
    expect(host().querySelector<HTMLButtonElement>('button')!.disabled).toBe(true);
  });
});
