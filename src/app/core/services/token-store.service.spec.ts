import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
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

  it('closes its channel when the injector is destroyed, so it ignores later logouts', () => {
    const channel = (service as unknown as { channel: BroadcastChannel | null }).channel;
    if (!channel) return;
    const close = vi.spyOn(channel, 'close');

    TestBed.resetTestingModule();

    expect(close).toHaveBeenCalledTimes(1);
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
