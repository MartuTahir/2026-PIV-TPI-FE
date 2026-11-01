import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/**
 * Help topics for concepts explained in roadmap screens and dialogs.
 * The texts live in the i18n dictionaries.
 * The evidence behind each text is documented in `help-sources.ts`.
 */
export const ROADMAP_HELP_TOPICS: Readonly<
  Record<
    | 'nodeName'
    | 'mandatoryNode'
    | 'nodeUnlockMatch'
    | 'requirementsPicker'
    | 'combineRequirements'
    | 'mentorGuide'
    | 'multipleRoadmaps',
    HelpTopic
  >
> = {
  nodeName: {
    id: 'nodeName',
    titleKey: 'roadmap.help.nodeName.title',
    stepKeys: [
      'roadmap.help.nodeName.step1',
      'roadmap.help.nodeName.step2',
      'roadmap.help.nodeName.step3',
    ],
  },
  mandatoryNode: {
    id: 'mandatoryNode',
    titleKey: 'graphEditor.help.mandatoryNode.title',
    stepKeys: [
      'graphEditor.help.mandatoryNode.step1',
      'graphEditor.help.mandatoryNode.step2',
      'graphEditor.help.mandatoryNode.step3',
    ],
  },
  nodeUnlockMatch: {
    id: 'nodeUnlockMatch',
    titleKey: 'graphEditor.help.nodeUnlockMatch.title',
    stepKeys: [
      'graphEditor.help.nodeUnlockMatch.step1',
      'graphEditor.help.nodeUnlockMatch.step2',
      'graphEditor.help.nodeUnlockMatch.step3',
    ],
  },
  requirementsPicker: {
    id: 'requirementsPicker',
    titleKey: 'requirementsPicker.help.requirements.title',
    stepKeys: [
      'requirementsPicker.help.requirements.step1',
      'requirementsPicker.help.requirements.step2',
      'requirementsPicker.help.requirements.step3',
    ],
  },
  combineRequirements: {
    id: 'combineRequirements',
    titleKey: 'requirementsPicker.help.combine.title',
    stepKeys: [
      'requirementsPicker.help.combine.step1',
      'requirementsPicker.help.combine.step2',
      'requirementsPicker.help.combine.step3',
    ],
  },
  mentorGuide: {
    id: 'mentorGuide',
    titleKey: 'mentorEditor.help.guide.title',
    stepKeys: ['mentorEditor.help.guide.step1', 'mentorEditor.help.guide.step2'],
  },
  multipleRoadmaps: {
    id: 'multipleRoadmaps',
    titleKey: 'courseRoadmaps.help.multiple.title',
    stepKeys: ['courseRoadmaps.help.multiple.step1', 'courseRoadmaps.help.multiple.step2'],
  },
};
