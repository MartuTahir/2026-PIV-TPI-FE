import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../../core/http/http-generic.service';
import {
  DiscordBotInviteResponse,
  DiscordGuildChannelsResponse,
  ExternalGroupView,
  TelegramBindCodeResponse,
} from '../external-groups.model';
import { ExternalGroupsService } from './external-groups.service';

const ACTIVE_VIEW: ExternalGroupView = {
  telegramJoinUrl: 'https://t.me/piv',
  discordJoinUrl: null,
  telegramReady: true,
  discordReady: false,
  discordBotReady: false,
  status: 'ACTIVE',
};

class HttpGenericServiceStub {
  readonly capturedRequestFns: (() => string | HttpResourceRequest | undefined)[] = [];
  putEndpoint = '';
  putBody: unknown;
  postEndpoint = '';
  getEndpoint = '';
  deleteEndpoint = '';
  options: RequestOptions | undefined;

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.capturedRequestFns.push(urlOrRequestFn);
    return {} as HttpResourceRef<T | undefined>;
  }

  get<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.getEndpoint = endpoint;
    this.options = options;
    return of({ channels: [{ id: '1', name: 'avisos', type: 0 }] } as unknown as T);
  }

  put<T>(endpoint: string, body: unknown, options?: RequestOptions): Observable<T> {
    this.putEndpoint = endpoint;
    this.putBody = body;
    this.options = options;
    return of(ACTIVE_VIEW as unknown as T);
  }

  post<T>(endpoint: string, _body: unknown, options?: RequestOptions): Observable<T> {
    this.postEndpoint = endpoint;
    this.options = options;
    if (endpoint.endsWith('/close')) {
      return of({
        ...ACTIVE_VIEW,
        status: 'CLOSED',
        closedAt: '2026-10-18T12:00:00Z',
      } as unknown as T);
    }
    if (endpoint.endsWith('/reopen')) {
      return of(ACTIVE_VIEW as unknown as T);
    }
    if (endpoint.endsWith('/discord/invite')) {
      return of({
        inviteUrl: 'https://discord.com/oauth2/authorize?state=s1',
        expiresAt: '2026-10-08T12:00:00Z',
      } as unknown as T);
    }
    return of({
      deepLink: 'https://t.me/bot?start=BIND-1',
      expiresAt: '2026-10-08T12:00:00Z',
    } as unknown as T);
  }

  delete<T>(endpoint: string, options?: RequestOptions): Observable<T> {
    this.deleteEndpoint = endpoint;
    this.options = options;
    return of({ ...ACTIVE_VIEW, telegramJoinUrl: null, telegramReady: false } as unknown as T);
  }
}

describe('ExternalGroupsService', () => {
  let service: ExternalGroupsService;
  let httpStub: HttpGenericServiceStub;

  beforeEach(() => {
    httpStub = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [ExternalGroupsService, { provide: HttpGenericService, useValue: httpStub }],
    });
    service = TestBed.inject(ExternalGroupsService);
  });

  it('watches GET /notifications/courses/{courseId}/external-groups', () => {
    const courseId = signal('course 1');
    service.watch(courseId);
    const request = httpStub.capturedRequestFns[0]();

    expect(request).toBe('/notifications/courses/course%201/external-groups');
  });

  it('skips the query when the course id is empty', () => {
    service.watch(signal(''));

    expect(httpStub.capturedRequestFns[0]()).toBeUndefined();
  });

  it('saves invite URLs with PUT and requests a Telegram bind code with POST', () => {
    let saved: ExternalGroupView | undefined;
    let code: TelegramBindCodeResponse | undefined;

    service
      .save('course-1', {
        telegramInviteUrl: 'https://t.me/piv',
        discordInviteUrl: null,
        discordChannelId: '99',
      })
      .subscribe(response => {
        saved = response;
      });
    service.createBindCode('course-1').subscribe(response => {
      code = response;
    });

    expect(httpStub.putEndpoint).toBe('/notifications/courses/course-1/external-groups');
    expect(httpStub.putBody).toEqual({
      telegramInviteUrl: 'https://t.me/piv',
      discordInviteUrl: null,
      discordChannelId: '99',
    });
    expect(httpStub.postEndpoint).toBe(
      '/notifications/courses/course-1/external-groups/telegram/bind-code',
    );
    expect(saved?.telegramJoinUrl).toBe('https://t.me/piv');
    expect(code?.deepLink).toBe('https://t.me/bot?start=BIND-1');
  });

  it('issues a Discord bot invite and confirms the callback', () => {
    let invite: DiscordBotInviteResponse | undefined;
    service.issueDiscordInvite('course-1').subscribe(response => {
      invite = response;
    });
    expect(httpStub.postEndpoint).toBe(
      '/notifications/courses/course-1/external-groups/discord/invite',
    );
    expect(invite?.inviteUrl).toContain('discord.com/oauth2');

    service
      .confirmDiscordInvite('course-1', { state: 's1', code: 'c1', guildId: 'g1' })
      .subscribe();
    expect(httpStub.putEndpoint).toBe(
      '/notifications/courses/course-1/external-groups/discord/callback',
    );
    expect(httpStub.putBody).toEqual({ state: 's1', code: 'c1', guildId: 'g1' });
  });

  it('lists Discord channels', () => {
    let listed: DiscordGuildChannelsResponse | undefined;
    service.listDiscordChannels('course-1').subscribe(response => {
      listed = response;
    });
    expect(httpStub.getEndpoint).toBe(
      '/notifications/courses/course-1/external-groups/discord/channels',
    );
    expect(listed?.channels[0]?.name).toBe('avisos');
  });

  it('closes, reopens and purges the campaign', () => {
    service.closeCampaign('course-1').subscribe();
    expect(httpStub.postEndpoint).toBe('/notifications/courses/course-1/external-groups/close');
    service.reopenCampaign('course-1').subscribe();
    expect(httpStub.postEndpoint).toBe('/notifications/courses/course-1/external-groups/reopen');
    service.purge('course-1').subscribe();
    expect(httpStub.deleteEndpoint).toBe('/notifications/courses/course-1/external-groups');
  });
});
