import type { HelpTopic } from '../../core/ui/help-hint/help-hint.models';

/**
 * Help topics for concepts explained in roadmap screens and dialogs.
 * The texts live in the i18n dictionaries.
 * The evidence behind each text is documented in `help-sources.ts`.
 */
export const ROADMAP_HELP_TOPICS: Readonly<
  Record<
    | 'newChallenge'
    | 'availability'
    | 'challengeLimits'
    | 'livesPolicy'
    | 'allowedItems'
    | 'mandatoryNode'
    | 'nodeUnlockMatch'
    | 'requirementsPicker'
    | 'combineRequirements'
    | 'mapDrag'
    | 'mapView'
    | 'nodeDetail'
    | 'unitDetail'
    | 'mentorGuide'
    | 'courseRoadmaps'
    | 'multipleRoadmaps'
    | 'nodeUnlockRules',
    HelpTopic
  >
> = {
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
  mapDrag: {
    id: 'mapDrag',
    titleKey: 'courseMap.help.dragHint.title',
    stepKeys: [
      'courseMap.help.dragHint.step1',
      'courseMap.help.dragHint.step2',
      'courseMap.help.dragHint.step3',
    ],
  },
  mapView: {
    id: 'mapView',
    titleKey: 'courseMap.help.mapView.title',
    stepKeys: [
      'courseMap.help.mapView.step1',
      'courseMap.help.mapView.step2',
      'courseMap.help.mapView.step3',
    ],
  },
  nodeDetail: {
    id: 'nodeDetail',
    titleKey: 'courseMap.help.nodeDetail.title',
    stepKeys: [
      'courseMap.help.nodeDetail.step1',
      'courseMap.help.nodeDetail.step2',
      'courseMap.help.nodeDetail.step3',
    ],
  },
  unitDetail: {
    id: 'unitDetail',
    titleKey: 'courseMap.help.unitDetail.title',
    stepKeys: [
      'courseMap.help.unitDetail.step1',
      'courseMap.help.unitDetail.step2',
      'courseMap.help.unitDetail.step3',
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
