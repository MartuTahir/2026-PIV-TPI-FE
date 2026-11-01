import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/**
 * Help topics for concepts explained in roadmap screens and dialogs.
 * The texts live in the i18n dictionaries.
 * The evidence behind each text is documented in `help-sources.ts`.
 */
export const ROADMAP_HELP_TOPICS: Readonly<
  Record<
    | 'nodeName'
    | 'newChallenge'
    | 'availability'
    | 'challengeLimits'
    | 'livesPolicy'
    | 'allowedItems'
    | 'mandatoryNode'
    | 'nodeUnlockMatch'
    | 'requirementsPicker'
    | 'combineRequirements'
    | 'mentorGuide'
    | 'courseRoadmaps'
    | 'multipleRoadmaps'
    | 'nodeUnlockRules',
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
  newChallenge: {
    id: 'newChallenge',
    titleKey: 'entityEditor.help.newChallenge.title',
    stepKeys: [
      'entityEditor.help.newChallenge.step1',
      'entityEditor.help.newChallenge.step2',
      'entityEditor.help.newChallenge.step3',
    ],
  },
  availability: {
    id: 'availability',
    titleKey: 'entityEditor.help.availability.title',
    stepKeys: [
      'entityEditor.help.availability.step1',
      'entityEditor.help.availability.step2',
      'entityEditor.help.availability.step3',
    ],
  },
  challengeLimits: {
    id: 'challengeLimits',
    titleKey: 'entityEditor.help.challengeLimits.title',
    stepKeys: [
      'entityEditor.help.challengeLimits.step1',
      'entityEditor.help.challengeLimits.step2',
      'entityEditor.help.challengeLimits.step3',
    ],
  },
  livesPolicy: {
    id: 'livesPolicy',
    titleKey: 'entityEditor.help.livesPolicy.title',
    stepKeys: [
      'entityEditor.help.livesPolicy.step1',
      'entityEditor.help.livesPolicy.step2',
      'entityEditor.help.livesPolicy.step3',
    ],
  },
  allowedItems: {
    id: 'allowedItems',
    titleKey: 'entityEditor.help.allowedItems.title',
    stepKeys: [
      'entityEditor.help.allowedItems.step1',
      'entityEditor.help.allowedItems.step2',
      'entityEditor.help.allowedItems.step3',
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
  courseRoadmaps: {
    id: 'courseRoadmaps',
    titleKey: 'courseRoadmaps.help.roadmaps.title',
    stepKeys: ['courseRoadmaps.help.roadmaps.step1', 'courseRoadmaps.help.roadmaps.step2'],
  },
  nodeUnlockRules: {
    id: 'nodeUnlockRules',
    titleKey: 'entityEditor.help.nodeUnlockRules.title',
    stepKeys: [
      'entityEditor.help.nodeUnlockRules.step1',
      'entityEditor.help.nodeUnlockRules.step2',
      'entityEditor.help.nodeUnlockRules.step3',
    ],
  },
  multipleRoadmaps: {
    id: 'multipleRoadmaps',
    titleKey: 'courseRoadmaps.help.multiple.title',
    stepKeys: ['courseRoadmaps.help.multiple.step1', 'courseRoadmaps.help.multiple.step2'],
  },
};
