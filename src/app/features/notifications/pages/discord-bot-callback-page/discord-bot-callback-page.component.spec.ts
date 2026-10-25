import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../core/services/toast.service';
import { ExternalGroupsService } from '../../data-access/services/external-groups.service';
import { DiscordBotCallbackPageComponent } from './discord-bot-callback-page.component';

describe('DiscordBotCallbackPageComponent', () => {
  let router: { navigate: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let groupsApi: { confirmDiscordInvite: ReturnType<typeof vi.fn> };

  function setup(
    queryParams: Record<string, string>,
    sessionCourseId: string | null = null,
  ): ComponentFixture<DiscordBotCallbackPageComponent> {
    router = { navigate: vi.fn().mockResolvedValue(true) };
    toast = { success: vi.fn(), error: vi.fn() };
    groupsApi = { confirmDiscordInvite: vi.fn().mockReturnValue(of({})) };

    if (sessionCourseId) {
      sessionStorage.setItem('discord_bot_course_id', sessionCourseId);
    } else {
      sessionStorage.removeItem('discord_bot_course_id');
    }

    TestBed.configureTestingModule({
      imports: [DiscordBotCallbackPageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: Router, useValue: router },
        { provide: ToastService, useValue: toast },
        { provide: ExternalGroupsService, useValue: groupsApi },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(queryParams),
            },
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(DiscordBotCallbackPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    sessionStorage.clear();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it('confirms bot invite and navigates to invitations tab on success', () => {
    setup({ code: 'bot-code', state: 'state-val', guild_id: 'guild-123' }, 'course-456');

    expect(groupsApi.confirmDiscordInvite).toHaveBeenCalledWith('course-456', {
      state: 'state-val',
      code: 'bot-code',
      guildId: 'guild-123',
    });
    expect(toast.success).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/notifications'], {
      queryParams: { tab: 'invitations' },
    });
    expect(sessionStorage.getItem('discord_bot_course_id')).toBeNull();
  });

  it('shows error and returns if discord returned error query param', () => {
    setup({ error: 'access_denied' }, 'course-456');

    expect(groupsApi.confirmDiscordInvite).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Cancelaste la instalación del bot en Discord.');
    expect(router.navigate).toHaveBeenCalledWith(['/notifications'], {
      queryParams: { tab: 'invitations' },
    });
  });

  it('shows error and returns if courseId is missing from session and query params', () => {
    setup({ code: 'bot-code', state: 'state-val', guild_id: 'guild-123' }, null);

    expect(groupsApi.confirmDiscordInvite).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      'La invitación del bot venció o faltan parámetros requeridos.',
    );
    expect(router.navigate).toHaveBeenCalledWith(['/notifications'], {
      queryParams: { tab: 'invitations' },
    });
  });

  it('handles backend confirm failure gracefully', () => {
    router = { navigate: vi.fn().mockResolvedValue(true) };
    toast = { success: vi.fn(), error: vi.fn() };
    groupsApi = {
      confirmDiscordInvite: vi.fn().mockReturnValue(throwError(() => new Error('failed'))),
    };
    sessionStorage.setItem('discord_bot_course_id', 'course-456');

    TestBed.configureTestingModule({
      imports: [DiscordBotCallbackPageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: Router, useValue: router },
        { provide: ToastService, useValue: toast },
        { provide: ExternalGroupsService, useValue: groupsApi },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                code: 'bot-code',
                state: 'state-val',
                guild_id: 'guild-123',
              }),
            },
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(DiscordBotCallbackPageComponent);
    fixture.detectChanges();

    expect(toast.error).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/notifications'], {
      queryParams: { tab: 'invitations' },
    });
  });
});
