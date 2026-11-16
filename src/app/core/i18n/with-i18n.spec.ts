import { Injector, Signal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { describe, expect, it, vi } from 'vitest';

import { I18nPort } from './i18n.port';
import { withI18n } from './with-i18n';

function setup(loadScopes: (scopes: readonly string[]) => Promise<void>): Injector {
  const port = { loadScopes, lang: signal('es') as Signal<string> };
  TestBed.configureTestingModule({ providers: [{ provide: I18nPort, useValue: port }] });
  return TestBed.inject(Injector);
}

describe('withI18n', () => {
  it('loads the route and its dictionaries together and waits for both', async () => {
    const order: string[] = [];
    const injector = setup(async scopes => {
      await Promise.resolve();
      order.push(`scopes:${scopes.join()}`);
    });
    const load = withI18n(['courses', 'admin'] as never, () => {
      order.push('route');
      return Promise.resolve('routes');
    });

    const loaded = await TestBed.runInInjectionContext(() => load());

    expect(loaded).toBe('routes');
    expect(order).toEqual(['route', 'scopes:courses,admin']);
    expect(injector).toBeTruthy();
  });

  it('activates the route even when a dictionary fails to load', async () => {
    setup(() => Promise.reject(new Error('offline')));
    const load = vi.fn(() => Promise.resolve('routes'));

    const loaded = await TestBed.runInInjectionContext(() =>
      withI18n(['courses'] as never, load)(),
    );

    expect(loaded).toBe('routes');
  });

  it('fails when the route itself fails to load', async () => {
    setup(() => Promise.resolve());

    const loading = TestBed.runInInjectionContext(() =>
      withI18n([], () => Promise.reject(new Error('stale chunk')))(),
    );

    await expect(loading).rejects.toThrow('stale chunk');
  });

  it('loads the route outside an injection context, where there is no port to ask', async () => {
    await expect(withI18n(['courses'] as never, () => Promise.resolve('routes'))()).resolves.toBe(
      'routes',
    );
  });
});
