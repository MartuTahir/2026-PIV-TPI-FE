import { Injectable, inject, signal } from '@angular/core';

import { HttpGenericService } from '../../../../../core/http';
import { I18nPort } from '../../../../../core/i18n';

import { AttemptDetail } from '../../data-access/practical-challenges.models';
import { attemptEndpoint } from '../../data-access/practical-challenges.service';
import {
  Correction,
  SubmissionMetadata,
} from '../../../practical-review/data-access/attempt-feedback.models';

/** Route-scoped authorized context shared by summary and challenge panels. */
@Injectable()
export class EvidenceAttemptInfoService {
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);
  private readonly attemptId = signal<string | undefined>(undefined);
  readonly context = this.http.resource<AttemptDetail>(() => {
    const id = this.attemptId();
    return id ? attemptEndpoint(id) : undefined;
  });
  readonly correction = this.http.resource<Correction>(() => {
    const id = this.attemptId();
    return id
      ? {
          url: `${attemptEndpoint(id)}/correction`,
          headers: { 'Accept-Language': this.i18n.locale() },
        }
      : undefined;
  });
  readonly submission = this.http.resource<SubmissionMetadata>(() => {
    const id = this.attemptId();
    return id ? `${attemptEndpoint(id)}/submission` : undefined;
  });
  select(id: string): void {
    this.attemptId.set(id);
  }
}
