import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  GenericCallout,
  GenericCodeBlock,
  GenericSpinner,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { MonacoDiffEditorComponent } from '../../../ui/monaco/monaco-diff-editor.component';
import { summarizeGradingYamlDiff } from '../../data-access/grading-diff.util';

/**
 * Counter behind the unique ids of the section headings, so several panels never
 * share an id and each `aria-labelledby` points at its own title.
 */
let nextPanelId = 0;

/*
 * HU-9.3-T4 ("enable Publish only with a 100/100 dry-run of the current configuration,
 * with the reason as text") is not implemented yet. It consumes the outcome of the
 * dry-run that HU-9.2-T8 ("Probar con la solución modelo") produces, and that screen does
 * not exist in this branch: there is no "Probar" button and no client for
 * `POST /api/sandbox/executions/dry-run` + polling of `GET /executions/dry-run/{id}`.
 * Building the guard before its source would hardcode an invented contract, so it waits
 * for HU-9.2-T8.
 */

/**
 * Presentational content of the "Ver YAML y cambios" side panel (HU-9.3-T3).
 *
 * It shows the YAML compiled from the working copy and, when the branch already has a
 * committed `tests/grading.yml`, the difference against it with the Monaco diff viewer.
 * The change also carries a textual summary of added and removed lines, so it is
 * readable by a screen reader and never relies on the coloured gutter alone.
 */
@Component({
  selector: 'app-grading-yaml-panel',
  standalone: true,
  imports: [
    GenericCallout,
    GenericCodeBlock,
    GenericSpinner,
    GenericText,
    GenericTitle,
    MonacoDiffEditorComponent,
    TPipe,
  ],
  templateUrl: './grading-yaml-panel.component.html',
  styleUrl: './grading-yaml-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradingYamlPanelComponent {
  /** Compiled YAML of the working copy, as it would be sent to the Sandbox. */
  readonly compiledYaml = input.required<string>();

  /**
   * `tests/grading.yml` already committed in the branch, or null when the file does not
   * exist yet. The comparison is only offered when it is present.
   */
  readonly publishedYaml = input<string | null>(null);

  /** Id of the "compiled YAML" heading, unique per panel instance. */
  readonly yamlTitleId = `grading-yaml-panel-${nextPanelId}-yaml-title`;

  /** Id of the "changes" heading, unique per panel instance. */
  readonly diffTitleId = `grading-yaml-panel-${nextPanelId++}-diff-title`;

  /** Whether a published version exists, so the panel explains the difference. */
  readonly hasPublishedVersion = computed(() => this.publishedYaml() !== null);

  /** Added and removed line counts shown as text next to the comparison. */
  readonly lineSummary = computed(() =>
    summarizeGradingYamlDiff(this.publishedYaml(), this.compiledYaml()),
  );
}
