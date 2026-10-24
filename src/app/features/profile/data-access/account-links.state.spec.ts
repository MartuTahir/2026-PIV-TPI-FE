import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { ToastService } from '../../../core/services/toast.service';
import { AccountLinksState } from './account-links.state';
import { ProfileService } from './profile.service';

describe('AccountLinksState', () => {
  function setup(me: Observable<unknown>): {
    state: AccountLinksState;
    warning: ReturnType<typeof vi.fn>;
    read: ReturnType<typeof vi.fn>;
  } {
    const warning = vi.fn();
    const read = vi.fn((_options?: { quiet?: boolean }): Observable<unknown> => me);
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: ToastService, useValue: { warning } },
        { provide: ProfileService, useValue: { me: read } },
      ],
    });
    return { state: TestBed.inject(AccountLinksState), warning, read };
  }

  it('keeps what it had and warns when the profile cannot be read again', () => {
    const { state, warning, read } = setup(throwError(() => new Error('down')));
    state.secondaryEmail.set('old@example.com');

    state.reload();

    expect(state.secondaryEmail()).toBe('old@example.com');
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('Recargá la página'));
    // Its own warning replaces the interceptor's generic toast, so the person does not get two.
    expect(read).toHaveBeenCalledWith({ quiet: true });
  });

  it('reads the links of the account without warning', () => {
    const { state, warning } = setup(
      of({ secondaryEmail: 'b@example.com', secondaryEmailVerified: true, googleLinked: false }),
    );

    state.reload();

    expect(state.secondaryEmail()).toBe('b@example.com');
    expect(state.secondaryVerified()).toBe(true);
    expect(warning).not.toHaveBeenCalled();
  });
});
