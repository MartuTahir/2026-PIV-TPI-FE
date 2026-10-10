import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { environment } from '../../../../../environments/environment';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { HttpGroupProgressAdapter } from './http-group-progress.adapter';

const COURSE = 'cccccccc-0000-0000-0000-000000000001';
const GROUP = 'gggggggg-0000-0000-0000-000000000002';
const URL = `${environment.apiUrl}/roadmap/courses/${COURSE}/groups/${GROUP}/progress`;

describe('HttpGroupProgressAdapter', () => {
  let adapter: HttpGroupProgressAdapter;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        HttpGroupProgressAdapter,
      ],
    });
    adapter = TestBed.inject(HttpGroupProgressAdapter);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('asks tpi-roadmap for the progress of the group and maps the snake_case wire', async () => {
    const pending = firstValueFrom(adapter.getGroupProgress(COURSE, GROUP));

    const request = http.expectOne(URL);
    expect(request.request.method).toBe('GET');
    request.flush({
      data: {
        group: { id: GROUP, name: '2W1' },
        total_students: 1,
        students: [{ student_id: 's-1', xp_total: 900, completed_nodes: 5, total_nodes: 6 }],
      },
      success: true,
      timestamp: '2026-10-10T00:00:00Z',
    });

    expect(await pending).toEqual({
      group: { id: GROUP, name: '2W1' },
      totalStudents: 1,
      students: [{ studentId: 's-1', xpTotal: 900, completedNodes: 5, totalNodes: 6 }],
    });
  });

  it('answers the empty group as an empty list', async () => {
    const pending = firstValueFrom(adapter.getGroupProgress(COURSE, GROUP));

    http.expectOne(URL).flush({
      data: { group: { id: GROUP, name: '2W1' }, total_students: 0, students: [] },
      success: true,
      timestamp: '2026-10-10T00:00:00Z',
    });

    expect((await pending).students).toEqual([]);
  });

  it('lets the HTTP error through, so the page shows its error state', async () => {
    const pending = firstValueFrom(adapter.getGroupProgress(COURSE, GROUP));

    http.expectOne(URL).flush({ title: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });

    await expect(pending).rejects.toMatchObject({ status: 403 });
  });
});
