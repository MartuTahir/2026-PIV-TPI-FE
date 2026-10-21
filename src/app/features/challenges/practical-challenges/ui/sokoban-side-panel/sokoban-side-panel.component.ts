import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButton, GenericIcon, GenericProgress } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { SokobanAttemptState, SokobanGate } from '../../data-access/sokoban.models';

/** A gate of the list with its resolved flag already worked out. */
interface PanelGate {
  readonly gate: SokobanGate;
  readonly solved: boolean;
}

/**
 * The single side panel of the Sokoban screen: the title with the restart
 * action, the list of code blocks and the informative score.
 *
 * Every block says whether it is solved with an icon, a word and a different
 * edge (solid or dashed), never with color alone. The list names the topic and
 * the statement of each block; the snippet a student sent is not part of the
 * attempt state the server returns, so it cannot be shown here.
 */
@Component({
  selector: 'app-sokoban-side-panel',
  imports: [GenericButton, GenericIcon, GenericProgress, TPipe],
  templateUrl: './sokoban-side-panel.component.html',
  styleUrl: './sokoban-side-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SokobanSidePanelComponent {
  /** State returned by the server. */
  readonly state = input.required<SokobanAttemptState>();
  /** Gates of the level, in the order they are listed. */
  readonly gates = input.required<readonly SokobanGate[]>();
  /** Disables the restart action while a request is in flight. */
  readonly busy = input(false);
  /** The student asked to restart the level. */
  readonly resetRequested = output<void>();

  readonly items = computed<readonly PanelGate[]>(() => {
    const unlocked = new Set(this.state().unlockedGateIds);
    return this.gates().map(gate => ({ gate, solved: unlocked.has(gate.id) }));
  });
}
