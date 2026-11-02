import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MeResponse } from '../models/auth.model';
import { TokenStoreService } from './token-store.service';

function meFor(overrides: Partial<MeResponse> = {}): MeResponse {
  return {
    id: 'u1',
    firstNames: 'Ada',
    lastNames: 'Lovelace',
    email: 'ada@utn.edu.ar',
    role: 'STUDENT',
    accountStatus: 'ACTIVE',
    mustChangePassword: false,
    firstLogin: false,
    guidedTourCompleted: true,
    emailVerified: true,
    ...overrides,
  };
}

describe('TokenStoreService', () => {
  let service: TokenStoreService;
  let postedMessages: unknown[] = [];

  beforeEach(() => {
    // Specs share the worker's localStorage: start clean so what another spec left behind (the
    // roadmap mock, for instance) is never read as something this service stored.
    localStorage.clear();
    postedMessages = [];
    TestBed.configureTestingModule({
      providers: [provideRouter([]), TokenStoreService],
    });
    service = TestBed.inject(TokenStoreService);

    // Spy on the private channel's postMessage if BroadcastChannel exists
    const channel = (service as unknown as { channel: BroadcastChannel | null }).channel;
    if (channel) {
      vi.spyOn(channel, 'postMessage').mockImplementation((data: unknown) => {
        postedMessages.push(data);
      });
    }
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('broadcasts SESSION_CLEARED when clear() is called with default options', () => {
    service.markSessionEstablished();
    expect(service.isAuthenticated()).toBe(true);

    service.clear();

    expect(service.isAuthenticated()).toBe(false);
    expect(service.claims()).toBeNull();
    const channel = (service as unknown as { channel: BroadcastChannel | null }).channel;
    if (channel) {
      expect(postedMessages).toContain('session-cleared');
    }
  });

  it('does NOT broadcast when clear({ broadcast: false }) is called', () => {
    service.markSessionEstablished();
    expect(service.isAuthenticated()).toBe(true);

    service.clear({ broadcast: false });

    expect(service.isAuthenticated()).toBe(false);
    expect(service.claims()).toBeNull();
    expect(postedMessages).toHaveLength(0);
  });

  it('keeps the same legacy session when another tab broadcasts absent organization fields as null', () => {
    service.setFromMe(meFor());
    const revision = service.scopeRevision();
    const tab = service as unknown as {
      handleRemoteSessionChange(message: {
        userId: string;
        organizationId: string | null;
        organizationSlug: string | null;
      }): void;
    };

    for (let notification = 0; notification < 5; notification++) {
      tab.handleRemoteSessionChange({
        userId: 'u1',
        organizationId: null,
        organizationSlug: null,
      });
      expect(service.isAuthenticated()).toBe(true);
      expect(service.claims()?.sub).toBe('u1');
      expect(service.scopeRevision()).toBe(revision);
    }
  });

  it('keeps an unchanged organization session when another tab announces it', () => {
    service.setFromMe(meFor({ organizationId: 'org-tup', organizationSlug: 'tup' }));
    const revision = service.scopeRevision();
    const tab = service as unknown as {
      handleRemoteSessionChange(message: {
        userId: string;
        organizationId: string | null;
        organizationSlug: string | null;
      }): void;
    };
    tab.handleRemoteSessionChange({
      userId: 'u1',
      organizationId: 'org-tup',
      organizationSlug: 'tup',
    });
    expect(service.isAuthenticated()).toBe(true);
    expect(service.scopeRevision()).toBe(revision);
  });

  it('closes its channel when the injector is destroyed, so it ignores later logouts', () => {
    const channel = (service as unknown as { channel: BroadcastChannel | null }).channel;
    if (!channel) return;
    const close = vi.spyOn(channel, 'close');

    TestBed.resetTestingModule();

    expect(close).toHaveBeenCalledTimes(1);
  });

  describe('session hint', () => {
    const HINT_KEY = 'fu-session-hint';

    beforeEach(() => localStorage.removeItem(HINT_KEY));
    afterEach(() => localStorage.removeItem(HINT_KEY));

    it('is unknown on a browser with no recorded answer', () => {
      expect(service.sessionHint()).toBe('unknown');
    });

    it('is signed-in when the session is established', () => {
      service.markSessionEstablished();

      expect(service.sessionHint()).toBe('signed-in');
    });

    it('is signed-in when the claims come from /me', () => {
      service.setFromMe(meFor());

      expect(service.sessionHint()).toBe('signed-in');
    });

    it('is signed-out when the session is cleared, with or without broadcast', () => {
      service.markSessionEstablished();
      service.clear();
      expect(service.sessionHint()).toBe('signed-out');

      service.markSessionEstablished();
      service.clear({ broadcast: false });
      expect(service.sessionHint()).toBe('signed-out');
    });

    it('keeps the previous answer when clear() is asked to keep the hint', () => {
      service.markSessionEstablished();

      service.clear({ broadcast: false, keepHint: true });

      expect(service.isAuthenticated()).toBe(false);
      expect(service.sessionHint()).toBe('signed-in');
    });

    it('is signed-out after rememberSignedOut()', () => {
      service.rememberSignedOut();

      expect(service.sessionHint()).toBe('signed-out');
    });

    it('is signed-out when another tab signs out', () => {
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      service.markSessionEstablished();

      (service as unknown as { clearRemote(): void }).clearRemote();

      expect(service.sessionHint()).toBe('signed-out');
    });

    it('stores a plain flag under the fixed key, never a token or a role', () => {
      const writes = vi.spyOn(Storage.prototype, 'setItem');

      service.setFromMe(meFor({ role: 'ADMIN' }));

      expect(localStorage.getItem(HINT_KEY)).toBe('1');
      // Other features may already have stored data; verify every write made by this service.
      expect(writes.mock.calls).toEqual([[HINT_KEY, '1']]);
    });

    it('is unknown, so the boot asks the server, when the storage is blocked', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked');
      });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('blocked');
      });

      expect(() => service.markSessionEstablished()).not.toThrow();
      expect(service.sessionHint()).toBe('unknown');
    });
  });

  describe('claimsFromMe() terms fields', () => {
    it('maps a pending, newer and enforced terms version from /me', () => {
      service.setFromMe(
        meFor({
          termsReacceptanceRequired: true,
          newerTermsAvailable: true,
          currentTermsEnforcementDate: '2026-01-01T00:00:00Z',
        }),
      );

      expect(service.termsReacceptanceRequired()).toBe(true);
      expect(service.newerTermsAvailable()).toBe(true);
      expect(service.termsEnforcementDate()).toBe('2026-01-01T00:00:00Z');
    });

    it('requires the terms of an account that never accepted any version', () => {
      service.setFromMe(
        meFor({
          termsVersion: null,
          currentTermsVersion: 'v1.0.0',
          termsReacceptanceRequired: false,
        }),
      );

      expect(service.termsReacceptanceRequired()).toBe(true);
    });

    it('does not trap an account with no accepted version when the platform has no active one', () => {
      service.setFromMe(meFor({ termsVersion: null, termsReacceptanceRequired: false }));

      expect(service.termsReacceptanceRequired()).toBe(false);
    });

    it('does not require the terms of an account that already accepted a version', () => {
      service.setFromMe(meFor({ termsVersion: 'v1.0.0', termsReacceptanceRequired: false }));

      expect(service.termsReacceptanceRequired()).toBe(false);
    });

    it('defaults to no pending terms when /me omits the fields', () => {
      service.setFromMe(meFor());

      expect(service.termsReacceptanceRequired()).toBe(false);
      expect(service.newerTermsAvailable()).toBe(false);
      expect(service.termsEnforcementDate()).toBeNull();
    });

    it('reports no pending terms before any session is established', () => {
      expect(service.termsReacceptanceRequired()).toBe(false);
      expect(service.newerTermsAvailable()).toBe(false);
      expect(service.termsEnforcementDate()).toBeNull();
    });
  });

  describe('organization session fields', () => {
    it('maps the organization identity from /me into memory', () => {
      service.setFromMe(meFor({ organizationId: 'org-tup', organizationSlug: 'tup' }));

      expect(service.organizationId()).toBe('org-tup');
      expect(service.organizationSlug()).toBe('tup');
    });

    it('remembers the slug after clear(), and forgets it when a platform session starts', () => {
      service.setFromMe(meFor({ organizationId: 'org-tup', organizationSlug: 'tup' }));
      service.clear({ broadcast: false });

      expect(service.organizationSlug()).toBeNull();
      expect(service.rememberedOrganizationSlug()).toBe('tup');

      service.setFromMe(meFor({ organizationId: null, organizationSlug: null }));

      expect(service.rememberedOrganizationSlug()).toBeNull();
    });
  });

  describe('gitLinkRequired', () => {
    it('follows /me and defaults to required when absent or before a session', () => {
      expect(service.gitLinkRequired()).toBe(true);
      service.setFromMe(meFor());
      expect(service.gitLinkRequired()).toBe(true);
      service.setFromMe(meFor({ gitLinkRequired: false }));
      expect(service.gitLinkRequired()).toBe(false);
    });
  });
});
