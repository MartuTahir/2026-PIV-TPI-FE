import { HttpResourceRef, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TermsService } from '../../../features/auth/data-access/terms.service';
import { NOTIFICATION_EVENT_SOURCE_FACTORY } from '../../../features/notifications/data-access/services/notifications.service';
import { AuthService } from '../../auth/auth.service';
import { provideSpanishI18n } from '../../i18n/i18n-testing';
import { Role, TermsOfServiceDocument } from '../../models/auth.model';
import { TokenStoreService } from '../../services/token-store.service';
import { backofficeNavigation, NAVIGATION_BY_ROLE } from '../navigation/navigation';
import { MainLayoutComponent } from './main-layout.component';

const TERMS_DOC: TermsOfServiceDocument = {
  versionCode: 'v4',
  effectiveFrom: '2026-01-01T00:00:00Z',
  enforcementDate: null,
  changeSummary: 'Resumen de la v4.',
  sections: { STUDENT: '', PROFESSOR: '', GESTOR: '', ADMIN: '' },
  upcoming: null,
};

function fakeTermsService(doc: TermsOfServiceDocument | undefined): TermsService {
  const resource = {
    value: (): TermsOfServiceDocument | undefined => doc,
    isLoading: (): boolean => false,
    error: (): unknown => undefined,
  };
  return {
    currentTermsResource: (): HttpResourceRef<TermsOfServiceDocument | undefined> =>
      resource as unknown as HttpResourceRef<TermsOfServiceDocument | undefined>,
    dismissTermsNotice: vi.fn(() => of(undefined)),
    acceptTerms: vi.fn(() => of(undefined)),
  } as unknown as TermsService;
}

@Component({ standalone: true, template: '<p>page</p>' })
class PageStub {}

describe('MainLayoutComponent', () => {
  let fixture: ComponentFixture<MainLayoutComponent>;
  let host: HTMLElement;
  let router: Router;
  let logout: ReturnType<typeof vi.fn>;
  let refreshAvatarUrl: ReturnType<typeof vi.fn>;
  let patchClaims: ReturnType<typeof vi.fn>;

  const main = (): HTMLElement => host.querySelector('main#main')!;

  function create(
    role: Role = 'STUDENT',
    avatarUrl: string | null = null,
    terms: {
      newerTermsAvailable?: boolean;
      reacceptanceRequired?: boolean;
      service?: TermsService;
    } = {},
  ): void {
    refreshAvatarUrl = vi.fn();
    logout = vi.fn((): Observable<void> => of(undefined));
    patchClaims = vi.fn();
    TestBed.configureTestingModule({
      imports: [MainLayoutComponent],
      providers: [
        provideRouter([
          { path: 'one', component: PageStub },
          { path: 'two', component: PageStub },
          { path: 'login', component: PageStub },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideSpanishI18n(),
        {
          // The bell in the top bar opens an SSE stream on creation; jsdom has no EventSource.
          provide: NOTIFICATION_EVENT_SOURCE_FACTORY,
          useValue: (): EventSource =>
            ({
              addEventListener: (): void => undefined,
              close: (): void => undefined,
            }) as unknown as EventSource,
        },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ firstName: 'Ana', lastName: 'Perez', role, avatarUrl }),
            logout,
            refreshAvatarUrl,
          },
        },
        {
          provide: TokenStoreService,
          useValue: {
            roles: signal<Role[]>([role]),
            userId: signal('user-1'),
            hasAnyRole: (allowed: Role[]): boolean => allowed.includes(role),
            isAdmin: (): boolean => role === 'ADMIN',
            // The terms notice banner reads these; no newer version by default in these specs.
            newerTermsAvailable: (): boolean => terms.newerTermsAvailable ?? false,
            termsReacceptanceRequired: (): boolean => terms.reacceptanceRequired ?? false,
            patchClaims,
          },
        },
        { provide: TermsService, useValue: terms.service ?? fakeTermsService(undefined) },
      ],
    });
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(MainLayoutComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  it('offers a skip link that moves the focus to the main content', () => {
    create();
    const link = host.querySelector<HTMLAnchorElement>('a.skip-link');

    expect(link?.getAttribute('href')).toBe('#main');
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    link?.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(main());
  });

  it('describes the panel separator with its keyboard help instead of a native title', () => {
    create();
    const separator = host.querySelector<HTMLElement>('[role="separator"]');
    const helpId = separator?.getAttribute('aria-describedby') ?? '';

    expect(separator?.hasAttribute('title')).toBe(false);
    expect(host.querySelector(`#${helpId}`)?.textContent).toContain('flechas izquierda y derecha');
  });

  it('makes the main content programmatically focusable only', () => {
    create();

    expect(main().getAttribute('tabindex')).toBe('-1');
  });

  it('leaves the focus alone on the first navigation and moves it on the next ones', async () => {
    create();

    await router.navigateByUrl('/one');
    fixture.detectChanges();
    expect(document.activeElement).not.toBe(main());

    await router.navigateByUrl('/two');
    fixture.detectChanges();
    expect(document.activeElement).toBe(main());
  });

  it('builds the navigation of the primary role of the user', () => {
    create('PROFESSOR');

    const links = Array.from(host.querySelectorAll('app-bottom-nav a.item')).map(link =>
      link.getAttribute('href'),
    );
    expect(links).toEqual(NAVIGATION_BY_ROLE.PROFESSOR.primary.map(item => item.path));
  });

  it('gives a GESTOR only the Backoffice groups they may open', () => {
    create('GESTOR');

    const links = Array.from(host.querySelectorAll('app-bottom-nav a.item')).map(link =>
      link.getAttribute('href'),
    );
    expect(links).toEqual(['/admin', '/admin/users']);
  });

  it('gives an ADMIN the overview and every Backoffice group', () => {
    create('ADMIN');

    const links = Array.from(host.querySelectorAll('app-bottom-nav a.item')).map(link =>
      link.getAttribute('href'),
    );
    expect(links).toEqual(backofficeNavigation(() => true).primary.map(item => item.path));
  });

  it('shows the photo of the user and asks for a fresh url when it stops loading', () => {
    create('STUDENT', 'https://files.example/ana.png');
    const photo = host.querySelector('app-topbar img.me-photo');
    expect(photo?.getAttribute('src')).toBe('https://files.example/ana.png');

    photo!.dispatchEvent(new Event('error'));

    expect(refreshAvatarUrl).toHaveBeenCalledTimes(1);
  });

  it('signs out and goes to the login page', () => {
    create();
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    (fixture.componentInstance as unknown as { signOut(): void }).signOut();

    expect(logout).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/login');
  });

  it('hides the terms notice banner when there is no newer version', () => {
    create('STUDENT', null, { newerTermsAvailable: false });

    expect(host.querySelector('app-terms-notice-banner generic-callout')).toBeFalsy();
  });

  it('shows the terms notice banner and dismisses it through the shared TermsService', () => {
    const service = fakeTermsService(TERMS_DOC);
    create('STUDENT', null, { newerTermsAvailable: true, service });

    const callout = host.querySelector('app-terms-notice-banner generic-callout');
    expect(callout).toBeTruthy();

    (fixture.componentInstance as unknown as { dismissTermsNotice(): void }).dismissTermsNotice();

    expect(service.dismissTermsNotice).toHaveBeenCalledTimes(1);
    expect(patchClaims).toHaveBeenCalledWith({ newerTermsAvailable: false });
  });

  it('accepts the resolved version now and clears both claims', () => {
    const service = fakeTermsService(TERMS_DOC);
    create('STUDENT', null, { newerTermsAvailable: true, service });

    (
      fixture.componentInstance as unknown as { acceptTermsNoticeNow(): void }
    ).acceptTermsNoticeNow();

    expect(service.acceptTerms).toHaveBeenCalledWith('v4');
    expect(patchClaims).toHaveBeenCalledWith({
      newerTermsAvailable: false,
      termsReacceptanceRequired: false,
    });
  });

  it('leaves the claim untouched when dismissing the notice fails', () => {
    const service = fakeTermsService(TERMS_DOC);
    (service.dismissTermsNotice as ReturnType<typeof vi.fn>).mockReturnValue(
      throwError(() => new Error('down')),
    );
    create('STUDENT', null, { newerTermsAvailable: true, service });

    (fixture.componentInstance as unknown as { dismissTermsNotice(): void }).dismissTermsNotice();

    expect(patchClaims).not.toHaveBeenCalled();
  });
});
