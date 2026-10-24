import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import {
  CohortGitConfigResponse,
  CohortGitInstallationStartResponse,
} from '../../data-access/cohort-git.models';
import { CoursesService } from '../../data-access/courses.service';
import { CohortGitIntegrationComponent } from './cohort-git-integration.component';

class CoursesServiceStub {
  readonly config = signal<CohortGitConfigResponse | undefined>(undefined);
  readonly loading = signal(false);
  readonly error = signal<unknown>(null);
  readonly hasValue = computed(() => !this.error() && this.config() !== undefined);
  readonly value = computed(() => {
    const error = this.error();
    if (error) throw error instanceof Error ? error : new Error('resource error');
    return this.config();
  });
  readonly reload = vi.fn<() => void>();
  getCohortGitConfigResource = vi.fn(
    (): HttpResourceRef<CohortGitConfigResponse | undefined> =>
      ({
        value: this.value,
        hasValue: this.hasValue,
        isLoading: this.loading,
        error: this.error,
        reload: this.reload,
      }) as unknown as HttpResourceRef<CohortGitConfigResponse | undefined>,
  );
  startCohortGithubInstallation =
    vi.fn<(cohortId: string) => Observable<CohortGitInstallationStartResponse>>();
}

describe('CohortGitIntegrationComponent', () => {
  let fixture: ComponentFixture<CohortGitIntegrationComponent>;
  let component: CohortGitIntegrationComponent;
  let service: CoursesServiceStub;

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function text(): string {
    return host().textContent ?? '';
  }

  function linkButton(): HTMLButtonElement {
    return host().querySelector<HTMLButtonElement>('.git-action generic-button button')!;
  }

  function render(inputs: { readOnly?: boolean; unsavedChanges?: boolean } = {}): void {
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.componentRef.setInput('readOnly', inputs.readOnly ?? false);
    fixture.componentRef.setInput('unsavedChanges', inputs.unsavedChanges ?? false);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    service = new CoursesServiceStub();
    await TestBed.configureTestingModule({
      imports: [CohortGitIntegrationComponent],
      providers: [provideSpanishI18n(), { provide: CoursesService, useValue: service }],
    }).compileComponents();
    fixture = TestBed.createComponent(CohortGitIntegrationComponent);
    component = fixture.componentInstance;
  });

  it('treats a 409 from the canonical GET as not linked and keeps the action enabled', () => {
    service.error.set(new HttpErrorResponse({ status: 409 }));

    render();

    expect(text()).toContain('Todavía no vinculaste una organización de GitHub.');
    expect(linkButton().disabled).toBe(false);
  });

  it('shows the canonical organization read-only when the integration is active', () => {
    service.config.set({
      provider: 'GITHUB',
      organization: 'utn-frc-piv-2026',
      configured: true,
      enabled: true,
    });

    render();

    const input = host().querySelector<HTMLInputElement>('generic-input input');
    expect(input?.value).toBe('utn-frc-piv-2026');
    expect(input?.disabled).toBe(true);
    expect(text()).toContain('Vinculada');
    expect(host().querySelector('.git-action')).toBeNull();
    expect(host().querySelector('generic-input + generic-badge')).not.toBeNull();
    expect(host().querySelector('label')?.htmlFor).toBe(input?.id);
  });

  it('renders a retry when the GET fails for a reason other than not linked', () => {
    service.error.set(new HttpErrorResponse({ status: 503 }));

    render();

    expect(text()).toContain('No pudimos leer la organización vinculada.');
    expect(linkButton().disabled).toBe(true);
    component.link();
    expect(service.startCohortGithubInstallation).not.toHaveBeenCalled();
    host().querySelector<HTMLButtonElement>('generic-callout generic-button button')!.click();
    expect(service.reload).toHaveBeenCalled();
  });

  it('blocks installation and offers a retry when the canonical GET returns 404', () => {
    service.error.set(new HttpErrorResponse({ status: 404 }));

    render();

    expect(text()).toContain('No pudimos leer la organización vinculada.');
    expect(text()).not.toContain('Todavía no vinculaste una organización de GitHub.');
    expect(linkButton().disabled).toBe(true);
    component.link();
    expect(service.startCohortGithubInstallation).not.toHaveBeenCalled();

    host().querySelector<HTMLButtonElement>('generic-callout generic-button button')!.click();
    expect(service.reload).toHaveBeenCalled();
  });

  it('blocks installation until the canonical GET finishes loading', () => {
    service.loading.set(true);
    render();

    expect(linkButton().disabled).toBe(true);
    component.link();
    expect(service.startCohortGithubInstallation).not.toHaveBeenCalled();

    service.loading.set(false);
    service.error.set(new HttpErrorResponse({ status: 409 }));
    fixture.detectChanges();
    expect(linkButton().disabled).toBe(false);
  });

  it('disables the action while the cohort is read-only', () => {
    render({ readOnly: true });

    expect(linkButton().disabled).toBe(true);
  });

  it('disables the action and explains why while there are unsaved changes', () => {
    render({ unsavedChanges: true });

    expect(linkButton().disabled).toBe(true);
    expect(text()).toContain('Guardá o descartá los cambios antes de vincular la organización.');
  });

  it('starts the installation and redirects in the same tab', () => {
    const response: CohortGitInstallationStartResponse = {
      flowId: 'flow-1',
      redirectUrl: 'https://github.com/apps/piv/installations/new',
      expiresAt: '2026-10-22T12:00:00Z',
    };
    service.startCohortGithubInstallation.mockReturnValue(of(response));
    const redirect = vi.spyOn(component, 'redirect').mockImplementation(() => undefined);

    render();
    linkButton().click();

    expect(service.startCohortGithubInstallation).toHaveBeenCalledWith('cohort-1');
    expect(redirect).toHaveBeenCalledWith(response.redirectUrl);
  });

  it('explains a forbidden POST without leaving the screen', () => {
    service.startCohortGithubInstallation.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 403 })),
    );

    render();
    linkButton().click();
    fixture.detectChanges();

    expect(text()).toContain('No tenés permiso para vincular la organización de este curso.');
    expect(component.linking()).toBe(false);
  });

  it('maps the allowlisted callback codes and falls back to a generic message', () => {
    fixture.componentRef.setInput('cohortId', 'cohort-1');
    fixture.componentRef.setInput('result', { status: 'error', code: 'github_unavailable' });
    fixture.detectChanges();
    expect(text()).toContain('GitHub no está disponible en este momento.');

    fixture.componentRef.setInput('result', { status: 'error', code: 'unknown_code' });
    fixture.detectChanges();
    expect(text()).toContain('No se pudo vincular la organización. Volvé a intentarlo.');

    fixture.componentRef.setInput('result', { status: 'error', code: 'constructor' });
    fixture.detectChanges();
    expect(text()).toContain('No se pudo vincular la organización. Volvé a intentarlo.');
  });

  it('publishes the canonical linked state for the integrations summary', () => {
    const published: boolean[] = [];
    component.linkedChange.subscribe(value => published.push(value));
    service.config.set({
      provider: 'GITHUB',
      organization: 'utn-frc-piv-2026',
      configured: true,
      enabled: true,
    });

    render();

    expect(published.at(-1)).toBe(true);
  });
});
