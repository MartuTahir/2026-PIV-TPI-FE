import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import { ConfidenceLabel } from '../../evidence-panel.models';

/** DSH-006: what each label means. */
export const CONFIDENCE_LABELS: Readonly<Record<ConfidenceLabel, string>> = {
  ATTESTED: 'Comprobado por el servidor',
  CORROBORATED: 'Coincide con evidencia comprobada',
  CLIENT_REPORTED: 'Declarado por el equipo del alumno',
};

/**
 * DSH-006: what each label cannot prove. A panel lies most easily right here, so
 * CORROBORATED is spelled out as a cross-check, not as a truth.
 */
export const CONFIDENCE_EXPLANATIONS: Readonly<Record<ConfidenceLabel, string>> = {
  ATTESTED: 'El servidor lo observó directamente. No dice nada sobre la intención del alumno.',
  CORROBORATED:
    'Cruza una declaración del equipo con evidencia comprobada. Es un cruce de fuentes, no una verdad.',
  CLIENT_REPORTED:
    'Lo declaró el equipo del alumno y no fue verificado por el servidor por sí solo.',
};

/** Institutional tone of a label. It is only a reinforcement, never the message (DSH-009). */
const CONFIDENCE_TONES: Readonly<Record<ConfidenceLabel, 'green' | 'gold' | 'neutral'>> = {
  ATTESTED: 'green',
  CORROBORATED: 'gold',
  CLIENT_REPORTED: 'neutral',
};

/**
 * Presents a confidence label with its text, an icon and an explanation, never by
 * colour alone (DSH-006, DSH-009).
 */
@Component({
  selector: 'app-confidence-label',
  imports: [GenericBadge],
  template: `
    <span class="confidence" [attr.title]="explanationText()">
      <generic-badge [tone]="tone()" appearance="outline" size="sm">
        {{ labelText() }}
      </generic-badge>
      <span class="confidence__hint" aria-hidden="true">ℹ</span>
      <span class="confidence__explanation">{{ explanationText() }}</span>
    </span>
  `,
  styles: `
    .confidence {
      display: inline-flex;
      flex-direction: column;
      gap: 0.125rem;
    }
    .confidence__hint {
      color: var(--tpi-text-secondary, #4b5563);
    }
    .confidence__explanation {
      color: var(--tpi-text-secondary, #4b5563);
      font-size: 0.75rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfidenceLabelComponent {
  /** The label to present. */
  readonly label = input.required<ConfidenceLabel>();

  /**
   * The backend's own explanation of the label (CON-500), authoritative when
   * present: a CORROBORATED item names the rule that matched it, which the
   * static text cannot know. Falls back to the local text when absent.
   */
  readonly explanation = input<string | null>(null);

  /** Human-readable text of the label. */
  readonly labelText = (): string => CONFIDENCE_LABELS[this.label()] ?? this.label();

  /** What the label means and what it cannot prove. */
  readonly explanationText = (): string =>
    this.explanation() ?? CONFIDENCE_EXPLANATIONS[this.label()] ?? '';

  /** Institutional tone of the label. */
  readonly tone = (): 'green' | 'gold' | 'neutral' => CONFIDENCE_TONES[this.label()] ?? 'neutral';
}
