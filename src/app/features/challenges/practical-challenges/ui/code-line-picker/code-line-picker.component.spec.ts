import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { elementOf, textOf } from '../../../../../testing/dom.testing';

import { CodeLinePickerComponent } from './code-line-picker.component';

describe('CodeLinePickerComponent', () => {
  let fixture: ComponentFixture<CodeLinePickerComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CodeLinePickerComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(CodeLinePickerComponent);
    fixture.componentRef.setInput('lines', ['int a = 1;', '', 'a++;', 'return a;']);
    fixture.componentRef.setInput('label', 'Código');
  });

  const buttons = (): HTMLButtonElement[] =>
    Array.from(elementOf(fixture).querySelectorAll<HTMLButtonElement>('button'));

  it('renders one numbered button per line inside a labelled list', () => {
    fixture.detectChanges();

    expect(elementOf(fixture).querySelector('ol')?.getAttribute('aria-label')).toBe('Código');
    expect(buttons().map(button => button.textContent?.trim())).toEqual(['1', '2', '3', '4']);
    expect(buttons()[0].getAttribute('aria-label')).toBe('Línea 1');
  });

  it('emits the picked line', () => {
    const picked: number[] = [];
    fixture.componentInstance.pick.subscribe(line => picked.push(line));
    fixture.detectChanges();

    buttons()[2].click();

    expect(picked).toEqual([3]);
  });

  it('tags marked ranges and the pending start with text, not only color', () => {
    fixture.componentRef.setInput('ranges', [{ from: 2, to: 3 }]);
    fixture.componentRef.setInput('pendingStart', 4);
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Bug 1');
    expect(textOf(fixture)).toContain('Inicio');
    expect(buttons()[1].getAttribute('aria-pressed')).toBe('true');
    expect(buttons()[2].getAttribute('aria-label')).toBe('Línea 3, marcada en el bug 1');
    expect(buttons()[3].getAttribute('aria-label')).toBe('Línea 4, inicio del rango');
    expect(buttons()[0].getAttribute('aria-pressed')).toBe('false');
  });

  it('picks a line clicked anywhere on it, and a number click only once', () => {
    const picked: number[] = [];
    fixture.componentInstance.pick.subscribe(line => picked.push(line));
    fixture.detectChanges();
    const texts = Array.from(elementOf(fixture).querySelectorAll<HTMLElement>('.code-text'));

    texts[3].click();
    buttons()[0].click();

    expect(picked).toEqual([4, 1]);
  });

  it('disables picking when read only', () => {
    const picked: number[] = [];
    fixture.componentInstance.pick.subscribe(line => picked.push(line));
    fixture.componentRef.setInput('readonly', true);
    fixture.detectChanges();

    expect(buttons().every(button => button.disabled)).toBe(true);
    elementOf(fixture).querySelector<HTMLElement>('.code-text')?.click();
    expect(picked).toEqual([]);
  });
});
