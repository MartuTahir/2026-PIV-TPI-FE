import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { JsonPipe } from '@angular/common';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { ChallengesService } from '../../data-access/challenges.service';
import { Challenge } from '../../types/challenge-response';
import { MOCK_CHALLENGES } from '../../data-access/challenges.mock';
import { ChallengeCardComponent } from '../../components/challenge-card/challenge-card.component';

@Component({
  selector: 'app-challenge-list-page',
  standalone: true,
  imports: [
    JsonPipe,
    GenericEmptyState,
    GenericCallout,
    GenericButton,
    GenericSpinner,
    ChallengeCardComponent,
  ],
  templateUrl: './challenge-list-page.component.html',
  styleUrls: ['./challenge-list-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeListPageComponent {
  private readonly service = inject(ChallengesService);

  readonly itemsResource = this.service.items;

  /** Mock challenges representing user's own challenges */
  readonly myChallenges = signal<Challenge[]>(MOCK_CHALLENGES);
}
