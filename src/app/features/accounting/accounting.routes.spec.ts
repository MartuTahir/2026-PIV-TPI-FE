import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, UrlSegment, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { describe, expect, it } from 'vitest';

import { Role } from '../../core/models/auth.model';
import { TokenStoreService } from '../../core/services/token-store.service';
import { ACCOUNTING_ROUTES, accountingViewMatcher } from './accounting.routes';

@Component({ template: '' })
class Blank {}

const segments = (...paths: string[]): UrlSegment[] => paths.map(path => new UrlSegment(path, {}));

describe('accountingViewMatcher', () => {
  it('matches the wallet with no view', () => {
    expect(accountingViewMatcher([])).toEqual({ consumed: [] });
  });

  it.each(['movements', 'inventory'])('matches /%s and hands it over as the view', path => {
    const url = segments(path);

    expect(accountingViewMatcher(url)?.posParams?.['view'].path).toBe(path);
    expect(accountingViewMatcher(url)?.consumed).toEqual(url);
  });

  it('leaves any other path to the rest of the router', () => {
    expect(accountingViewMatcher(segments('wallet'))).toBeNull();
    expect(accountingViewMatcher(segments('inventory', 'extra'))).toBeNull();
  });
});

describe('ACCOUNTING_ROUTES · NAV-12 redirect into the course market', () => {
  async function landAt(url: string, roles: Role[] = ['PROFESSOR']): Promise<string> {
    TestBed.configureTestingModule({
      providers: [
        { provide: TokenStoreService, useValue: { roles: (): Role[] => roles } },
        provideRouter([
          { path: 'courses', component: Blank },
          {
            path: 'accounting',
            children: ACCOUNTING_ROUTES.map(route => ({ ...route, component: Blank })),
          },
          { path: 'courses/:id/market/inventory', component: Blank },
          { path: 'courses/:id/market/inventory/:view', component: Blank },
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    return TestBed.inject(Router).url;
  }

  it.each([
    ['/accounting?course=c-1', '/courses/c-1/market/inventory'],
    ['/accounting/inventory?course=c-1', '/courses/c-1/market/inventory/equipment'],
    [
      '/accounting/movements?course=c-1&scope=auctions',
      '/courses/c-1/market/inventory/movements?scope=auctions',
    ],
  ])('sends %s to %s', async (from, to) => {
    expect(await landAt(from)).toBe(to);
  });

  it('keeps the global hub for staff when the link names no course', async () => {
    expect(await landAt('/accounting/inventory')).toBe('/accounting/inventory');
  });

  it('sends a student to the inventory of the course opened last (NAV-15)', async () => {
    localStorage.setItem('tpi-courses-last-access', JSON.stringify({ a: 1, b: 2 }));
    try {
      expect(await landAt('/accounting/inventory', ['STUDENT'])).toBe(
        '/courses/b/market/inventory/equipment',
      );
    } finally {
      localStorage.removeItem('tpi-courses-last-access');
    }
  });

  it('sends a student who opened no course to their courses', async () => {
    expect(await landAt('/accounting', ['STUDENT'])).toBe('/courses');
  });
});
