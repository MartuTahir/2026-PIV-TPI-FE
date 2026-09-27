import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { JsonPipe } from '@angular/common';

import { GenericButton, GenericCallout, GenericEmptyState, GenericSpinner } from '@2026-p4-fe/ui';

import { ChallengesService } from '../../data-access/challenges.service';

@Component({
  selector: 'app-challenge-detail-page',
  standalone: true,
  imports: [JsonPipe, GenericEmptyState, GenericCallout, GenericButton, GenericSpinner],
  templateUrl: './challenge-detail-page.component.html',
  styleUrls: ['./challenge-detail-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeDetailPageComponent {
  private readonly service = inject(ChallengesService);

  readonly challengeId = input<string>();
  readonly itemsResource = this.service.items;
}
