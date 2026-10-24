import { describe, expect, it } from 'vitest';

import { TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { LaunchRuntime } from '../../data-access/launch-runtime';

import { LaunchRuntimePickerComponent } from './launch-runtime-picker.component';

describe('LaunchRuntimePickerComponent', () => {
  function render(runtime: LaunchRuntime): {
    element: HTMLElement;
    chosen: LaunchRuntime[];
  } {
    TestBed.configureTestingModule({
      imports: [LaunchRuntimePickerComponent],
      providers: [provideSpanishI18n()],
    });
    const fixture = TestBed.createComponent(LaunchRuntimePickerComponent);
    fixture.componentRef.setInput('runtime', runtime);
    const chosen: LaunchRuntime[] = [];
    fixture.componentInstance.runtimeChange.subscribe((value: LaunchRuntime) => chosen.push(value));
    fixture.detectChanges();
    return { element: fixture.nativeElement as HTMLElement, chosen };
  }

  it('offers both computers and marks the chosen one', () => {
    const { element } = render('vm');

    const options = Array.from(element.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
    expect(options.map(option => option.getAttribute('aria-label'))).toEqual([
      'Mac (sin Docker)',
      'Windows o Linux (con Docker)',
    ]);
    expect(options.map(option => option.getAttribute('aria-checked'))).toEqual(['true', 'false']);
  });

  it('reports the other runtime when the student picks it', () => {
    const { element, chosen } = render('vm');

    element.querySelector<HTMLButtonElement>('[data-runtime="container"]')?.click();

    expect(chosen).toEqual(['container']);
  });

  it('shows each computer as its logo, keeping the full name as tooltip and accessible name', () => {
    const { element } = render('vm');

    const options = Array.from(element.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
    for (const option of options) {
      expect(option.textContent?.trim()).toBe('');
      expect(option.querySelector('svg[aria-hidden="true"] path')?.getAttribute('d')).toBeTruthy();
      expect(option.title).toBe(option.getAttribute('aria-label'));
    }
  });

  it('shows the Apple logo for the Mac and the Windows and Linux logos for Docker', () => {
    const { element } = render('vm');

    const logos = (runtime: string): number =>
      element.querySelectorAll(`[data-runtime="${runtime}"] svg`).length;
    expect(logos('vm')).toBe(1);
    expect(logos('container')).toBe(2);
  });
});
