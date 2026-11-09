import type { GenericIconName } from '@2026-p4-fe/ui';

/**
 * One thing the person can talk to in the floating assistant (the course agent, the help bot).
 * The shell draws it; it knows nothing about how the answers are produced. Every text arrives
 * already translated.
 */
export interface AssistantChatTarget {
  /** Stable id, handed back through `activeId`. */
  readonly id: string;
  /** Name on its button of the selector. Short: "Material", "Ayuda". */
  readonly label: string;
  /** Heading of the panel while this target is active. */
  readonly title: string;
  /** Line under the heading: what this target answers. */
  readonly legend: string;
  /** Name read before each of its answers, for screen readers: "Ayuda". */
  readonly author: string;
  readonly icon: GenericIconName;
  /** Title and body of the empty log: what it answers and what it does not. */
  readonly emptyTitle: string;
  readonly emptyBody: string;
  /** Questions offered as buttons in the empty log; one press asks it. */
  readonly examples: readonly string[];
  readonly placeholder: string;
  readonly maxLength: number;
  /** Selectable. A target that is not stays in the selector, disabled, saying why. */
  readonly available: boolean;
  /** Why it cannot be picked now; shown under the selector when `available` is false. */
  readonly unavailableReason?: string;
}

/** One line of the log. */
export interface AssistantChatMessage {
  readonly id: string;
  /** `me` is the person; `them` is the active target. */
  readonly from: 'me' | 'them';
  readonly text: string;
}

/** A failure of the last question, told under the log. */
export interface AssistantChatNotice {
  readonly tone: 'info' | 'warning' | 'danger';
  readonly text: string;
}
