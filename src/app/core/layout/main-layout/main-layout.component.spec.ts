import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NOTIFICATION_EVENT_SOURCE_FACTORY } from '../../../features/notifications/data-access/services/notifications.service';
import { AuthService } from '../../auth/auth.service';
import { provideSpanishI18n } from '../../i18n/i18n-testing';
import { Role } from '../../models/auth.model';
import { TokenStoreService } from '../../services/token-store.service';
import { backofficeNavigation, NAVIGATION_BY_ROLE } from '../navigation/navigation';
import { ChallengeAttemptService } from '../../../features/roadmap/data-access/challenge-attempt/challenge-attempt.service';
import { TermsNoticeSyncService } from '../../../features/auth/data-access/terms-notice-sync.service';
import { MainLayoutComponent } from './main-layout.component';

@Component({ standalone: true, template: '<p>page</p>' })
class PageStub {}

describe('MainLayoutComponent', () => {
  let fixture: ComponentFixture<MainLayoutComponent>;
  let host: HTMLElement;
  let router: Router;
  let logout: ReturnType<typeof vi.fn>;
  let refreshAvatarUrl: ReturnType<typeof vi.fn>;
  let termsCheck: ReturnType<typeof vi.fn>;

  const main = (): HTMLElement => host.querySelector('main#main')!;

  function create(
    role: Role = 'STUDENT',
    avatarUrl: string | null = null,
    terms: { termsNoticePending?: boolean } = {},
  ): void {
    refreshAvatarUrl = vi.fn();
    termsCheck = vi.fn();
    logout = vi.fn((): Observable<void> => of(undefined));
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
            // The shell reads this for the account dots; no pending notice by default.
            termsNoticePending: (): boolean => terms.termsNoticePending ?? false,
          },
        },
        {
          provide: TermsNoticeSyncService,
          useValue: { serverChanges: signal(0), isBusy: (): boolean => false, check: termsCheck },
        },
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

  // TEMP: remove once cached-template integration lands
  it('shows the repo-creating overlay only while a practical attempt is being created', () => {
    const creatingRepo = signal(false);
    TestBed.overrideProvider(ChallengeAttemptService, {
      useValue: { creatingRepo, creatingRepoName: signal('test marti') },
    });
    create();
    expect(host.querySelector('app-repo-creating-overlay')).toBeNull();

    creatingRepo.set(true);
    fixture.detectChanges();
    expect(host.querySelector('app-repo-creating-overlay')).not.toBeNull();
    // Nothing behind the layer can be reached with the keyboard or a screen reader meanwhile.
    expect(host.querySelector('.shell')?.hasAttribute('inert')).toBe(true);
    expect(host.querySelector('a.skip-link')?.hasAttribute('inert')).toBe(true);
    expect(host.querySelector('app-bottom-nav')?.hasAttribute('inert')).toBe(true);

    creatingRepo.set(false);
    fixture.detectChanges();
    expect(host.querySelector('app-repo-creating-overlay')).toBeNull();
    expect(host.querySelector('.shell')?.hasAttribute('inert')).toBe(false);
    expect(host.querySelector('a.skip-link')?.hasAttribute('inert')).toBe(false);
    expect(host.querySelector('app-bottom-nav')?.hasAttribute('inert')).toBe(false);
  });

  // TEMP: remove once cached-template integration lands
  it('gives the focus back to what had it before the overlay appeared', () => {
    const creatingRepo = signal(false);
    TestBed.overrideProvider(ChallengeAttemptService, {
      useValue: { creatingRepo, creatingRepoName: signal(null) },
    });
    create();
    main().focus();
    expect(document.activeElement).toBe(main());

    creatingRepo.set(true);
    fixture.detectChanges();
    main().blur();
    creatingRepo.set(false);
    fixture.detectChanges();
    fixture.detectChanges();

    expect(document.activeElement).toBe(main());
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

  it('asks in the background whether the terms have news, so the dots need no reload', () => {
    vi.useFakeTimers();
    try {
      create();
      // One read when the shell starts, so later changes are told apart from what was already there.
      expect(termsCheck).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(60_000);

      expect(termsCheck).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows no terms banner, and no dot on the account chip when nothing is pending', () => {
    create('STUDENT', null, { termsNoticePending: false });

    expect(host.querySelector('app-terms-notice-banner')).toBeNull();
    expect(host.querySelector('.me-chip app-notice-dot')).toBeNull();
  });

  it('puts a dot on the account chip instead of a banner while a terms notice is pending', () => {
    create('STUDENT', null, { termsNoticePending: true });

    expect(host.querySelector('app-terms-notice-banner')).toBeNull();
    expect(host.querySelector('.me-chip app-notice-dot')).not.toBeNull();
  });
});
