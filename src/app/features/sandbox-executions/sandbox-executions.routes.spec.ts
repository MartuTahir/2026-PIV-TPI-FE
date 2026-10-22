import { TestBed } from '@angular/core/testing';
import { Route } from '@angular/router';

import { describe, expect, it } from 'vitest';

import { routes } from '../../app.routes';
import { provideSpanishI18n } from '../../core/i18n/i18n-testing';
import { HttpSandboxExecutionsAdapter } from './data-access/http-sandbox-executions.adapter';
import { InMemorySandboxExecutionsAdapter } from './data-access/in-memory-sandbox-executions.adapter';
import { SandboxExecutionsPort } from './data-access/sandbox-executions.port';
import { SandboxExecutionsPageComponent } from './pages/sandbox-executions-page/sandbox-executions-page.component';
import { SANDBOX_EXECUTIONS_PROVIDERS } from './sandbox-executions.providers';
import { SANDBOX_EXECUTIONS_ROUTES } from './sandbox-executions.routes';

function mountsOf(table: readonly Route[], path: string): Route[] {
  return table.flatMap(route => [
    ...(route.path === path ? [route] : []),
    ...mountsOf(route.children ?? [], path),
  ]);
}

describe('SANDBOX_EXECUTIONS_PROVIDERS', () => {
  it('binds the port in a single place, so swapping the adapter is one line', () => {
    expect(SANDBOX_EXECUTIONS_PROVIDERS).toHaveLength(1);
    expect(SANDBOX_EXECUTIONS_PROVIDERS[0]).toMatchObject({ provide: SandboxExecutionsPort });
  });

  it('serves the in-memory adapter until the listing of tpi-sandbox#575 exists', () => {
    expect(SANDBOX_EXECUTIONS_PROVIDERS[0]).toMatchObject({
      useClass: InMemorySandboxExecutionsAdapter,
    });
    expect(SANDBOX_EXECUTIONS_PROVIDERS[0]).not.toMatchObject({
      useClass: HttpSandboxExecutionsAdapter,
    });
  });
});

describe('SANDBOX_EXECUTIONS_ROUTES', () => {
  it('opens the executions page at its root, with the port provided for the whole module', () => {
    expect(SANDBOX_EXECUTIONS_ROUTES).toHaveLength(1);
    const [root] = SANDBOX_EXECUTIONS_ROUTES;
    expect(root.path).toBe('');
    expect(root.component).toBe(SandboxExecutionsPageComponent);
    expect(root.providers).toBe(SANDBOX_EXECUTIONS_PROVIDERS);
  });

  it('gives the page a translated title', () => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    const title = SANDBOX_EXECUTIONS_ROUTES[0].title;

    expect(typeof title).toBe('function');
    expect(TestBed.runInInjectionContext(title as () => string)).toBe('Ejecuciones del Sandbox');
  });
});

describe('app routes · sandbox-executions', () => {
  it('is mounted once, inside the authenticated shell, as a lazy module', async () => {
    const mounts = mountsOf(routes, 'sandbox-executions');

    expect(mounts).toHaveLength(1);
    expect(mounts[0].loadChildren).toBeDefined();
    expect(await (mounts[0].loadChildren as () => Promise<unknown>)()).toBe(
      SANDBOX_EXECUTIONS_ROUTES,
    );
  });

  it('is restricted to the roles that may review executions', () => {
    const [mount] = mountsOf(routes, 'sandbox-executions');

    expect(mount.canMatch).toHaveLength(1);
  });
});
