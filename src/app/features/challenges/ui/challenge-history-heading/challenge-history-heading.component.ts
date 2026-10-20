import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBackLink, GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

@Component({
  selector: 'app-challenge-history-heading',
  imports: [GenericBackLink, GenericTitle, TPipe],
  template: `
    <div class="breadcrumbs">
      <generic-back-link
        [href]="backHref()"
        [label]="'challengeHistory.back' | t"
        (click)="$event.preventDefault(); back.emit()"
      />
    </div>
    <header>
      <generic-title [level]="1">{{ 'challengeHistory.title' | t }}</generic-title>
      @if (challengeTitle()) {
        <p>
          {{ challengeTitle() }}
          @if (version()) {
            · {{ version() }}
          }
          @if (challengeType()) {
            · {{ challengeType() }}
          }
        </p>
      }
    </header>
  `,
  styleUrl: './challenge-history-heading.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeHistoryHeadingComponent {
  readonly challengeTitle = input('');
  readonly version = input('');
  readonly challengeType = input('');
  readonly backHref = input('/challenges');
  readonly back = output<void>();
}
