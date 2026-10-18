import { signal, WritableSignal } from '@angular/core';
import { Mock, vi } from 'vitest';

/** What the LLM screens read from an `httpResource`, writable so specs can drive it. */
export interface FakeResource<T> {
  readonly value: WritableSignal<T>;
  readonly isLoading: WritableSignal<boolean>;
  readonly error: WritableSignal<unknown>;
  readonly reload: Mock;
}

/**
 * @param value what the resource holds
 * @returns a loaded resource for specs
 */
export function fakeResource<T>(value: T): FakeResource<T> {
  return {
    value: signal(value),
    isLoading: signal(false),
    error: signal<unknown>(undefined),
    reload: vi.fn(),
  };
}
