import type { HelpTopic } from '../../../../core/ui/help-hint/help-hint.models';

/** General capture guidance complements, rather than replaces, the per-event explanations. */
export const EVIDENCE_HELP_TOPICS: Readonly<Record<'capture', HelpTopic>> = {
  capture: {
    id: 'attemptEvidenceCapture',
    titleKey: 'evidencePanel.help.capture.title',
    stepKeys: [
      'evidencePanel.help.capture.step1',
      'evidencePanel.help.capture.step2',
      'evidencePanel.help.capture.step3',
    ],
  },
};
