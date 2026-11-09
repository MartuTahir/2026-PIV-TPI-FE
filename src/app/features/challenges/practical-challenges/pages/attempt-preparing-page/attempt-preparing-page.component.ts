import {
  DestroyRef,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  untracked,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { GenericButton, GenericCallout, GenericPageLoading } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { DOCKER_DIAGNOSTICS, dockerRunTroubles } from '../../data-access/docker-run-help';
import { isInlineType } from '../../data-access/inline-attempt.models';
import {
  AttemptReturnLink,
  attemptReturnLink,
  goToReturnLink,
} from '../../../data-access/attempt-roadmap-link';
import { LanguageCatalogService } from '../../data-access/language-catalog.service';
import { PracticalLaunchHandoff } from '../../data-access/practical-launch-handoff';
import { PracticalChallengesService } from '../../data-access/practical-challenges.service';
import { rendersStatementAsMarkdown } from '../../data-access/statement-preview';
import { ViewportService } from '../../data-access/viewport.service';
import { AttemptLaunchBriefComponent } from '../../ui/attempt-launch-brief/attempt-launch-brief.component';
import { DesktopOnlyNoticeComponent } from '../../ui/desktop-only-notice/desktop-only-notice.component';
import { LaunchFlowComponent } from '../../ui/launch-flow/launch-flow.component';
import { LaunchHelpComponent } from '../../ui/launch-help/launch-help.component';
import {
  LaunchHeroComponent,
  LaunchTrailStep,
  challengeBriefChips,
} from '../../ui/launch-hero/launch-hero.component';

/**
 * Launch screen shown while the attempt is still being created (`challenges/practical/launch/:desafioId`).
 * Creating the attempt takes several seconds, so the student lands here right after the click and
 * sees what does not need an attempt: the challenge, what to prepare and what comes next. When the
 * attempt exists the starter replaces this screen with the real attempt page; if it is refused,
 * the reason and a retry or a way back are shown here. Leaving the page does not drop the request: the starter keeps it and announces the attempt if it arrives later.
 * An inline challenge (bug hunting, code completion) is solved in the browser, so it never shows
 * the desktop launch: until its type is known, and while its attempt is created, it shows a loading
 * state, and the attempt page then opens the challenge itself.
 *
 * The state lives in {@link PracticalLaunchHandoff}; a page opened directly (a reload, a copied
 * link) has no request behind it and says so.
 */
@Component({
  selector: 'app-attempt-preparing-page',
  imports: [
    AttemptLaunchBriefComponent,
    DesktopOnlyNoticeComponent,
    GenericButton,
    GenericCallout,
    GenericPageLoading,
    LaunchFlowComponent,
    LaunchHelpComponent,
    LaunchHeroComponent,
    TPipe,
  ],
  template: `
    <section class="page preparing-page">
      <app-launch-hero
        [heading]="title()"
        [titleLoading]="titleLoading()"
        [showIntro]="!opening() && !inlineChallenge()"
        [chips]="chips()"
        [chipsLoading]="detailLoading()"
        [hasRoadmap]="returnLink !== null"
        (trailClick)="goTo($event)"
      />

      @if (opening()) {
        <generic-page-loading
          [title]="'attemptPreparing.opening' | t"
          [loading]="true"
          data-testid="preparing-inline"
        />
      } @else if (!isDesktop() && !inlineChallenge()) {
        <app-desktop-only-notice />
      } @else if (progress(); as current) {
        <app-attempt-launch-brief
          [statement]="statement()"
          [markdown]="statementIsMarkdown()"
          [loading]="detailLoading()"
          [failed]="detailFailed()"
        />

        @if (current.phase === 'failed') {
          <generic-callout tone="danger" [title]="'attemptPreparing.failedTitle' | t">
            <p data-testid="preparing-failure">{{ current.failure }}</p>
            @if (current.gitLinkRequired) {
              <generic-button
                action
                variant="primary"
                size="sm"
                (click)="linkGitAccount()"
                data-testid="preparing-link-git"
              >
                {{ 'attemptPreparing.linkGitAccount' | t }}
              </generic-button>
            }
            <generic-button
              #retryButton
              action
              [variant]="
                current.gitLinkRequired || current.retryIsSecondary ? 'secondary' : 'primary'
              "
              size="sm"
              (click)="retry()"
              data-testid="preparing-retry"
            >
              {{ 'attemptPreparing.retry' | t }}
            </generic-button>
          </generic-callout>
        } @else {
          @if (current.aiAllowed === false) {
            <generic-callout tone="info" [title]="'attemptPreparing.aiUnavailableTitle' | t">
              <p>{{ 'attemptPreparing.aiUnavailableBody' | t }}</p>
            </generic-callout>
          }
          <app-launch-flow state="preparing" />
        }

        <app-launch-help [troubles]="troubles()" [diagnostics]="diagnostics" [showPairing]="true" />
      } @else {
        <generic-callout tone="danger" [title]="'attemptLaunch.notOpenTitle' | t">
          <p>{{ 'attemptLaunch.notOpenBody' | t }}</p>
          <generic-button
            action
            variant="primary"
            size="sm"
            (click)="toCourses()"
            data-testid="preparing-courses"
          >
            {{ 'attemptPreparing.toCourses' | t }}
          </generic-button>
        </generic-callout>
      }
    </section>
  `,
  styleUrl: './attempt-preparing-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptPreparingPageComponent {
  private readonly handoff = inject(PracticalLaunchHandoff);
  private readonly challenges = inject(PracticalChallengesService);
  private readonly languageCatalog = inject(LanguageCatalogService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly viewport = inject(ViewportService);
  protected readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);
  private readonly retryButton = viewChild<GenericButton, ElementRef<HTMLElement>>('retryButton', {
    read: ElementRef,
  });
  private previousPhase: 'preparing' | 'failed' | null = null;

  /** Challenge being opened, bound from the `launch/:desafioId` route parameter. */
  readonly desafioId = input<string>();

  readonly isDesktop = this.viewport.isDesktop;
  readonly troubles = computed(() => {
    this.i18n.lang();
    return dockerRunTroubles(this.i18n);
  });
  readonly diagnostics = DOCKER_DIAGNOSTICS.join('\n');
  /** The request behind this page, or null when the page was opened without one. */
  readonly progress = computed(() => {
    const current = this.handoff.progress();
    return current !== null && current.challengeId === this.desafioId() ? current : null;
  });

  // Read on a phone too: an inline challenge is solved in the browser, so only its type tells
  // whether the desktop-only notice applies.
  private readonly challengeResource = this.challenges.challengeContextResource(
    () => this.progress()?.challengeId,
  );
  private readonly challengeDetail = computed(() =>
    this.challengeResource.hasValue() ? this.challengeResource.value() : undefined,
  );
  readonly detailLoading = computed(
    () =>
      this.progress() !== null &&
      this.challengeResource.isLoading() &&
      this.challengeDetail() === undefined,
  );
  readonly detailFailed = computed(() => this.challengeResource.error() !== undefined);
  readonly titleLoading = computed(() => this.detailLoading());
  /** Whether the challenge is solved in the browser, with no desktop app to launch. */
  readonly inlineChallenge = computed(() => isInlineType(this.challengeDetail()?.type));
  /**
   * Whether the attempt is being created and the screen must not show the desktop launch yet:
   * the challenge type is still unknown, or the challenge is an inline one.
   */
  readonly opening = computed(
    () =>
      this.progress()?.phase === 'preparing' && (this.detailLoading() || this.inlineChallenge()),
  );
  readonly title = computed(() => {
    this.i18n.lang();
    const title = this.challengeDetail()?.title?.trim();
    return (title === '' ? undefined : title) ?? this.i18n.t('attemptLaunch.title');
  });
  readonly statement = computed(() => this.challengeDetail()?.statement ?? null);
  /** The challenge type authors its statement as Markdown, so the brief renders it. */
  readonly statementIsMarkdown = computed(() =>
    rendersStatementAsMarkdown(this.challengeDetail()?.type),
  );
  readonly chips = computed(() => {
    this.i18n.lang();
    const challenge = this.challengeDetail();
    return challenge
      ? challengeBriefChips(
          this.i18n,
          challenge,
          this.languageCatalog.definition(challenge.language).label,
        )
      : [];
  });

  /** Unit the attempt was opened from, when the entry point provided it. */
  /**
   * Where the attempt came from: the course page that opened it, or the unit of the world. Null
   * when the entry point named neither.
   */
  get returnLink(): AttemptReturnLink | null {
    return attemptReturnLink(this.router, this.router.url, this.route.snapshot.queryParamMap);
  }

  constructor() {
    // The failure replaces the preparing state under the student's hands: the callout announces
    // it (it is a live region) and focus moves to the retry, but only on that transition, so a
    // page opened already failed or a refresh of the state never steals the focus.
    effect(() => {
      const phase = this.progress()?.phase ?? null;
      untracked(() => {
        const swapped = this.previousPhase === 'preparing' && phase === 'failed';
        this.previousPhase = phase;
        if (swapped) {
          afterNextRender(
            () =>
              this.retryButton()?.nativeElement.querySelector<HTMLButtonElement>('button')?.focus(),
            { injector: this.injector },
          );
        }
      });
    });
    // Leaving the page, by any route, tells the starter; the request keeps going.
    inject(DestroyRef).onDestroy(() => this.handoff.leave());
  }

  /** The Git accounts are linked from the profile, whose OAuth callback comes back to it. */
  linkGitAccount(): void {
    void this.router.navigate(['/profile'], { queryParams: { tab: 'account' } });
  }

  /** Sends the request again after a refusal. */
  retry(): void {
    this.handoff.retry();
  }

  /**
   * Follows a place of the trail: the courses, or the place the challenge was opened from.
   * @param step the place the student picked
   */
  goTo(step: LaunchTrailStep): void {
    const target = step === 'roadmap' ? this.returnLink?.target : ['/courses'];
    if (target) goToReturnLink(this.router, target);
  }

  /** A reload or a copied link has no request behind it: the way out is the courses list. */
  toCourses(): void {
    void this.router.navigate(['/courses']);
  }
}
