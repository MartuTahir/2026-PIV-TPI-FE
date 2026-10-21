import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppearanceService } from '@2026-p4-fe/ui';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { API } from '../config/api.config';
import { SKIP_ERROR_TOAST } from '../interceptors/auth.interceptor';
import { MeResponse, Role } from '../models/auth.model';
import { OrganizationScopedStorageService } from '../organization/organization-scoped-storage.service';
import { UserCapabilitiesService } from '../services/user-capabilities.service';
import { AuthService } from './auth.service';

const APPEARANCE_KEY = 'generic-ui-appearance';

function meFor(role: Role): MeResponse {
  return {
    id: '1',
    firstNames: 'Ana',
    lastNames: 'Pérez',
    email: 'ana@example.com',
    role,
  } as MeResponse;
}

describe('AuthService role appearance', () => {
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-appearance');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: UserCapabilitiesService,
          useValue: {
            sessionEstablished: (): void => undefined,
            clearSession: (): void => undefined,
          },
        },
        {
          provide: OrganizationScopedStorageService,
          useValue: { clearCurrentAccount: (): void => undefined },
        },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  /** Loads the current user the way startup does, which stores it and applies the role default. */
  function loadUser(role: Role): void {
    TestBed.inject(AuthService)
      .restoreSession()
      .subscribe({ error: () => undefined });
    httpMock.expectOne(API.me).flush(meFor(role));
  }

  it('starts staff in the sober appearance without persisting the default', () => {
    loadUser('PROFESSOR');

    expect(TestBed.inject(AppearanceService).appearance()).toBe('sober');
    expect(document.documentElement.getAttribute('data-appearance')).toBe('sober');
    expect(localStorage.getItem(APPEARANCE_KEY)).toBeNull();
  });

  it('starts students in the arcade appearance, even after staff used the app on the same browser', () => {
    loadUser('ADMIN');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: UserCapabilitiesService,
          useValue: {
            sessionEstablished: (): void => undefined,
            clearSession: (): void => undefined,
          },
        },
        {
          provide: OrganizationScopedStorageService,
          useValue: { clearCurrentAccount: (): void => undefined },
        },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);

    loadUser('STUDENT');

    expect(TestBed.inject(AppearanceService).appearance()).toBe('arcade');
    expect(localStorage.getItem(APPEARANCE_KEY)).toBeNull();
  });

  it('keeps an appearance the user picked explicitly', () => {
    localStorage.setItem(APPEARANCE_KEY, 'arcade');
    loadUser('GESTOR');

    expect(TestBed.inject(AppearanceService).appearance()).toBe('arcade');
    expect(localStorage.getItem(APPEARANCE_KEY)).toBe('arcade');
  });
});

describe('AuthService profile photo', () => {
  let httpMock: HttpTestingController;
  let auth: AuthService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: UserCapabilitiesService,
          useValue: {
            sessionEstablished: (): void => undefined,
            clearSession: (): void => undefined,
          },
        },
        {
          provide: OrganizationScopedStorageService,
          useValue: { clearCurrentAccount: (): void => undefined },
        },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    auth.restoreSession().subscribe({ error: () => undefined });
    httpMock
      .expectOne(API.me)
      .flush({ ...meFor('STUDENT'), avatarUrl: 'https://files.example/ana-1.png' });
  });

  afterEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('keeps the photo url of the account in the session', () => {
    expect(auth.currentUser()?.avatarUrl).toBe('https://files.example/ana-1.png');
  });

  it('follows the photo the profile sets or removes', () => {
    auth.setAvatarUrl('https://files.example/ana-2.png');
    expect(auth.currentUser()?.avatarUrl).toBe('https://files.example/ana-2.png');

    auth.setAvatarUrl(null);
    expect(auth.currentUser()?.avatarUrl).toBeNull();
  });

  it('fetches a fresh url when the signed one expired', () => {
    auth.refreshAvatarUrl();
    httpMock
      .expectOne(API.me)
      .flush({ ...meFor('STUDENT'), avatarUrl: 'https://files.example/ana-fresh.png' });

    expect(auth.currentUser()?.avatarUrl).toBe('https://files.example/ana-fresh.png');
  });

  it('ignores a refresh that answers after the photo was removed', () => {
    auth.refreshAvatarUrl();
    auth.setAvatarUrl(null);
    httpMock
      .expectOne(API.me)
      .flush({ ...meFor('STUDENT'), avatarUrl: 'https://files.example/ana-1.png' });

    expect(auth.currentUser()?.avatarUrl).toBeNull();
  });

  it('keeps the current url when the refresh fails', () => {
    auth.refreshAvatarUrl();
    httpMock.expectOne(API.me).flush(null, { status: 500, statusText: 'Server Error' });

    expect(auth.currentUser()?.avatarUrl).toBe('https://files.example/ana-1.png');
  });
});

describe('AuthService.me', () => {
  let httpMock: HttpTestingController;
  let auth: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('shows errors as usual by default', () => {
    auth.me().subscribe({ error: () => undefined });

    expect(httpMock.expectOne(API.me).request.context.get(SKIP_ERROR_TOAST)).toBe(false);
  });

  it('asks the interceptor for no error toast on a silent background read', () => {
    auth.me({ silent: true }).subscribe({ error: () => undefined });

    expect(httpMock.expectOne(API.me).request.context.get(SKIP_ERROR_TOAST)).toBe(true);
  });
});
