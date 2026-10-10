import { Injectable, inject } from '@angular/core';

import { Observable, map } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { HttpGenericService } from '../../../../core/http/http-generic.service';
import { ApiResponse } from '../../../../core/models/api-response.model';
import { AvatarService } from '../../../roadmap/data-access/avatar/avatar.service';
import { RankingDataPort } from '../ranking-data.port';
import { RankingView } from '../ranking.models';
import { BackendRankingView } from './backend-ranking.dto';
import { SelfProfile, toRankingView } from './ranking-mapper';

/** API prefix under `environment.apiUrl`: the gateway routes `/api/roadmap/**` to tpi-roadmap. */
const ROADMAP_API_PREFIX = '/roadmap';

/**
 * HTTP implementation of {@link RankingDataPort} against `tpi-roadmap` (HU-24, T-24.4). The
 * server decides the view by the session role and enforces anonymity (RF-RNK-03): this adapter
 * never trims rows, it only maps them (`ranking-mapper.ts`). Errors are left untouched for the
 * caller, which shows its error state.
 */
@Injectable()
export class HttpRankingAdapter extends RankingDataPort {
  private readonly http = inject(HttpGenericService);
  private readonly auth = inject(AuthService);
  private readonly avatars = inject(AvatarService);

  override getRanking(courseCohortId: string): Observable<RankingView> {
    return this.http
      .get<ApiResponse<BackendRankingView>>(
        `${ROADMAP_API_PREFIX}/courses/${courseCohortId}/ranking`,
      )
      .pipe(
        map((response: ApiResponse<BackendRankingView>) =>
          toRankingView(response.data, this.self()),
        ),
      );
  }

  /** The own row shows the session's name and the "My character" avatar. */
  private self(): SelfProfile {
    const user = this.auth.currentUser();
    return {
      id: user?.id ?? null,
      name: user?.firstName ?? '',
      lastName: user?.lastName ?? '',
      fileNumber: user?.legajo ?? '',
      avatar: this.avatars.avatar(),
    };
  }
}
