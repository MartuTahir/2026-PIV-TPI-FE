import { HttpErrorResponse } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n, spanishSubset } from '../../../core/i18n/i18n-testing';
import { MiniProfile } from '../../../core/models/mini-profile.model';
import { ApiError } from '../../../core/models/problem-details.model';
import { MiniProfileService } from '../../../core/services/mini-profile.service';
import { UserMiniProfileComponent } from './user-mini-profile.component';

const CARD: MiniProfile = {
  id: 'u-1',
  publicRef: 'Kq3VnX8mTz2LwYb5RcDeFg',
  firstNames: 'Ana',
  lastNames: 'Torres',
  githubUsername: 'anat',
  avatarUrl: null,
  bannerUrl: null,
  description: 'Me gusta el backend',
};

@Component({
  imports: [UserMiniProfileComponent],
  template: `
    <app-user-mini-profile userId="u-1" name="Ana Torres">
      <span class="visible-name">Ana Torres</span>
    </app-user-mini-profile>
  `,
})
class Host {}

@Component({
  imports: [UserMiniProfileComponent],
  template: `
    <app-user-mini-profile [userId]="userId()" name="Ana Torres">
      <span class="visible-name">Ana Torres</span>
    </app-user-mini-profile>
  `,
})
class ChangingHost {
  readonly userId = signal('u-1');
}

class MiniProfileServiceStub {
  requested: string[] = [];
  response = new Subject<MiniProfile>();

  get(id: string): Observable<MiniProfile> {
    this.requested.push(id);
    return this.response;
  }
}

describe('UserMiniProfileComponent', () => {
  let fixture: ComponentFixture<Host>;
  let service: MiniProfileServiceStub;

  const trigger = (): HTMLButtonElement =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.tpi-popover-trigger',
    )!;
  const panelText = (): string => document.body.querySelector('[role="dialog"]')?.textContent ?? '';

  const open = async (): Promise<void> => {
    trigger().click();
    fixture.detectChanges();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    service = new MiniProfileServiceStub();
    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [
        provideRouter([]),
        provideFakeI18n(spanishSubset('userMiniProfile')),
        { provide: MiniProfileService, useValue: service },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('names the trigger after the person and shows the projected content', () => {
    expect(trigger().getAttribute('aria-label')).toBe('Ver mini perfil de Ana Torres');
    expect(trigger().querySelector('.visible-name')?.textContent).toBe('Ana Torres');
  });

  it('does not read the card until it opens', () => {
    expect(service.requested).toEqual([]);
  });

  it('reads the card of the account when it opens and shows it', async () => {
    await open();
    expect(service.requested).toEqual(['u-1']);

    service.response.next(CARD);
    fixture.detectChanges();

    expect(panelText()).toContain('Ana Torres');
    expect(panelText()).toContain('@anat');
    expect(panelText()).toContain('Me gusta el backend');
    const link = document.body.querySelector<HTMLAnchorElement>('[role="dialog"] a')!;
    expect(link.getAttribute('href')).toBe('/profile/public/Kq3VnX8mTz2LwYb5RcDeFg');
    expect(link.getAttribute('href')).not.toContain('u-1');
  });

  it('links with the id while the service does not send a reference', async () => {
    await open();
    service.response.next({ ...CARD, publicRef: undefined });
    fixture.detectChanges();

    const link = document.body.querySelector<HTMLAnchorElement>('[role="dialog"] a')!;
    expect(link.getAttribute('href')).toBe('/profile/public/u-1');
  });

  describe('profile details', () => {
    const DETAILED: MiniProfile = {
      ...CARD,
      country: 'AR',
      city: 'Córdoba',
      timeZone: 'America/Argentina/Cordoba',
      workplace: 'Techforb',
      socialLinks: [
        'https://www.linkedin.com/in/ana-torres',
        'https://github.com/anat',
        'https://anatorres.dev/',
      ],
    };

    const links = (): HTMLAnchorElement[] =>
      Array.from(document.body.querySelectorAll<HTMLAnchorElement>('.socials a'));

    it('shows where the person is, their local time and their workplace', async () => {
      await open();
      service.response.next(DETAILED);
      fixture.detectChanges();

      expect(panelText()).toContain('Córdoba, Argentina');
      expect(panelText()).toContain('ahora son las');
      expect(panelText()).toContain('Techforb');
    });

    it('shows one link per saved address, each naming the network and opening in a new tab', async () => {
      await open();
      service.response.next(DETAILED);
      fixture.detectChanges();

      expect(links().map(link => link.getAttribute('href'))).toEqual([
        'https://www.linkedin.com/in/ana-torres',
        'https://github.com/anat',
        'https://anatorres.dev/',
      ]);
      expect(links().map(link => link.getAttribute('aria-label'))).toEqual([
        'LinkedIn de Ana Torres (se abre en una pestaña nueva)',
        'GitHub de Ana Torres (se abre en una pestaña nueva)',
        'Sitio web de Ana Torres (se abre en una pestaña nueva)',
      ]);
      for (const link of links()) {
        expect(link.getAttribute('target')).toBe('_blank');
        expect(link.getAttribute('rel')).toBe('noopener noreferrer');
      }
    });

    it('shows only the time when the person set a time zone but no place', async () => {
      await open();
      service.response.next({ ...CARD, timeZone: 'America/Argentina/Cordoba' });
      fixture.detectChanges();

      expect(panelText()).toContain('ahora son las');
      expect(panelText()).not.toContain('·');
    });

    it('leaves out everything the person did not fill in', async () => {
      await open();
      service.response.next({ ...CARD, city: '  ', workplace: '', socialLinks: [] });
      fixture.detectChanges();

      expect(document.body.querySelector('.facts')).toBeNull();
      expect(document.body.querySelector('.socials')).toBeNull();
      expect(panelText()).not.toContain('Sin especificar');
    });

    it('does not draw a link for an address that is not http(s)', async () => {
      await open();
      service.response.next({
        ...CARD,
        socialLinks: ['javascript:alert(1)', 'https://github.com/anat'],
      });
      fixture.detectChanges();

      expect(links().map(link => link.getAttribute('href'))).toEqual(['https://github.com/anat']);
    });

    it('draws an address once when the service sends it twice', async () => {
      await open();
      service.response.next({
        ...CARD,
        socialLinks: [
          'https://www.linkedin.com/in/ana-torres',
          'https://github.com/anat',
          'https://www.linkedin.com/in/ana-torres',
        ],
      });
      fixture.detectChanges();

      expect(links().map(link => link.getAttribute('href'))).toEqual([
        'https://www.linkedin.com/in/ana-torres',
        'https://github.com/anat',
      ]);
    });

    describe('local time', () => {
      const CORDOBA: MiniProfile = { ...CARD, timeZone: 'America/Argentina/Cordoba' };

      beforeEach(() => {
        // Only the clock is faked: promises and the popover's own timers stay real.
        vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
        vi.setSystemTime(new Date('2026-10-20T13:59:00Z')); // 10:59 in Córdoba
      });

      afterEach(() => vi.useRealTimers());

      it('keeps the time moving while the card stays open', async () => {
        await open();
        service.response.next(CORDOBA);
        fixture.detectChanges();
        expect(panelText()).toContain('10:59');

        // The next tick lands at 14:05Z, which is 11:05 in Córdoba.
        vi.setSystemTime(new Date('2026-10-20T14:04:00Z'));
        vi.advanceTimersByTime(60_000);
        fixture.detectChanges();

        expect(panelText()).toContain('11:05');
        expect(panelText()).not.toContain('10:59');
      });

      it('stops the clock when the card closes', async () => {
        await open();
        service.response.next(CORDOBA);
        fixture.detectChanges();
        expect(vi.getTimerCount()).toBe(1);

        trigger().click();
        fixture.detectChanges();
        await fixture.whenStable();

        expect(vi.getTimerCount()).toBe(0);
      });
    });
  });

  it('says the person is unavailable when the account answers 404', async () => {
    await open();
    service.response.error(new HttpErrorResponse({ status: 404 }));
    fixture.detectChanges();

    expect(panelText()).toContain(
      'No encontramos este perfil. Puede que la cuenta ya no esté disponible.',
    );
  });

  it('says the person is unavailable when the interceptor turns the 404 into an ApiError', async () => {
    await open();
    service.response.error(
      new ApiError(
        {
          type: 'https://tpi.utn.frc/errors/route-not-found',
          title: 'Route not found',
          status: 404,
          detail: 'The requested route does not exist.',
          instance: '/api/users/profile/u-1/mini',
          requestId: 'r-1',
        },
        null,
      ),
    );
    fixture.detectChanges();

    expect(panelText()).toContain(
      'No encontramos este perfil. Puede que la cuenta ya no esté disponible.',
    );
  });

  it('offers a retry when the card cannot be loaded', async () => {
    await open();
    service.response.error(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();
    expect(panelText()).toContain('No pudimos cargar el perfil.');

    service.response = new Subject<MiniProfile>();
    document.body.querySelector<HTMLButtonElement>('[role="dialog"] button')!.click();
    fixture.detectChanges();

    expect(service.requested).toEqual(['u-1', 'u-1']);
  });

  describe('when the same component is pointed at another person', () => {
    let changing: ComponentFixture<ChangingHost>;

    beforeEach(() => {
      fixture.destroy();
      changing = TestBed.createComponent(ChangingHost);
      changing.detectChanges();
    });

    afterEach(() => changing.destroy());

    const openChanging = async (): Promise<void> => {
      (changing.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('.tpi-popover-trigger')!
        .click();
      changing.detectChanges();
      await changing.whenStable();
    };

    it('drops the previous card and reads the new person while it is open', async () => {
      await openChanging();
      service.response.next(CARD);
      changing.detectChanges();
      expect(panelText()).toContain('Ana Torres');

      service.response = new Subject<MiniProfile>();
      changing.componentInstance.userId.set('u-2');
      changing.detectChanges();

      expect(service.requested).toEqual(['u-1', 'u-2']);
      expect(panelText()).not.toContain('Me gusta el backend');
    });

    it('does not read anyone until the card opens', () => {
      changing.componentInstance.userId.set('u-2');
      changing.detectChanges();

      expect(service.requested).toEqual([]);
    });
  });
});
