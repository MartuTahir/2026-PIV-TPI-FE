import type { HelpSources } from '../../core/ui/help-hint/help-hint.models';
import type { ROADMAP_HELP_TOPICS } from './help-topics';

const OWNER = 'defined by roadmap & entity editor team, 2026-10-30';

export const ROADMAP_HELP_SOURCES: Readonly<Record<keyof typeof ROADMAP_HELP_TOPICS, HelpSources>> =
  {
    newChallenge: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.ts (requestNewChallenge)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (entityEditor.newChallengeBody)',
      OWNER,
    ],
    availability: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.ts (availableFrom, availableUntil)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (entityEditor.windowHint)',
      OWNER,
    ],
    challengeLimits: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.ts (allowedRetries, timeLimitMinutes)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (entityEditor.challengeLimitsHint)',
      OWNER,
    ],
    livesPolicy: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.ts (livesPolicy, LivesPolicy enum)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (entityEditor.livesHint)',
      OWNER,
    ],
    allowedItems: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.ts (allowedItemsPicker, itemEffects)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (entityEditor.allowedItemsHint)',
      OWNER,
    ],
    mandatoryNode: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/ui/node-inspector/node-inspector.component.html (dataMandatory, mandatoryEditable)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (graphEditor.data.mandatoryHint, graphEditor.data.mandatoryFixed)',
      OWNER,
    ],
    nodeUnlockMatch: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/ui/node-inspector/node-inspector.component.html (active.op, matchChange)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (graphEditor.unlock.matchHelp)',
      OWNER,
    ],
    requirementsPicker: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/pages/requirements-picker-page/requirements-picker-page.component.html (page-head, heading, subtitle)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (requirementsPicker.subtitleNode, requirementsPicker.subtitleUnit)',
      OWNER,
    ],
    combineRequirements: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/pages/requirements-picker-page/requirements-picker-page.component.html (openCombine, requirements-combine-hint)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (requirementsPicker.groupHint, requirementsPicker.combine.hint)',
      OWNER,
    ],
    mapDrag: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/pages/course-map-page/course-map-page.component.html (dragHint)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (courseMap.dragHint)',
      OWNER,
    ],
    mapView: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/pages/course-map-page/course-map-page.component.html (mapHint, mapView)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (courseMap.mapHint)',
      OWNER,
    ],
    nodeDetail: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/pages/course-map-page/course-map-page.component.html (side-title, detail)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (courseMap.viewChallenge, courseMap.edit)',
      OWNER,
    ],
    unitDetail: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/pages/course-map-page/course-map-page.component.html (unitInCourses, side-note)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (courseMap.unitInCourses)',
      OWNER,
    ],
    mentorGuide: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/ui/mentor-editor/mentor-editor.component.html (mentor-title, intro, fixed)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (mentorEditor.intro, mentorEditor.fixed)',
      OWNER,
    ],
    courseRoadmaps: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/pages/course-roadmaps-page/course-roadmaps-page.component.html (roadmaps-heading, lead)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (courseRoadmaps.lead)',
      OWNER,
    ],
    nodeUnlockRules: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html (rulesPicker.hint, rulesPicker.newHint)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (entityEditor.rulesPicker.hint, entityEditor.rulesPicker.newHint)',
      OWNER,
    ],
    multipleRoadmaps: [
      '2026-PIV-TPI-FE:src/app/features/roadmap/pages/course-roadmaps-page/course-roadmaps-page.component.html (multiple.label, multiple.hint, multiple.needed)',
      '2026-PIV-TPI-FE:src/assets/i18n/es.json (courseRoadmaps.multiple.hint, courseRoadmaps.multiple.needed)',
      OWNER,
    ],
  };
