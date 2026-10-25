import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AdminUsersService } from '../../../admin/data-access/admin-users.service';
import {
  AdminUser,
  WhitelistRequestPageResponse,
  WhitelistRequestStatus,
} from '../../../admin/data-access/admin-users.model';
import { DashboardService } from '../../data-access/dashboard.service';
import { ManagerHomeComponent } from './manager-home.component';

describe('ManagerHomeComponent', () => {
  it('summarizes only the gestor-accessible queues and cohorts', async () => {
    const pageRequests: { status?: WhitelistRequestStatus; page?: number; size?: number }[] = [];
    let fullQueueRequested = false;
    TestBed.configureTestingModule({
      imports: [ManagerHomeComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: AdminUsersService,
          useValue: {
            listUsers: (): Observable<AdminUser[]> =>
              of([
                {
                  id: 'u1',
                  firstNames: 'Ana',
                  lastNames: 'A',
                  email: 'ana@example.test',
                  role: 'STUDENT',
                  accountStatus: 'PENDING_EMAIL',
                },
                {
                  id: 'u2',
                  firstNames: 'Beto',
                  lastNames: 'B',
                  email: 'beto@example.test',
                  role: 'STUDENT',
                  accountStatus: 'ACTIVE',
                },
              ]),
            listWhitelistRequests: (): Observable<never[]> => {
              fullQueueRequested = true;
              return of([]);
            },
            listWhitelistRequestsPage: (options: {
              status?: WhitelistRequestStatus;
              page?: number;
              size?: number;
            }): Observable<WhitelistRequestPageResponse> => {
              pageRequests.push(options);
              return of({
                content: [{ id: 'r1', email: 'prof@example.test', status: 'PENDING' }],
                page: 0,
                size: 3,
                totalElements: 42,
                totalPages: 14,
              });
            },
          },
        },
        {
          provide: DashboardService,
          useValue: {
            activeCohorts: (): unknown => ({
              value: signal({
                content: [{ id: 'c1', courseBaseName: 'Programación IV' }],
                totalElements: 1,
              }),
              isLoading: signal(false),
              error: signal(undefined),
              hasValue: (): boolean => true,
            }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(ManagerHomeComponent);
    fixture.detectChanges();
    await new Promise<void>(resolve => setTimeout(resolve));
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('prof@example.test');
    // The stat counts the whole pending queue from the page total, not from the preview rows.
    expect(host.querySelector('generic-stat')?.textContent).toContain('42');
    expect(pageRequests).toEqual([{ status: 'PENDING', size: 3 }]);
    expect(fullQueueRequested).toBe(false);
    expect(host.textContent).toContain('Programación IV');
    expect(host.querySelectorAll('generic-stat').length).toBe(3);
    expect(host.querySelector('a[href="/admin/whitelist"]')).not.toBeNull();
  });
});
