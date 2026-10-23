import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { StatementViewComponent } from '../statement-view/statement-view.component';

export interface ArcadeQuestionSignView {
  readonly index: number;
  readonly statement: string;
  readonly content:
    | {
        readonly kind: 'choices';
        readonly entries: readonly {
          readonly letter: string;
          readonly label: string;
          readonly near: boolean;
          readonly chosen: boolean;
        }[];
      }
    | {
        readonly kind: 'delivery';
        readonly entries: readonly {
          readonly letter: string;
          readonly label: string;
          readonly carried: string;
          readonly near: boolean;
          readonly chosen: boolean;
        }[];
      }
    | {
        readonly kind: 'order';
        readonly entries: readonly { readonly item: string; readonly collected: boolean }[];
      }
    | {
        readonly kind: 'bridge';
        readonly segments: readonly {
          readonly before: string;
          readonly gap: string | null;
          readonly near: boolean;
          /** The gap's color, shared with its plank and its hole. */
          readonly color?: string;
        }[];
        /** The planks each hole can take, so the options of every gap are read in one place. */
        readonly options?: readonly {
          readonly gap: number;
          readonly color: string;
          readonly words: readonly string[];
        }[];
      }
    | {
        readonly kind: 'cloze';
        readonly segments: readonly {
          readonly before: string;
          readonly gap: string | null;
          readonly near: boolean;
        }[];
        /** The answers the doors of the blank in reach give, so each letter says what it answers. */
        readonly choices?: readonly {
          readonly letter: string;
          readonly label: string;
          readonly near: boolean;
          readonly chosen: boolean;
        }[];
      };
}

import { TPipe } from '../../../../../core/i18n';
@Component({
  selector: 'app-arcade-question-sign',
  imports: [StatementViewComponent, TPipe],
  templateUrl: './arcade-question-sign.component.html',
  styleUrl: './arcade-question-sign.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArcadeQuestionSignComponent {
  readonly view = input.required<ArcadeQuestionSignView>();
}
