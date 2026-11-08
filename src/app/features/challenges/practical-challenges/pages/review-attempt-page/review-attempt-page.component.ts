import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';

import { TPipe } from '../../../../../core/i18n';
import { GenericButton, GenericModal, GenericSpinner } from '@2026-p4-fe/ui';

import { ReviewSubmissionService } from '../data-access/review-submission.service';
import { VpcrReviewContentStudentResponse, VpcrReviewSubmissionResponse } from '../data-access/review-challenge.models';
import { ReviewChallengeAuthoringService } from '../data-access/review-challenge-authoring.service';

@Component({
  selector: 'app-review-attempt-page',
  standalone: true,
  imports: [CommonModule, TPipe, GenericButton, GenericModal, GenericSpinner],
  template: `
    <div class="review-attempt-page">
      @if (contentResource() && !contentResource().value()) {
        <div class="loading">
          <generic-spinner size="large"></generic-spinner>
          <p>{{ 'vpcr.loadingContent' | t }}</p>
        </div>
      } @else if (submissionResource() && submissionResource().value()) {
        <div class="submission-view">
          <h2>{{ 'vpcr.submittedReview' | t }}</h2>
          <div class="submission-meta">
            <span>{{ 'vpcr.submittedAt' | t }}: {{ submissionResource()?.value()?.submittedAt | date }}</span>
            <span class="decision-badge">{{ submissionResource()?.value()?.decision | titlecase }}</span>
          </div>
          <div class="submission-summary">
            <p>{{ submissionResource()?.value()?.summary }}</p>
          </div>
          <div class="submission-comments">
            <h3>{{ 'vpcr.yourComments' | t }}</h3>
            <div class="comment-list">
              @for (comment of submissionResource()?.value()?.comments || []; track comment.id) {
                <div class="comment-item">
                  <div class="comment-header">
                    <span class="comment-file">{{ comment.filePath }}</span>
                    <span class="comment-severity">{{ comment.severity }}</span>
                  </div>
                  <div class="comment-body">{{ comment.body }}</div>
                </div>
              }
            </div>
          </div>
        </div>
      } @else {
        <div class="attempt-view">
          <div class="content-header">
            <h1>{{ contentResource()?.value()?.title }}</h1>
            <div class="content-meta">
              <span class="content-language">{{ contentResource()?.value()?.contentLanguage }}</span>
              <span class="content-status">{{ contentResource()?.value()?.status }}</span>
            </div>
          </div>
          <div class="statement">{{ contentResource()?.value()?.statement }}</div>
        </div>
      }
    </div>
  `,
  styles: `
    .review-attempt-page {
      max-width: 1200px;
      margin: 0 auto;
      padding: 2rem;
    }
    .loading {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 200px;
      gap: 1rem;
    }
    .submission-view, .attempt-view {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }
    .submission-meta {
      display: flex;
      gap: 1rem;
      align-items: center;
    }
    .decision-badge {
      padding: 0.25rem 0.5rem;
      border-radius: var(--tpi-radius-sm);
      font-size: 0.875rem;
      font-weight: 600;
      text-transform: uppercase;
    }
    .content-header {
      margin-bottom: 1rem;
    }
    .content-meta {
      display: flex;
      gap: 1rem;
      font-size: 0.875rem;
      color: var(--tpi-text-secondary);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewAttemptPageComponent {
  private readonly reviewSubmissionService = inject(ReviewSubmissionService);
  private readonly reviewChallengeAuthoringService = inject(ReviewChallengeAuthoringService);
  private readonly router = inject(Router);

  readonly attemptId = inject(ActivatedRoute).snapshot.paramMap.get('attemptId')!;

  readonly contentResource = this.reviewChallengeAuthoringService.getAuthoring(this.challengeId);
  readonly submissionResource = this.reviewSubmissionService.getSubmission(this.attemptId);

  constructor() {}
}
