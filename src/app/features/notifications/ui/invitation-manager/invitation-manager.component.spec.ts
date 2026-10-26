import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ActivatedRoute, convertToParamMap, type ParamMap } from '@angular/router';

import { of, type Observable } from 'rxjs';
import type {
  DiscordBotInviteResponse,
  DiscordGuildChannelsResponse,
  ExternalGroupView,
  TelegramBindCodeResponse,
} from '../../data-access/external-groups.model';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { ManagedCourse } from '../../data-access/models/external-invitations.model';
import { ExternalInvitationsService } from '../../data-access/services/external-invitations.service';
import { ExternalGroupsService } from '../../data-access/services/external-groups.service';
import { InvitationManagerComponent } from './invitation-manager.component';

function course(id: string, name: string, telegram: string | null): ManagedCourse {
  return {
    courseId: id,
    courseName: name,
    groups: {
      telegramJoinUrl: telegram,
      discordJoinUrl: null,
      telegramReady: telegram !== null,
      discordReady: false,
      status: 'ACTIVE',
    },
  };
}

describe('InvitationManagerComponent', () => {
  let fixture: ComponentFixture<InvitationManagerComponent>;
  const courses = signal<ManagedCourse[]>([]);
  let queryParamsMap = convertToParamMap({});

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    queryParamsMap = convertToParamMap({});
    courses.set([course('c1', 'Programación II', 'https://t.me/+a'), course('c2', 'Inglés', null)]);
    TestBed.configureTestingModule({
      imports: [InvitationManagerComponent],
      providers: [
        provideSpanishI18n(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              get queryParamMap(): ParamMap {
                return queryParamsMap;
              },
            },
          },
        },
        {
          provide: ExternalInvitationsService,
          useValue: {
            managedCourses: (): Record<string, unknown> => ({
              value: courses,
              isLoading: (): boolean => false,
              error: (): undefined => undefined,
              reload: (): void => undefined,
            }),
          },
        },
        {
          provide: ExternalGroupsService,
          useValue: {
            watch: (): Record<string, unknown> => ({
              value: (): undefined => undefined,
              isLoading: (): boolean => false,
              error: (): undefined => undefined,
              reload: (): void => undefined,
            }),
            save: (): Observable<ExternalGroupView> => of({} as unknown as ExternalGroupView),
            createBindCode: (): Observable<TelegramBindCodeResponse> =>
              of({ deepLink: '', expiresAt: '' }),
            issueDiscordInvite: (): Observable<DiscordBotInviteResponse> =>
              of({ inviteUrl: '', expiresAt: '' }),
            confirmDiscordInvite: (): Observable<ExternalGroupView> =>
              of({} as unknown as ExternalGroupView),
            listDiscordChannels: (): Observable<DiscordGuildChannelsResponse> =>
              of({ channels: [] }),
            closeCampaign: (): Observable<ExternalGroupView> =>
              of({} as unknown as ExternalGroupView),
            reopenCampaign: (): Observable<ExternalGroupView> =>
              of({} as unknown as ExternalGroupView),
            purge: (): Observable<ExternalGroupView> => of({} as unknown as ExternalGroupView),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(InvitationManagerComponent);
    fixture.detectChanges();
  });

  it('lists the courses the professor teaches and configures the first one', () => {
    const items = host().querySelectorAll('.course');
    expect(items.length).toBe(2);
    expect(items[0].getAttribute('aria-current')).toBe('true');
    expect(host().querySelector('.manager-course-title')?.textContent).toContain('Programación II');
    expect(host().querySelector('app-external-groups-panel')).not.toBeNull();
  });

  it('switches the configured course when another one is picked', () => {
    host().querySelectorAll<HTMLButtonElement>('.course')[1].click();
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedId()).toBe('c2');
    expect(host().querySelector('.manager-course-title')?.textContent).toContain('Inglés');
  });

  it('maps snake_case course_id and course_name from backend when courseId is not present', () => {
    courses.set([
      {
        course_id: 'snake-c1',
        course_name: 'Física I',
        groups: {
          telegramJoinUrl: null,
          discordJoinUrl: null,
          telegramReady: false,
          discordReady: false,
          status: 'ACTIVE',
        },
      } as unknown as ManagedCourse,
    ]);
    fixture.detectChanges();

    expect(fixture.componentInstance.selectedId()).toBe('snake-c1');
    expect(host().querySelector('.manager-course-title')?.textContent).toContain('Física I');
  });

  it('says so when the professor teaches no active course', () => {
    courses.set([]);
    fixture.detectChanges();

    expect(host().textContent).toContain('No tenés cursos activos a cargo');
  });
});
