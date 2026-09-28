import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenStoreService } from './token-store.service';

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
});
