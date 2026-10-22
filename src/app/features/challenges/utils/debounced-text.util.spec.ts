import { Signal, WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { TEXT_DEBOUNCE_MS, debouncedText } from './debounced-text.util';

describe('debouncedText', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function setup(delayMs?: number): { source: WritableSignal<string>; applied: Signal<string> } {
    const source = signal('');
    const applied = TestBed.runInInjectionContext(() => debouncedText(source, delayMs));
    TestBed.tick();
    return { source, applied };
  }

  function type(source: WritableSignal<string>, text: string): void {
    source.set(text);
    TestBed.tick();
  }

  it('starts empty and stays empty while nothing is typed', () => {
    const { applied } = setup();

    vi.advanceTimersByTime(10_000);

    expect(applied()).toBe('');
  });

  it('applies the trimmed text only after the pause', () => {
    const { source, applied } = setup();

    type(source, '  recursion ');
    vi.advanceTimersByTime(TEXT_DEBOUNCE_MS - 1);
    expect(applied()).toBe('');

    vi.advanceTimersByTime(1);
    expect(applied()).toBe('recursion');
  });

  it('restarts the pause on every keystroke and applies only the last text', () => {
    const { source, applied } = setup();

    type(source, 'r');
    vi.advanceTimersByTime(200);
    type(source, 're');
    vi.advanceTimersByTime(200);
    type(source, 'rec');
    vi.advanceTimersByTime(200);
    expect(applied()).toBe('');

    vi.advanceTimersByTime(100);
    expect(applied()).toBe('rec');
  });

  it('applies a cleared field at once', () => {
    const { source, applied } = setup();
    type(source, 'recursion');
    vi.advanceTimersByTime(TEXT_DEBOUNCE_MS);
    expect(applied()).toBe('recursion');

    type(source, '');

    expect(applied()).toBe('');
  });

  it('treats whitespace as an empty field', () => {
    const { source, applied } = setup();
    type(source, 'recursion');
    vi.advanceTimersByTime(TEXT_DEBOUNCE_MS);

    type(source, '     ');

    expect(applied()).toBe('');
  });

  it('does not schedule anything when only the surrounding spaces change', () => {
    const { source, applied } = setup();
    type(source, 'recursion');
    vi.advanceTimersByTime(TEXT_DEBOUNCE_MS);
    expect(applied()).toBe('recursion');

    type(source, 'recursion ');
    expect(vi.getTimerCount()).toBe(0);
    expect(applied()).toBe('recursion');
  });

  it('drops a pending text when the field is emptied before the pause ends', () => {
    const { source, applied } = setup();
    type(source, 'recur');
    vi.advanceTimersByTime(100);

    type(source, '');
    vi.advanceTimersByTime(TEXT_DEBOUNCE_MS * 2);

    expect(applied()).toBe('');
  });

  it('honours a custom pause', () => {
    const { source, applied } = setup(50);

    type(source, 'ok');
    vi.advanceTimersByTime(49);
    expect(applied()).toBe('');

    vi.advanceTimersByTime(1);
    expect(applied()).toBe('ok');
  });
});
