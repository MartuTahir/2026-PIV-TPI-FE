import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { Observable, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../../core/http/http-generic.service';
import {
  DiscordUserOAuthResponse,
  TelegramBindCodeResponse,
  UpdatePersonalPreferencesRequest,
  UserExternalAccountView,
} from '../models/personal-preferences.model';
import { PersonalPreferencesService } from './personal-preferences.service';

const ACCOUNT: UserExternalAccountView = {
  userId: 'user-1',
  telegramLinked: true,
  telegramChatIdMasked: '***123',
  discordLinked: true,
  availableCategories: ['GRADES', 'CHALLENGES'],
  telegramCategories: ['GRADES'],
  discordCategories: ['CHALLENGES'],
  linkedAt: '2026-10-18T10:00:00Z',
  updatedAt: '2026-10-18T10:00:00Z',
};

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];
  lastGetEndpoint = '';
  lastPutEndpoint = '';
  lastPutBody: unknown;
  lastPostEndpoint = '';
  lastDeleteEndpoint = '';
  lastOptions: RequestOptions | undefined;

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.lastGetEndpoint = endpoint;
    this.lastOptions = options;
    return of(ACCOUNT as unknown as T);
  }

  put<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.lastPutEndpoint = endpoint;
    this.lastPutBody = body;
    this.lastOptions = options;
    return of({ ...ACCOUNT, telegramCategories: ['GRADES', 'CHALLENGES'] } as unknown as T);
  }

  post<T>(endpoint: string, _body: unknown, options?: RequestOptions): Observable<T> {
    this.lastPostEndpoint = endpoint;
    this.lastOptions = options;
    if (endpoint.endsWith('/discord/oauth')) {
      return of({
        authorizeUrl: 'https://discord.com/oauth2/authorize?state=u1',
        expiresAt: '2026-10-18T12:00:00Z',
      } as unknown as T);
    }
    return of({
      deepLink: 'https://t.me/UTN2026Bot?start=PERSONAL-1',
      expiresAt: '2026-10-18T12:00:00Z',
    } as unknown as T);
  }

  delete<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.lastDeleteEndpoint = endpoint;
    this.lastOptions = options;
    return of(undefined as unknown as T);
  }
}

describe('PersonalPreferencesService', () => {
  let service: PersonalPreferencesService;
  let httpStub: HttpGenericServiceStub;

  beforeEach(() => {
    httpStub = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [PersonalPreferencesService, { provide: HttpGenericService, useValue: httpStub }],
    });
    service = TestBed.inject(PersonalPreferencesService);
  });

  it('fetches personal external account settings with GET', () => {
    let result: UserExternalAccountView | undefined;
    service.getPreferences().subscribe(response => {
      result = response;
    });

    expect(httpStub.lastGetEndpoint).toBe('/notifications/users/me/external-account');
    expect(result?.telegramLinked).toBe(true);
  });

  it('creates a preferences resource without skipping case conversion', () => {
    service.createPreferencesResource();
    const req = httpStub.capturedRequestFns[0]();

    expect(req).toBe('/notifications/users/me/external-account');
  });

  it('requests Telegram 1:1 bind code with POST', () => {
    let code: TelegramBindCodeResponse | undefined;
    service.generateTelegramBindCode().subscribe(response => {
      code = response;
    });

    expect(httpStub.lastPostEndpoint).toBe(
      '/notifications/users/me/external-account/telegram/bind-code',
    );
    expect(code?.deepLink).toBe('https://t.me/UTN2026Bot?start=PERSONAL-1');
  });

  it('issues Discord OAuth and confirms the identify callback', () => {
    let oauth: DiscordUserOAuthResponse | undefined;
    service.issueDiscordOAuth().subscribe(response => {
      oauth = response;
    });
    expect(httpStub.lastPostEndpoint).toBe(
      '/notifications/users/me/external-account/discord/oauth',
    );
    expect(oauth?.authorizeUrl).toContain('discord.com/oauth2');

    service.confirmDiscordOAuth({ state: 'u1', code: 'auth' }).subscribe();
    expect(httpStub.lastPutEndpoint).toBe(
      '/notifications/users/me/external-account/discord/callback',
    );
    expect(httpStub.lastPutBody).toEqual({ state: 'u1', code: 'auth' });
  });

  it('updates personal preferences with PUT', () => {
    const payload: UpdatePersonalPreferencesRequest = {
      telegramCategories: ['GRADES', 'CHALLENGES'],
    };
    let updated: UserExternalAccountView | undefined;
    service.updatePreferences(payload).subscribe(response => {
      updated = response;
    });

    expect(httpStub.lastPutEndpoint).toBe('/notifications/users/me/external-account/preferences');
    expect(httpStub.lastPutBody).toEqual(payload);
    expect(updated?.telegramCategories).toEqual(['GRADES', 'CHALLENGES']);
  });

  it('unlinks Telegram and Discord with DELETE', () => {
    service.unlinkTelegram().subscribe();
    expect(httpStub.lastDeleteEndpoint).toBe('/notifications/users/me/external-account/telegram');
    service.unlinkDiscord().subscribe();
    expect(httpStub.lastDeleteEndpoint).toBe('/notifications/users/me/external-account/discord');
  });
});
