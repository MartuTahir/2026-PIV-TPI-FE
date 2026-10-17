import { describe, expect, it } from 'vitest';

import { UserLookup } from '../../admin/data-access/user-lookup.service';
import {
  MarketplaceAuthorDirectory,
  authorFullName,
  distinctAuthorIds,
  resolveMarketplaceAuthor,
} from './marketplace-author.util';

const account = (id: string, firstNames: string, lastNames: string): UserLookup => ({
  id,
  firstNames,
  lastNames,
  email: null,
});

const directory = (
  users: UserLookup[] = [],
  unknown: string[] = [],
  failed: string[] = [],
): MarketplaceAuthorDirectory => ({
  users: new Map(users.map(user => [user.id, user])),
  unknown: new Set(unknown),
  failed: new Set(failed),
});

describe('authorFullName', () => {
  it('joins the first and last names with one space', () => {
    expect(authorFullName('Ana', 'Paz')).toBe('Ana Paz');
  });

  it('keeps compound first and last names', () => {
    expect(authorFullName('Ana María', 'Pérez Gómez')).toBe('Ana María Pérez Gómez');
  });

  it('trims the edges of each part', () => {
    expect(authorFullName('  Ana ', ' Paz  ')).toBe('Ana Paz');
  });

  it('collapses repeated inner spaces', () => {
    expect(authorFullName('Ana    María', 'Paz')).toBe('Ana María Paz');
  });

  it('uses only the first names when the last names are blank', () => {
    expect(authorFullName('Ana', '   ')).toBe('Ana');
  });

  it('uses only the last names when the first names are blank', () => {
    expect(authorFullName('', 'Paz')).toBe('Paz');
  });

  it('treats null and undefined parts as blank', () => {
    expect(authorFullName(null, 'Paz')).toBe('Paz');
    expect(authorFullName('Ana', undefined)).toBe('Ana');
  });

  it('is empty when both parts are blank', () => {
    expect(authorFullName(' ', null)).toBe('');
  });
});

describe('resolveMarketplaceAuthor', () => {
  it('shows the full name of a resolved account', () => {
    expect(
      resolveMarketplaceAuthor('teacher-1', directory([account('teacher-1', 'Ana', 'Paz')])),
    ).toEqual({ status: 'resolved', name: 'Ana Paz' });
  });

  it('picks the account of the asked id among several', () => {
    const known = directory([
      account('teacher-1', 'Ana', 'Paz'),
      account('teacher-2', 'Luis', 'Soria'),
    ]);

    expect(resolveMarketplaceAuthor('teacher-2', known)).toEqual({
      status: 'resolved',
      name: 'Luis Soria',
    });
  });

  it('is loading while the lookup has not answered yet', () => {
    expect(resolveMarketplaceAuthor('teacher-1', directory())).toEqual({ status: 'loading' });
  });

  it('is unidentified when users-service has no such account (404)', () => {
    expect(resolveMarketplaceAuthor('teacher-1', directory([], ['teacher-1']))).toEqual({
      status: 'unidentified',
    });
  });

  it('is unidentified when the lookup failed', () => {
    expect(resolveMarketplaceAuthor('teacher-1', directory([], [], ['teacher-1']))).toEqual({
      status: 'unidentified',
    });
  });

  it('is unidentified when the account has no name', () => {
    expect(
      resolveMarketplaceAuthor('teacher-1', directory([account('teacher-1', ' ', '')])),
    ).toEqual({ status: 'unidentified' });
  });

  it('is unidentified for a blank, null or undefined id', () => {
    for (const id of ['', '   ', null, undefined]) {
      expect(resolveMarketplaceAuthor(id, directory())).toEqual({ status: 'unidentified' });
    }
  });

  it('does not let another failed id hide a resolved one', () => {
    const mixed = directory([account('teacher-1', 'Ana', 'Paz')], [], ['teacher-2']);

    expect(resolveMarketplaceAuthor('teacher-1', mixed)).toEqual({
      status: 'resolved',
      name: 'Ana Paz',
    });
    expect(resolveMarketplaceAuthor('teacher-2', mixed)).toEqual({ status: 'unidentified' });
  });

  it('never returns the raw id as the name', () => {
    const author = resolveMarketplaceAuthor('teacher-1', directory([], ['teacher-1']));

    expect(JSON.stringify(author)).not.toContain('teacher-1');
  });
});

describe('distinctAuthorIds', () => {
  it('keeps each id once, in its first order', () => {
    expect(distinctAuthorIds(['t-2', 't-1', 't-2', 't-3', 't-1'])).toEqual(['t-2', 't-1', 't-3']);
  });

  it('drops blank, null and undefined ids', () => {
    expect(distinctAuthorIds(['t-1', '', '  ', null, undefined, 't-2'])).toEqual(['t-1', 't-2']);
  });

  it('is empty for no ids', () => {
    expect(distinctAuthorIds([])).toEqual([]);
  });
});
