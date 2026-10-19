import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../core/auth/auth.service';
import { MeResponse } from '../../../core/models/auth.model';
import { TokenStoreService } from '../../../core/services/token-store.service';
import { TermsNoticeSyncService } from './terms-notice-sync.service';

describe('TermsNoticeSyncService', () => {
  let me: ReturnType<typeof vi.fn<() => Observable<Partial<MeResponse>>>>;
  let patchClaims: ReturnType<typeof vi.fn>;
  let claim: boolean;
  let service: TermsNoticeSyncService;

  beforeEach(() => {
    claim = false;
    me = vi.fn(() => of({ newerTermsAvailable: false }));
    patchClaims = vi.fn((partial: { newerTermsAvailable: boolean }) => {
      claim = partial.newerTermsAvailable;
    });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { me } },
        { provide: TokenStoreService, useValue: { newerTermsAvailable: () => claim, patchClaims } },
      ],
    });
    service = TestBed.inject(TermsNoticeSyncService);
  });

  it('raises the flag, and reports the change, when the server now has news', () => {
    me.mockReturnValue(of({ newerTermsAvailable: true }));

    service.check();

    expect(patchClaims).toHaveBeenCalledWith({ newerTermsAvailable: true });
    expect(service.serverChanges()).toBe(1);
  });

  it('lowers the flag when the news is gone (for example the admin cancelled it)', () => {
    claim = true;
    me.mockReturnValue(of({ newerTermsAvailable: false }));

    service.check();

    expect(patchClaims).toHaveBeenCalledWith({ newerTermsAvailable: false });
    expect(service.serverChanges()).toBe(1);
  });

  it('does nothing when the server agrees with the local flag', () => {
    service.check();

    expect(patchClaims).not.toHaveBeenCalled();
    expect(service.serverChanges()).toBe(0);
  });

  it('treats a missing flag as no news', () => {
    me.mockReturnValue(of({}));

    service.check();

    expect(patchClaims).not.toHaveBeenCalled();
  });

  it('keeps the flag when the read fails, and tries again on the next tick', () => {
    me.mockReturnValueOnce(throwError(() => new Error('down')));
    service.check();
    expect(patchClaims).not.toHaveBeenCalled();

    me.mockReturnValue(of({ newerTermsAvailable: true }));
    service.check();

    expect(patchClaims).toHaveBeenCalledTimes(1);
  });

  it('skips a tick while the previous read is still running', () => {
    const pending = new Subject<Partial<MeResponse>>();
    me.mockReturnValue(pending);

    service.check();
    service.check();

    expect(me).toHaveBeenCalledTimes(1);
    expect(service.isBusy()).toBe(true);

    pending.next({ newerTermsAvailable: false });
    expect(service.isBusy()).toBe(false);
  });
});
