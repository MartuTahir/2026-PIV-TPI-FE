import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  TestsScope,
  buildTestsScope,
} from '../../challenges/practical-challenges/auto-grading/data-access/execution-target/execution-target.models';
import { PracticalChallengeDetail } from '../../challenges/practical-challenges/data-access/practical-challenges.models';
import { challengeEndpoint } from '../../challenges/practical-challenges/data-access/practical-challenges.service';

/**
 * Finds where the tests of a challenge live. The statistics endpoint of the Sandbox is keyed by the
 * repository and path of the tests, not by the id of the challenge, so the screen reads them from
 * the practical challenge (an endpoint the authoring screens already use).
 */
@Injectable({ providedIn: 'root' })
export class ChallengeTestsScopeService {
  private readonly http = inject(HttpGenericService);

  /**
   * @param challengeId challenge picked in the filter
   * @returns its tests scope, or `null` while the challenge has no GitHub repository
   */
  scopeOf(challengeId: string): Observable<TestsScope | null> {
    return this.http
      .get<Pick<PracticalChallengeDetail, 'repositoryUrl'>>(challengeEndpoint(challengeId), {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(map(challenge => buildTestsScope(challenge.repositoryUrl)));
  }
}
