import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import {
  ApiError,
  ErrorTypeSlug,
  ProblemDetails,
} from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import {
  GitLinkService,
  GitProviderLinkView,
} from '../../../onboarding/data-access/git-link.service';
import { LinkedProvidersComponent } from './linked-providers.component';

function apiError(slug: ErrorTypeSlug): ApiError {
  const problem: ProblemDetails = {
    type: `https://example/${slug}`,
    title: slug,
    status: 400,
    detail: slug,
    instance: '/',
    requestId: 'r',
  };
  return new ApiError(problem, slug);
}

describe('LinkedProvidersComponent', () => {
  let fixture: ComponentFixture<LinkedProvidersComponent>;
  let host: HTMLElement;
  let toastError: ReturnType<typeof vi.fn>;
  let start: ReturnType<typeof vi.fn>;
  let links: GitProviderLinkView[];

  beforeEach(() => {
    links = [];
    toastError = vi.fn();
    start = vi.fn((): Observable<never> => throwError(() => apiError('provider-not-supported')));

    TestBed.configureTestingModule({
      imports: [LinkedProvidersComponent],
      providers: [
        {
          provide: GitLinkService,
          useValue: {
            list: (): Observable<GitProviderLinkView[]> => of(links),
            takeNotice: () => null,
            start,
            unlink: (): Observable<void> => of(undefined),
          },
        },
        { provide: ToastService, useValue: { error: toastError, success: vi.fn() } },
      ],
    });
    fixture = TestBed.createComponent(LinkedProvidersComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  function row(label: string): HTMLElement {
    const item = Array.from(host.querySelectorAll('li')).find(li =>
      li.textContent?.includes(label),
    );
    if (!item) throw new Error(`missing row ${label}`);
    return item;
  }

  it('says nothing is linked and offers both providers', () => {
    expect(host.textContent).toContain('No hay nada vinculado.');
    expect(row('GitHub').textContent).toContain('Vincular');
    expect(row('Bitbucket').textContent).toContain('Vincular');
  });

  it('toasts and reports a provider that is turned off', () => {
    const unavailable: string[] = [];
    fixture.componentInstance.unavailable.subscribe(provider => unavailable.push(provider));

    row('GitHub').querySelector('button')?.click();
    fixture.detectChanges();

    expect(start).toHaveBeenCalledWith('GITHUB');
    expect(toastError).toHaveBeenCalledWith('GitHub no está disponible ahora.');
    expect(unavailable).toEqual(['GITHUB']);
  });

  it('uses the U8 copy when the provider account is already used by another account', () => {
    start.mockReturnValue(throwError(() => apiError('provider-account-taken')));

    row('GitHub').querySelector('button')?.click();
    fixture.detectChanges();

    expect(toastError).toHaveBeenCalledWith('Este GitHub ya está usado por otra cuenta.');
  });

  it('uses the U8 copy when this account already has that provider linked', () => {
    start.mockReturnValue(throwError(() => apiError('provider-already-linked')));

    row('GitHub').querySelector('button')?.click();
    fixture.detectChanges();

    expect(toastError).toHaveBeenCalledWith(
      'Ya tenés una cuenta de GitHub vinculada a esta cuenta.',
    );
  });

  it('asks before unlinking', () => {
    links = [{ provider: 'GITHUB', username: 'ada', linkedAt: '2026-01-01T00:00:00Z' }];
    fixture = TestBed.createComponent(LinkedProvidersComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();

    row('GitHub').querySelector('button')?.click();
    fixture.detectChanges();

    expect(host.textContent).toContain('¿Estás seguro de que querés desvincular GitHub?');
  });
});
