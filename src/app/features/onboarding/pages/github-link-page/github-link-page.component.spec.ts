import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, it, vi } from 'vitest';

import { AuthService } from '../../../../core/auth/auth.service';
import { provideSpanishI18n, spanishI18n } from '../../../../core/i18n/i18n-testing';
import { Role } from '../../../../core/models/auth.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { GitLinkProvider, GitLinkService } from '../../data-access/git-link.service';
import { GithubLinkPageComponent } from './github-link-page.component';

describe('GithubLinkPageComponent', () => {
  beforeEach(() => {
    gitLinkRequired.set(true);
    roles.set(['STUDENT']);
    refreshFails = false;
    listFails = false;
    onRefresh = (): void => undefined;
  });

  const t = (key: string, params?: Record<string, string | number>): string =>
    spanishI18n().t(key, params);
  let fixture: ComponentFixture<GithubLinkPageComponent>;
  let host: HTMLElement;
  let navigate: ReturnType<typeof vi.fn>;
  let onboardingPending: boolean;
  /** A signal, like the real claims, so a refresh can change the policy mid-tour. */
  const gitLinkRequired = signal(true);
  const roles = signal<Role[]>(['STUDENT']);
  /** Runs on each refresh: stands in for the claims /me writes back. */
  let onRefresh: () => void;
  let patchOnboardingClaims: ReturnType<typeof vi.fn>;
  let list: ReturnType<typeof vi.fn>;
  let refreshFails = false;
  let listFails = false;
  let links: { provider: string; username: string; linkedAt: string }[];
  /** The OAuth callback left a notice for the providers list. */
  let hasNotice = false;

  async function setup(): Promise<void> {
    navigate = vi.fn().mockResolvedValue(true);
    list = vi.fn(() => (listFails ? throwError(() => new Error('down')) : of(links)));
    patchOnboardingClaims = vi.fn();
    TestBed.configureTestingModule({
      imports: [GithubLinkPageComponent],
      providers: [
        provideSpanishI18n(),
        { provide: Router, useValue: { navigateByUrl: navigate } },
        {
          provide: AuthService,
          useValue: {
            patchOnboarding: (): Observable<void> => of(undefined),
            patchOnboardingClaims,
            refresh: (): Observable<{ expiresIn: number }> => {
              if (refreshFails) return throwError(() => new Error('down'));
              onRefresh();
              return of({ expiresIn: 60 });
            },
          },
        },
        {
          provide: TokenStoreService,
          useValue: {
            onboardingPending: () => onboardingPending,
            gitLinkRequired,
            roles,
          },
        },
        {
          provide: GitLinkService,
          useValue: {
            hasNotice: () => hasNotice,
            list,
            takeNotice: () => null,
          },
        },
      ],
    });
    fixture = TestBed.createComponent(GithubLinkPageComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function finishTour(): void {
    const click = (label: string): void => {
      const button = Array.from(host.querySelectorAll('button')).find(
        item => item.textContent?.trim() === label,
      );
      button?.click();
      fixture.detectChanges();
    };
    click(t('onboarding.next'));
    click(t('onboarding.continue'));
  }

  afterEach(() => {
    hasNotice = false;
  });

  it('leaves the read of the links to the providers list when it has a notice to show', async () => {
    onboardingPending = true;
    links = [];
    hasNotice = true;
    await setup();

    // One read, by the list: the page would ignore its own answer while the notice is shown.
    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith({ quiet: true });
    expect(host.textContent).toContain(t('onboarding.steps.repositories.body'));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('shows a loading state and enters when a provider is already linked', async () => {
    onboardingPending = false;
    links = [{ provider: 'GITHUB', username: 'ana', linkedAt: '2026-10-10T00:00:00Z' }];
    await setup();

    expect(host.querySelector('generic-spinner')).not.toBeNull();
    expect(host.textContent).toContain(t('onboarding.entering'));
    expect(host.textContent).not.toContain(t('onboarding.welcomeTitle'));
    expect(navigate).toHaveBeenCalledWith('/dashboard');
  });

  it('goes on with the tour when the links cannot be read', async () => {
    onboardingPending = true;
    links = [];
    listFails = true;
    await setup();

    expect(navigate).not.toHaveBeenCalled();
    expect(host.textContent).toContain(t('onboarding.stepCount', { current: 1, total: 3 }));
  });

  it('enters when the tour alone already closed onboarding', async () => {
    onboardingPending = false;
    links = [];
    await setup();
    finishTour();

    expect(navigate).toHaveBeenCalledWith('/dashboard');
    expect(host.textContent).not.toContain(t('onboarding.steps.repositories.body'));
  });

  it('shows the provider step when a link is still required', async () => {
    onboardingPending = true;
    links = [];
    await setup();
    finishTour();

    expect(navigate).not.toHaveBeenCalled();
    expect(host.textContent).toContain(t('onboarding.steps.repositories.body'));
  });

  it('shows named, locked progress steps and account highlights with a line icon', async () => {
    onboardingPending = false;
    links = [];
    await setup();

    const stepper = host.querySelector('generic-stepper');
    const stepButtons = stepper?.querySelectorAll('button');
    expect(stepper?.textContent).toContain(t('onboarding.stepper.account'));
    expect(stepper?.textContent).toContain(t('onboarding.stepper.security'));
    expect(stepper?.textContent).toContain(t('onboarding.stepper.repositories'));
    expect(stepper?.querySelector('[aria-current="step"]')).not.toBeNull();
    expect(Array.from(stepButtons ?? []).every(button => button.disabled)).toBe(true);
    expect(host.textContent).toContain(t('onboarding.stepCount', { current: 1, total: 3 }));
    expect(host.querySelector('generic-icon')).not.toBeNull();
    expect(host.textContent).toContain(t('onboarding.steps.account.highlights.challenges'));
    expect(host.textContent).toContain(t('onboarding.steps.account.highlights.roadmap'));
    expect(host.textContent).toContain(t('onboarding.steps.account.highlights.explore'));
    expect(host.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it.each<[Role, string]>([
    ['PROFESSOR', 'onboarding.steps.account.staffHighlights.professor.authoring'],
    ['GESTOR', 'onboarding.steps.account.staffHighlights.gestor.users'],
    ['ADMIN', 'onboarding.steps.account.staffHighlights.admin.organization'],
  ])('shows the account highlights of %s instead of the student ones', async (role, key) => {
    onboardingPending = false;
    links = [];
    roles.set([role]);
    await setup();

    // A missing key comes back as the key itself, from `t()` and from the page alike, so comparing
    // the two proves nothing: the dictionary has to answer a real text for it.
    expect(t(key)).not.toBe(key);
    expect(host.textContent).toContain(t(key));
    expect(host.textContent).not.toContain('staffHighlights');
    expect(host.textContent).not.toContain(t('onboarding.steps.account.highlights.challenges'));
  });

  it('shows security highlights on the second tour step', async () => {
    onboardingPending = false;
    links = [];
    await setup();

    const nextButton = Array.from(host.querySelectorAll('button')).find(
      item => item.textContent?.trim() === t('onboarding.next'),
    );
    nextButton?.click();
    fixture.detectChanges();

    expect(host.textContent).toContain(t('onboarding.stepCount', { current: 2, total: 3 }));
    expect(host.textContent).toContain(t('onboarding.steps.security.title'));
    expect(host.textContent).toContain(t('onboarding.steps.security.highlights.emailCode'));
  });

  it('goes back one step at a time and has no back button on the first one', async () => {
    onboardingPending = false;
    links = [];
    await setup();
    const find = (label: string): HTMLButtonElement | undefined =>
      Array.from(host.querySelectorAll('button')).find(item => item.textContent?.trim() === label);

    expect(find(t('onboarding.back'))).toBeUndefined();

    find(t('onboarding.next'))?.click();
    fixture.detectChanges();
    expect(host.textContent).toContain(t('onboarding.steps.security.title'));

    find(t('onboarding.back'))?.click();
    fixture.detectChanges();
    expect(host.textContent).toContain(t('onboarding.steps.account.title'));
    expect(find(t('onboarding.back'))).toBeUndefined();
  });

  it('puts the actions on the right, with Back before Continue', async () => {
    onboardingPending = false;
    links = [];
    await setup();
    Array.from(host.querySelectorAll('button'))
      .find(item => item.textContent?.trim() === t('onboarding.next'))
      ?.click();
    fixture.detectChanges();

    const labels = Array.from(host.querySelectorAll('.actions button')).map(item =>
      item.textContent?.trim(),
    );
    expect(labels).toEqual([t('onboarding.back'), t('onboarding.continue')]);
  });

  it('explains every provider and the invitation email in the repository step', async () => {
    onboardingPending = true;
    links = [];
    await setup();
    finishTour();

    expect(host.textContent).toContain(t('onboarding.stepCount', { current: 3, total: 3 }));
    expect(host.textContent).toContain('GitHub');
    expect(host.textContent).toContain('Bitbucket');
    expect(host.textContent).toContain('GitLab');
    expect(host.textContent).toContain(t('onboarding.steps.repositories.highlights.oneIsEnough'));
    expect(host.textContent).toContain(t('onboarding.steps.repositories.highlights.providers'));
    expect(host.textContent).toContain(
      t('onboarding.steps.repositories.highlights.invitationEmail'),
    );
  });

  it('shows a Vincular row for each of the three providers in the provider step', async () => {
    onboardingPending = true;
    links = [];
    await setup();
    finishTour();

    const labels = Array.from(host.querySelectorAll('app-linked-providers li strong')).map(item =>
      item.textContent?.trim(),
    );
    expect(labels).toEqual(['GitHub', 'Bitbucket', 'GitLab']);
  });

  describe('when providers answer provider-not-supported', () => {
    interface WithUnavailable {
      markUnavailable(provider: GitLinkProvider): void;
    }

    function reportUnavailable(...providers: GitLinkProvider[]): void {
      const page = fixture.componentInstance as unknown as WithUnavailable;
      providers.forEach(provider => page.markUnavailable(provider));
      fixture.detectChanges();
    }

    beforeEach(async () => {
      onboardingPending = true;
      links = [];
      await setup();
      finishTour();
    });

    it('keeps requiring a link while GitLab is still available', () => {
      reportUnavailable('GITHUB', 'BITBUCKET');

      expect(host.textContent).not.toContain(t('onboarding.providersUnavailable'));
    });

    it('keeps requiring a link while Bitbucket is still available', () => {
      reportUnavailable('GITHUB', 'GITLAB');

      expect(host.textContent).not.toContain(t('onboarding.providersUnavailable'));
    });

    it('does not count the same provider twice', () => {
      reportUnavailable('GITHUB', 'GITHUB', 'BITBUCKET', 'BITBUCKET');

      expect(host.textContent).not.toContain(t('onboarding.providersUnavailable'));
    });

    it('lets the person enter once all three providers are unavailable', () => {
      reportUnavailable('GITHUB', 'BITBUCKET', 'GITLAB');

      expect(host.textContent).toContain(t('onboarding.providersUnavailable'));
    });
  });

  describe('when linking is not required', () => {
    beforeEach(() => {
      gitLinkRequired.set(false);
      links = [];
    });

    it('goes straight to the tour without listing links and drops the repositories step', async () => {
      onboardingPending = false;
      await setup();

      expect(list).not.toHaveBeenCalled();
      const stepper = host.querySelector('generic-stepper');
      expect(stepper?.textContent).not.toContain(t('onboarding.stepper.repositories'));
      expect(host.textContent).toContain(t('onboarding.stepCount', { current: 1, total: 2 }));
    });

    it('enters the dashboard once the server confirms the tour closed onboarding', async () => {
      onboardingPending = false;
      await setup();
      finishTour();

      expect(patchOnboardingClaims).toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith('/dashboard');
    });

    it('keeps onboarding pending and offers a retry when the refresh after the tour fails', async () => {
      onboardingPending = true;
      refreshFails = true;
      await setup();
      finishTour();

      expect(patchOnboardingClaims).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
      expect(host.querySelector('[role="alert"]')).not.toBeNull();

      refreshFails = false;
      onboardingPending = false;
      const retry = Array.from(host.querySelectorAll('button')).find(
        item => item.textContent?.trim() === t('onboarding.continue'),
      );
      retry?.click();
      fixture.detectChanges();

      expect(navigate).toHaveBeenCalledWith('/dashboard');
    });

    it('shows the repositories step when an admin requires linking during the tour', async () => {
      onboardingPending = true;
      await setup();
      onRefresh = (): void => gitLinkRequired.set(true);
      finishTour();

      expect(navigate).not.toHaveBeenCalled();
      expect(host.textContent).toContain(t('onboarding.steps.repositories.body'));
      const stepper = host.querySelector('generic-stepper');
      expect(stepper?.textContent).toContain(t('onboarding.stepper.repositories'));
      // The check was decided when the page opened: only the providers list reads the links.
      expect(list).not.toHaveBeenCalledWith();
    });
  });
});
