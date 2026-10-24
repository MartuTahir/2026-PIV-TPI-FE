import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { type Observable, of } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { ManagedCourse } from '../../data-access/models/external-invitations.model';
import { ExternalInvitationsService } from '../../data-access/services/external-invitations.service';
import { ExternalGroupsService } from '../../data-access/services/external-groups.service';
import { InvitationManagerComponent } from './invitation-manager.component';

function course(id: string, name: string, telegram: string | null): ManagedCourse {
  return {
    course_id: id,
    course_name: name,
    groups: {
      telegram_join_url: telegram,
      discord_join_url: null,
      telegram_ready: telegram !== null,
      discord_ready: false,
      status: 'ACTIVE',
    },
  };
}

describe('InvitationManagerComponent', () => {
  let fixture: ComponentFixture<InvitationManagerComponent>;
  const courses = signal<ManagedCourse[]>([]);

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    courses.set([course('c1', 'Programación II', 'https://t.me/+a'), course('c2', 'Inglés', null)]);
    TestBed.configureTestingModule({
      imports: [InvitationManagerComponent],
      providers: [
        provideSpanishI18n(),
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
            save: (): Observable<unknown> => of({}),
            createBindCode: (): Observable<unknown> => of({}),
            issueDiscordInvite: (): Observable<unknown> => of({}),
            confirmDiscordInvite: (): Observable<unknown> => of({}),
            listDiscordChannels: (): Observable<unknown> => of({ channels: [] }),
            closeCampaign: (): Observable<unknown> => of({}),
            reopenCampaign: (): Observable<unknown> => of({}),
            purge: (): Observable<unknown> => of({}),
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

  it('says so when the professor teaches no active course', () => {
    courses.set([]);
    fixture.detectChanges();

    expect(host().textContent).toContain('No tenés cursos activos a cargo');
  });
});
