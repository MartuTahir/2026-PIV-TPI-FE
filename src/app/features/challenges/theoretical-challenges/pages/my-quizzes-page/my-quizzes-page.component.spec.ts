import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { DEV_ATTEMPT_LINKS, DEV_GATE } from '../../data-access/dev-attempts';
import { ContentCatalogService } from '../../data-access/content-catalog.service';
import { ContentPage, ContentSummary } from '../../data-access/content-catalog.models';
import { MyQuizzesPageComponent, DEV_CHALLENGE_ID } from './my-quizzes-page.component';

describe('MyQuizzesPageComponent', () => {
  const pageValue = signal<ContentPage | undefined>(undefined);
  const pageLoading = signal(false);
  const pageError = signal<Error | undefined>(undefined);

  const catalogStub = {
    page: {
      value: pageValue,
      isLoading: pageLoading,
      error: pageError,
      reload: vi.fn(),
    },
  };

  const render = (): {
    fixture: ComponentFixture<MyQuizzesPageComponent>;
    component: MyQuizzesPageComponent;
  } => {
    const fixture = TestBed.createComponent(MyQuizzesPageComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance };
  };

  afterEach(() => vi.restoreAllMocks());

  beforeEach(() => {
    pageValue.set(undefined);
    pageLoading.set(false);
    pageError.set(undefined);
    catalogStub.page.reload.mockClear();

    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ContentCatalogService, useValue: catalogStub }],
    });
  });

  it('renders spinner when contents are loading', () => {
    pageLoading.set(true);
    const { fixture } = render();

    const root = fixture.nativeElement as HTMLElement;
    const spinner = root.querySelector('generic-spinner');
    expect(spinner).toBeTruthy();
  });

  it('renders callout and reloads when an error happens', () => {
    pageError.set(new Error('Network down'));
    const { fixture } = render();

    const root = fixture.nativeElement as HTMLElement;
    const callout = root.querySelector('generic-callout');
    expect(callout).toBeTruthy();

    const retryButton = root.querySelector<HTMLButtonElement>('generic-callout generic-button');
    retryButton?.click();
    expect(catalogStub.page.reload).toHaveBeenCalled();
  });

  it('renders empty state when there are no contents (totalItems === 0)', () => {
    pageValue.set({
      items: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
    });
    const { fixture } = render();

    const root = fixture.nativeElement as HTMLElement;
    const emptyState = root.querySelector('generic-empty-state');
    expect(emptyState).toBeTruthy();
    expect(emptyState?.getAttribute('title')).toBe('Todavia no armaste ningun cuestionario');
    expect(emptyState?.getAttribute('description')).toBe(
      'Elegi preguntas de tu banco y arma tu primer cuestionario.',
    );
  });

  it('navigates to dev authoring when clicking action in empty state', () => {
    pageValue.set({
      items: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
    });
    const { component } = render();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');

    component.goToCompose();

    expect(navigateSpy).toHaveBeenCalledWith([
      '/challenges/theoretical/authoring',
      DEV_CHALLENGE_ID,
    ]);
  });

  it('renders development authoring link pointing to dev challenge (HU70 #3470)', () => {
    const { fixture } = render();
    const root = fixture.nativeElement as HTMLElement;
    const devLink = root.querySelector<HTMLAnchorElement>('.dev-authoring-link');

    expect(devLink).toBeTruthy();
    expect(devLink?.getAttribute('href')).toBe(
      `/challenges/theoretical/authoring/${DEV_CHALLENGE_ID}`,
    );
  });

  it('renders development attempt link pointing to dev attempt (HU70 #3473)', () => {
    const { fixture } = render();
    const root = fixture.nativeElement as HTMLElement;
    const devAttemptLink = root.querySelector<HTMLAnchorElement>('.dev-attempt-link');

    expect(devAttemptLink).toBeTruthy();
    expect(devAttemptLink?.getAttribute('href')).toBe('/challenges/theoretical/attempts/dev');
  });

  it('offers every test attempt in development mode', () => {
    const { fixture } = render();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('.dev-attempt-link').length).toBe(DEV_ATTEMPT_LINKS.length);
  });

  it('offers no test attempt outside of development mode (PR #408)', () => {
    vi.spyOn(DEV_GATE, 'isOpen').mockReturnValue(false);
    const { fixture } = render();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('.dev-attempt-link')).toBeNull();
    expect(root.textContent).not.toContain('Probar arcade');
  });

  it('renders quiz list table when items exist', () => {
    const summaryItem: ContentSummary = {
      contentId: 'content-1',
      totalPoints: 100,
      correction: 'IMMEDIATE',
      itemCount: 5,
      createdAt: '2026-03-01T00:00:00Z',
    };

    pageValue.set({
      items: [summaryItem],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    const { fixture } = render();

    const root = fixture.nativeElement as HTMLElement;
    const table = root.querySelector('app-quiz-list-table');
    expect(table).toBeTruthy();
  });

  it('navigates to preview when goToPreview is called', () => {
    const { component } = render();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');

    component.goToPreview('content-123');

    expect(navigateSpy).toHaveBeenCalledWith([
      '/challenges/theoretical/quizzes',
      'content-123',
      'preview',
    ]);
  });
});
