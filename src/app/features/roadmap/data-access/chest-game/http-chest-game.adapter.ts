import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { ApiResponse } from '../../../../core/models/api-response.model';
import type {
  ChestAttempt,
  ChestAttemptDetails,
  ChestAttemptState,
  ChestGame,
  ChestPickResult,
  ChestReward,
  ChestRewardStatus,
  ChestStartResult,
  StudentChestStatus,
} from '../../domain/chest-game';

interface BackendCardView {
  id: string;
  symbol: string;
}

interface BackendAttemptOpened {
  attempt_id: string;
  cards: BackendCardView[];
}

interface BackendCardsDealt {
  card_count: number;
}

interface BackendRewardView {
  status: ChestRewardStatus;
  amount?: number | null;
  balance_after?: number | null;
}

interface BackendCardPicked {
  state: ChestAttemptState;
  symbol: string;
  reward: BackendRewardView;
}

interface BackendAttemptStatus {
  state: ChestAttemptState;
  reward: BackendRewardView;
}

function toChestReward(reward: BackendRewardView): ChestReward {
  return {
    status: reward.status,
    amount:
      reward.amount !== null && reward.amount !== undefined ? Number(reward.amount) : reward.amount,
    balance_after:
      reward.balance_after !== null && reward.balance_after !== undefined
        ? Number(reward.balance_after)
        : undefined,
  };
}

/**
 * Authoritative HTTP adapter for the roadmap matching chest game.
 * Communicates with tpi-roadmap endpoints via API Gateway.
 */
@Injectable({
  providedIn: 'root',
})
export class HttpChestGame implements ChestGame {
  private readonly http = inject(HttpClient);

  private basePath(courseId: string): string {
    return `/api/roadmap/courses/${encodeURIComponent(courseId)}/chest-game/attempts`;
  }

  async open(courseId: string): Promise<ChestAttempt> {
    const res = await firstValueFrom(
      this.http.post<ApiResponse<BackendAttemptOpened>>(this.basePath(courseId), {}),
    );
    return {
      attempt_id: res.data.attempt_id,
      cards: res.data.cards,
    };
  }

  async begin(courseId: string, attemptId: string): Promise<ChestStartResult> {
    const res = await firstValueFrom(
      this.http.post<ApiResponse<BackendCardsDealt>>(
        `${this.basePath(courseId)}/${encodeURIComponent(attemptId)}/start`,
        {},
      ),
    );
    return {
      card_count: res.data.card_count,
    };
  }

  async pick(courseId: string, attemptId: string, index: number): Promise<ChestPickResult> {
    const res = await firstValueFrom(
      this.http.post<ApiResponse<BackendCardPicked>>(
        `${this.basePath(courseId)}/${encodeURIComponent(attemptId)}/picks`,
        { index },
      ),
    );
    return {
      state: res.data.state,
      symbol: res.data.symbol,
      reward: toChestReward(res.data.reward),
    };
  }

  async getAttempt(courseId: string, attemptId: string): Promise<ChestAttemptDetails> {
    const res = await firstValueFrom(
      this.http.get<ApiResponse<BackendAttemptStatus>>(
        `${this.basePath(courseId)}/${encodeURIComponent(attemptId)}`,
      ),
    );
    return {
      state: res.data.state,
      reward: toChestReward(res.data.reward),
    };
  }

  async getStatus(courseId: string): Promise<StudentChestStatus> {
    const res = await firstValueFrom(
      this.http.get<ApiResponse<StudentChestStatus>>(
        `/api/roadmap/courses/${encodeURIComponent(courseId)}/chest-game/status`,
      ),
    );
    return res.data;
  }

  close(_courseId: string, _attemptId: string): void {
    // No-op: abandoned or resolved attempts have no negative side-effects on backend.
  }
}
