import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n, spanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ApiError, ProblemDetails } from '../../../../../../core/models/problem-details.model';
import { ToastService } from '../../../../../../core/services/toast.service';
import {
  GitLinkSettings,
  GitLinkSettingsService,
} from '../../data-access/git-link-settings.service';
import { GitLinkSettingsPageComponent } from './git-link-settings-page.component';

describe('GitLinkSettingsPageComponent', () => {
  const t = (key: string): string => spanishI18n().t(key);
  const reload = vi.fn();
  const toast = { success: vi.fn(), error: vi.fn() };
  let update: ReturnType<typeof vi.fn>;

  function setup(
    value: GitLinkSettings | undefined,
    result: Observable<GitLinkSettings> = of({
      gitLinkRequired: false,
      updatedAt: null,
      updatedBy: null,
    }),
  ): { fixture: ComponentFixture<GitLinkSettingsPageComponent>; host: HTMLElement } {
    update = vi.fn(() => result);
    reload.mockClear();
    toast.success.mockClear();
    toast.error.mockClear();
    TestBed.configureTestingModule({
      imports: [GitLinkSettingsPageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: ToastService, useValue: toast },
        {
          provide: GitLinkSettingsService,
          useValue: {
            settingsResource: () => ({
              value: () => value,
              isLoading: () => false,
              hasValue: () => value !== undefined,
              reload,
            }),
            update,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(GitLinkSettingsPageComponent);
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement };
  }

  const stored: GitLinkSettings = {
    gitLinkRequired: true,
    updatedAt: '2026-10-19T10:00:00Z',
    updatedBy: 'Ada Lovelace',
  };

  function toggle(
    fixture: ComponentFixture<GitLinkSettingsPageComponent>,
    host: HTMLElement,
  ): void {
    host.querySelector<HTMLInputElement>('input[role="switch"]')?.click();
    fixture.detectChanges();
  }

  it('shows the stored value and who changed it last', () => {
    const { host } = setup(stored);

    expect(host.querySelector<HTMLInputElement>('input[role="switch"]')?.checked).toBe(true);
    expect(host.textContent).toContain('Ada Lovelace');
  });

  it('shows an error when the setting cannot be loaded', () => {
    const { host } = setup(undefined);

    expect(host.textContent).toContain(t('admin.gitLinkSettings.loadError'));
  });

  it('saves the new value, reloads and confirms with a toast', () => {
    const { fixture, host } = setup(stored);
    toggle(fixture, host);

    expect(update).toHaveBeenCalledWith(false);
    expect(reload).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith(t('admin.gitLinkSettings.saved'));
  });

  it('explains a 409 and goes back to the stored value', () => {
    const conflict = new ApiError({ status: 409 } as ProblemDetails, 'conflict');
    const response = new Subject<GitLinkSettings>();
    const { fixture, host } = setup(stored, response);
    toggle(fixture, host);
    response.error(conflict);
    fixture.detectChanges();

    expect(toast.error).toHaveBeenCalledWith(t('admin.gitLinkSettings.conflict'));
    expect(reload).toHaveBeenCalled();
    expect(host.querySelector<HTMLInputElement>('input[role="switch"]')?.checked).toBe(true);
  });

  it('shows the generic error for any other failure', () => {
    const response = new Subject<GitLinkSettings>();
    const { fixture, host } = setup(stored, response);
    toggle(fixture, host);
    response.error(new Error('boom'));
    fixture.detectChanges();

    expect(toast.error).toHaveBeenCalledWith(t('admin.gitLinkSettings.saveError'));
    expect(host.querySelector<HTMLInputElement>('input[role="switch"]')?.checked).toBe(true);
  });
});
