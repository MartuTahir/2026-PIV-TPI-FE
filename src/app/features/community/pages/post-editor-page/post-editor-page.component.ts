import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { HttpGenericService } from '../../../../core/http';
import { I18nPort } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { describeCommunityFailure } from '../../data-access/community.errors';
import { PostType } from '../../data-access/community.models';
import { CommunityService } from '../../data-access/community.service';
import { CommunityStore } from '../../data-access/community.store';
import {
  ChallengeOption,
  PostEditorComponent,
  SubmitPostEvent,
} from '../../ui/post-editor/post-editor.component';

/**
 * Smart container page for authoring posts (questions and challenge resolutions).
 * Reads cohort and forum context from the route/store, delegates form presentation
 * to PostEditorComponent, executes creation API calls, handles server errors,
 * toasts success and routes back to the community feed.
 */
@Component({
  selector: 'app-post-editor-page',
  standalone: true,
  imports: [PostEditorComponent],
  templateUrl: './post-editor-page.component.html',
  styleUrl: './post-editor-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostEditorPageComponent {
  private readonly communityService = inject(CommunityService);
  private readonly http = inject(HttpGenericService);
  private readonly store = inject(CommunityStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  readonly loading = signal(false);
  readonly serverError = signal<string | null>(null);
  readonly challengesList = signal<ChallengeOption[]>([]);

  readonly cohortId = computed(
    () =>
      this.store.currentCohortId() ??
      this.route.parent?.snapshot.paramMap.get('cohortId') ??
      this.route.snapshot.paramMap.get('cohortId') ??
      '',
  );

  readonly forums = this.store.activeForums;

  readonly selectedForumId = computed(() => {
    const qpForum =
      this.route.snapshot.queryParamMap.get('foro') ??
      this.route.snapshot.queryParamMap.get('forumId');
    if (qpForum) return qpForum;
    return this.store.selectedForumId() ?? '';
  });

  readonly routeChallengeId = computed(() => {
    return (
      this.route.snapshot.queryParamMap.get('desafio') ??
      this.route.snapshot.queryParamMap.get('challengeId') ??
      this.route.snapshot.queryParamMap.get('challenge') ??
      ''
    );
  });

  readonly routeChallengeTitle = computed(() => {
    return (
      this.route.snapshot.queryParamMap.get('desafioTitulo') ??
      this.route.snapshot.queryParamMap.get('challengeTitle') ??
      ''
    );
  });

  readonly initialType = computed<PostType>(() => {
    const qpType = (
      this.route.snapshot.queryParamMap.get('tipo') ?? this.route.snapshot.queryParamMap.get('type')
    )?.toUpperCase();
    if (
      qpType === 'CHALLENGE_RESOLUTION' ||
      qpType === 'RESOLUTION' ||
      qpType === 'RESOLUCION' ||
      Boolean(this.routeChallengeId())
    ) {
      return 'CHALLENGE_RESOLUTION';
    }
    return 'QUESTION';
  });

  constructor() {
    this.loadAvailableChallenges();
  }

  private loadAvailableChallenges(): void {
    const fromRouteId = this.routeChallengeId();
    const fromRouteTitle = this.routeChallengeTitle();

    this.http
      .get<{ content?: { challengeId?: string; title?: string | null }[] }>(
        '/engine-challenge/attempts/me?size=50',
      )
      .subscribe({
        next: res => {
          const list: ChallengeOption[] = [];
          const seen = new Set<string>();

          if (fromRouteId) {
            const fallbackTitle = fromRouteTitle.trim() ? fromRouteTitle : fromRouteId;
            list.push({ id: fromRouteId, title: fallbackTitle });
            seen.add(fromRouteId);
          }

          for (const item of res?.content ?? []) {
            if (item.challengeId && !seen.has(item.challengeId)) {
              seen.add(item.challengeId);
              const label = item.title?.trim();
              list.push({
                id: item.challengeId,
                title: label && label.length > 0 ? label : item.challengeId,
              });
            }
          }
          this.challengesList.set(list);
        },
        error: () => {
          if (fromRouteId) {
            const fallbackTitle = fromRouteTitle.trim() ? fromRouteTitle : fromRouteId;
            this.challengesList.set([{ id: fromRouteId, title: fallbackTitle }]);
          }
        },
      });
  }

  onSubmit(event: SubmitPostEvent): void {
    this.loading.set(true);
    this.serverError.set(null);

    const { forumId, ...requestBody } = event;

    this.communityService.createPost(forumId, requestBody).subscribe({
      next: () => {
        this.loading.set(false);
        const title = this.i18n.t('community.postEditor.successToastTitle');
        const detail =
          event.postType === 'CHALLENGE_RESOLUTION'
            ? this.i18n.t('community.postEditor.successResolutionBody')
            : this.i18n.t('community.postEditor.successQuestionBody');
        this.toast.success(title, detail);

        const cohort = this.cohortId();
        if (cohort) {
          void this.router.navigate(['/courses', cohort, 'community'], {
            queryParams: { foro: forumId },
          });
        } else {
          void this.router.navigate(['..'], { relativeTo: this.route });
        }
      },
      error: (err: unknown) => {
        this.loading.set(false);
        const errorKey = describeCommunityFailure(err, 'publish');
        this.serverError.set(this.i18n.t(errorKey));
      },
    });
  }

  onCancel(): void {
    const cohort = this.cohortId();
    if (cohort) {
      void this.router.navigate(['/courses', cohort, 'community']);
    } else {
      void this.router.navigate(['..'], { relativeTo: this.route });
    }
  }
}
