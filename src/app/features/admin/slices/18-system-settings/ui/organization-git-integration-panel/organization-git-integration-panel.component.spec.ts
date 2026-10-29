import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { OrganizationGitIntegrationPanelComponent } from './organization-git-integration-panel.component';

describe('OrganizationGitIntegrationPanelComponent', () => {
  let fixture: ComponentFixture<OrganizationGitIntegrationPanelComponent>;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [OrganizationGitIntegrationPanelComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(OrganizationGitIntegrationPanelComponent);
    element = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('loading', false);
    fixture.componentRef.setInput('disabled', false);
    fixture.detectChanges();
  });

  const group = (): HTMLElement => element.querySelector('[aria-labelledby="h-organization-git"]')!;
  const button = (): HTMLButtonElement =>
    group().querySelector<HTMLButtonElement>('.organization-git-action button')!;

  it('places its help beside the heading, not inside it', () => {
    const help = group().querySelector('app-help-hint button');

    expect(help?.getAttribute('aria-label')).toBe('Ayuda: Integración con GitHub');
    expect(help?.closest('[role="heading"], legend, label')).toBeNull();
  });

  it('announces loading and blocks the action', () => {
    fixture.componentRef.setInput('loading', true);
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    expect(group().getAttribute('aria-busy')).toBe('true');
    expect(group().querySelector('generic-spinner')).not.toBeNull();
    expect(button().disabled).toBe(true);
  });

  it('offers a retry for a failed read without exposing backend details', () => {
    const retry = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);
    fixture.componentRef.setInput('failed', true);
    fixture.detectChanges();

    expect(group().textContent).toContain('No pudimos leer la conexión con GitHub.');
    group().querySelector<HTMLButtonElement>('generic-callout button')!.click();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('shows the GitHub login read-only and links or relinks', () => {
    const link = vi.fn();
    fixture.componentInstance.link.subscribe(link);
    fixture.componentRef.setInput('organization', 'org-login');
    fixture.componentRef.setInput('state', 'linked');
    fixture.detectChanges();

    const input = group().querySelector<HTMLInputElement>('input')!;
    expect(input.value).toBe('org-login');
    expect(input.disabled).toBe(true);
    expect(group().textContent).toContain('Vinculada');
    expect(button().textContent).toContain('Volver a vincular');
    button().click();
    expect(link).toHaveBeenCalledTimes(1);
  });

  it('explains a disabled installation with text, not only colour', () => {
    fixture.componentRef.setInput('organization', 'org-login');
    fixture.componentRef.setInput('state', 'disabled');
    fixture.detectChanges();

    expect(group().textContent).toContain('Deshabilitada');
    expect(group().textContent).toContain('no está activa');
  });

  it('shows an installation that needs attention', () => {
    fixture.componentRef.setInput('organization', 'org-login');
    fixture.componentRef.setInput('state', 'attention');
    fixture.detectChanges();

    expect(group().textContent).toContain('Requiere atención');
  });

  it('shows the failure message and the callback result', () => {
    fixture.componentRef.setInput('message', 'admin.organizationGit.startError');
    fixture.componentRef.setInput('result', 'admin.organizationGit.results.completed');
    fixture.detectChanges();

    expect(group().textContent).toContain('No pudimos iniciar la vinculación');
    expect(group().textContent).toContain('GitHub confirmó la vinculación');
  });
});
