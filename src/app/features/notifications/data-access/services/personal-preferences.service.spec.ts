import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { Observable, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../../core/http/http-generic.service';
import { SKIP_CASE_CONVERSION } from '../../../../core/interceptors/case-converter.interceptor';
import {
  TelegramBindCodeResponse,
  UpdatePersonalPreferencesRequest,
  UserExternalAccountView,
} from '../models/personal-preferences.model';
import { PersonalPreferencesService } from './personal-preferences.service';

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
    return of({
      user_id: 'user-1',
      telegram_linked: true,
      telegram_chat_id_masked: '***123',
      discord_linked: true,
      discord_webhook_url_masked: 'https://discord.com/api/webhooks/***',
      available_categories: ['GRADES', 'CHALLENGES'],
      telegram_categories: ['GRADES'],
      discord_categories: ['CHALLENGES'],
      linked_at: '2026-10-18T10:00:00Z',
      updated_at: '2026-10-18T10:00:00Z',
    } as unknown as T);
  }

  put<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.lastPutEndpoint = endpoint;
    this.lastPutBody = body;
    this.lastOptions = options;
    return of({
      user_id: 'user-1',
      telegram_linked: true,
      telegram_chat_id_masked: '***123',
      discord_linked: false,
      discord_webhook_url_masked: null,
      available_categories: ['GRADES', 'CHALLENGES'],
      telegram_categories: ['GRADES', 'CHALLENGES'],
      discord_categories: [],
      linked_at: '2026-10-18T10:00:00Z',
      updated_at: '2026-10-18T11:00:00Z',
    } as unknown as T);
  }

  post<T>(endpoint: string, _body: unknown, options?: RequestOptions): Observable<T> {
    this.lastPostEndpoint = endpoint;
    this.lastOptions = options;
    return of({
      deep_link: 'https://t.me/UTN2026Bot?start=PERSONAL-1',
      expires_at: '2026-10-18T12:00:00Z',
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
    expect(httpStub.lastOptions?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(result?.telegram_linked).toBe(true);
  });

  it('creates preferences resource with SKIP_CASE_CONVERSION', () => {
    service.createPreferencesResource();
    const req = httpStub.capturedRequestFns[0]() as HttpResourceRequest;

    expect(req.url).toBe('/notifications/users/me/external-account');
    expect(req.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('requests Telegram 1:1 bind code with POST', () => {
    let code: TelegramBindCodeResponse | undefined;
    service.generateTelegramBindCode().subscribe(response => {
      code = response;
    });

    expect(httpStub.lastPostEndpoint).toBe(
      '/notifications/users/me/external-account/telegram/bind-code',
    );
    expect(httpStub.lastOptions?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(code?.deep_link).toBe('https://t.me/UTN2026Bot?start=PERSONAL-1');
  });

  it('updates personal preferences with PUT', () => {
    const payload: UpdatePersonalPreferencesRequest = {
      telegram_categories: ['GRADES', 'CHALLENGES'],
      discord_webhook_url: null,
    };
    let updated: UserExternalAccountView | undefined;
    service.updatePreferences(payload).subscribe(response => {
      updated = response;
    });

    expect(httpStub.lastPutEndpoint).toBe('/notifications/users/me/external-account/preferences');
    expect(httpStub.lastPutBody).toEqual(payload);
    expect(httpStub.lastOptions?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(updated?.telegram_categories).toEqual(['GRADES', 'CHALLENGES']);
  });

  it('unlinks Telegram with DELETE', () => {
    service.unlinkTelegram().subscribe();

    expect(httpStub.lastDeleteEndpoint).toBe('/notifications/users/me/external-account/telegram');
    expect(httpStub.lastOptions?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });

  it('unlinks Discord with DELETE', () => {
    service.unlinkDiscord().subscribe();

    expect(httpStub.lastDeleteEndpoint).toBe('/notifications/users/me/external-account/discord');
    expect(httpStub.lastOptions?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
  });
});
