import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../../../core/http';
import { caseConverterInterceptor } from '../../../../../core/interceptors/case-converter.interceptor';
import { GitLinkSettingsService } from './git-link-settings.service';

describe('GitLinkSettingsService', () => {
  let service: GitLinkSettingsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(GitLinkSettingsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the Users setting only while the platform capability is enabled', async () => {
    // GIVEN
    const enabled = signal(false);
    const resource = TestBed.runInInjectionContext(() => service.settingsResource(() => enabled()));
    TestBed.tick();

    // WHEN
    http.expectNone('/api/users/admin/settings/git-link');
    enabled.set(true);
    TestBed.tick();

    // THEN
    const req = http.expectOne('/api/users/admin/settings/git-link');
    // The settings screen shows a failure beside the switch.
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    req.flush({
      git_link_required: true,
      updated_at: '2026-10-19T10:00:00Z',
      updated_by: '0b6f5c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f',
      updated_by_name: 'Ada Lovelace',
    });
    await TestBed.inject(ApplicationRef).whenStable();
    expect(resource.value()).toEqual({
      gitLinkRequired: true,
      updatedAt: '2026-10-19T10:00:00Z',
      updatedBy: '0b6f5c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f',
      updatedByName: 'Ada Lovelace',
    });
  });

  it('sends git_link_required with PUT and reads the camelCased answer', () => {
    let result: unknown;
    service.update(false).subscribe(value => (result = value));
    const req = http.expectOne('/api/users/admin/settings/git-link');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ git_link_required: false });
    // The settings screen shows the failure next to the switch and in its save summary.
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    req.flush({
      git_link_required: false,
      updated_at: '2026-10-19T10:00:00Z',
      updated_by: '0b6f5c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f',
      updated_by_name: 'Ada Lovelace',
    });
    expect(result).toEqual({
      gitLinkRequired: false,
      updatedAt: '2026-10-19T10:00:00Z',
      updatedBy: '0b6f5c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f',
      updatedByName: 'Ada Lovelace',
    });
  });
});
