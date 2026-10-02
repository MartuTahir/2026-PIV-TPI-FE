import {
  backendNodeToActivity,
  backendProgressToProgress,
  backendRoadmapToRoadmap,
  backendRulesToNodeRules,
  backendNodeTypeToFront,
  frontNodeTypeToBackend,
  toBackendNodeBody,
  toBackendRulesBody,
  toBackendSectionBody,
  toNodeBlockReason,
} from './roadmap-mapper';
import type { NodeBlockReason } from '../roadmap/roadmap.models';
import { BackendNodeProgressView, BackendRoadmapResponse } from './backend-roadmap.dto';

describe('roadmap-mapper', () => {
  it('translates every front node type to its backend counterpart', () => {
    expect(frontNodeTypeToBackend('theory')).toBe('CONTENT');
    expect(frontNodeTypeToBackend('theoretical-challenge')).toBe('THEORETICAL_CHALLENGE');
    expect(frontNodeTypeToBackend('practical-challenge')).toBe('PRACTICAL_CHALLENGE');
    expect(frontNodeTypeToBackend('boss')).toBe('EXAM');
    expect(frontNodeTypeToBackend('milestone')).toBe('UNIT');
  });

  it('translates every backend node type back to its front counterpart', () => {
    expect(backendNodeTypeToFront('CONTENT')).toBe('theory');
    expect(backendNodeTypeToFront('THEORETICAL_CHALLENGE')).toBe('theoretical-challenge');
    expect(backendNodeTypeToFront('PRACTICAL_CHALLENGE')).toBe('practical-challenge');
    expect(backendNodeTypeToFront('EXAM')).toBe('boss');
    expect(backendNodeTypeToFront('UNIT')).toBe('milestone');
  });

  it('maps a backend node to a front activity with backend defaults', () => {
    const activity = backendNodeToActivity({
      id: 'n-1',
      type: 'THEORETICAL_CHALLENGE',
      name: 'Quiz',
      sortOrder: 1,
      mandatory: true,
      challengeId: 'ch-1',
      lifeRecovery: true,
    });

    expect(activity).toEqual({
      id: 'n-1',
      name: 'Quiz',
      type: 'theoretical-challenge',
      isMandatory: true,
      allowedRetries: 0,
      challengeId: 'ch-1',
      positionX: 0,
      positionY: 0,
      prerequisiteMode: 'AND',
      lifeRecovery: true,
      available: true,
    });
  });

  it('keeps the backend availability flag when present', () => {
    const activity = backendNodeToActivity({
      id: 'n-1',
      type: 'CONTENT',
      name: 'Intro',
      sortOrder: 1,
      mandatory: false,
      available: false,
    });

    expect(activity.available).toBe(false);
  });

  it('keeps the backend prerequisite mode when present', () => {
    const activity = backendNodeToActivity({
      id: 'n-1',
      type: 'CONTENT',
      name: 'Intro',
      sortOrder: 0,
      mandatory: false,
      prerequisiteMode: 'OR',
    });

    expect(activity.prerequisiteMode).toBe('OR');
  });

  it('rebuilds sections and connections from a backend roadmap', () => {
    const dto: BackendRoadmapResponse = {
      id: 'r-1',
      courseId: 'c-1',
      archived: false,
      sections: [
        {
          id: 's-1',
          name: 'Unit',
          sortOrder: 1,
          nodes: [
            {
              id: 'n-1',
              type: 'CONTENT',
              name: 'Intro',
              sortOrder: 1,
              mandatory: false,
            },
            {
              id: 'n-2',
              type: 'EXAM',
              name: 'Final',
              sortOrder: 2,
              mandatory: true,
              prerequisiteMode: 'OR',
              prerequisiteNodeIds: ['n-1'],
            },
          ],
        },
      ],
    };

    const roadmap = backendRoadmapToRoadmap('c-1', dto);

    expect(roadmap.courseCohortId).toBe('c-1');
    expect(roadmap.name).toBe('c-1');
    expect(roadmap.sections[0]?.order).toBe(1);
    expect(roadmap.sections[0]?.activities.map(activity => activity.id)).toEqual(['n-1', 'n-2']);
    expect(roadmap.connections).toEqual([
      { id: 'n-1->n-2', nodeOriginId: 'n-1', nodeDestinationId: 'n-2' },
    ]);
    expect(roadmap.archived).toBe(false);
  });

  it('arrives without edges while the backend omits prerequisiteNodeIds', () => {
    const roadmap = backendRoadmapToRoadmap('c-1', {
      id: 'r-1',
      courseId: 'c-1',
      archived: false,
      sections: [
        {
          id: 's-1',
          name: 'Unit',
          sortOrder: 1,
          nodes: [{ id: 'n-1', type: 'CONTENT', name: 'Intro', sortOrder: 1, mandatory: false }],
        },
      ],
    });

    expect(roadmap.connections).toEqual([]);
  });

  it('builds backend section and node bodies with known fields only', () => {
    expect(toBackendSectionBody('Unit', 2)).toEqual({ name: 'Unit', sortOrder: 2 });
    expect(
      toBackendNodeBody(
        { name: 'Lab', type: 'practical-challenge', isMandatory: true, allowedRetries: 2 },
        1,
      ),
    ).toEqual({
      type: 'PRACTICAL_CHALLENGE',
      name: 'Lab',
      sortOrder: 1,
      mandatory: true,
    });
    expect(toBackendRulesBody('OR', ['n-1'])).toEqual({ mode: 'OR', prerequisiteNodeIds: ['n-1'] });
  });

  it('falls back to the requested ids when the rules response omits them', () => {
    expect(
      backendRulesToNodeRules(
        'n-2',
        { mode: 'AND', prerequisiteNodeIds: undefined as unknown as string[] },
        ['n-1'],
      ),
    ).toEqual({
      nodeId: 'n-2',
      mode: 'AND',
      prerequisiteNodeIds: ['n-1'],
    });
  });

  describe('progress block reason (HU-14)', () => {
    const progressWith = (
      node: BackendNodeProgressView,
    ): ReturnType<typeof backendProgressToProgress> =>
      backendProgressToProgress({
        studentId: 'stu-1',
        courseId: 'c-1',
        xpTotal: 0,
        currentLives: 3,
        nodes: [node],
      });

    const known: NodeBlockReason[] = [
      'not_enrolled',
      'course_archived',
      'content_not_read',
      'prerequisite_pending',
      'no_lives',
      'node_unavailable',
    ];
    for (const reason of known) {
      it(`keeps the known reason ${reason} on a locked node`, () => {
        expect(
          progressWith({ nodeId: 'n-1', status: 'locked', blockReason: reason }).nodes,
        ).toEqual([{ nodeId: 'n-1', status: 'locked', blockReason: reason }]);
      });
    }

    it('maps an unrecognized reason to unknown instead of breaking', () => {
      expect(
        progressWith({ nodeId: 'n-1', status: 'locked', blockReason: 'other_group' }).nodes,
      ).toEqual([{ nodeId: 'n-1', status: 'locked', blockReason: 'unknown' }]);
    });

    it('leaves the reason absent when the backend sends null or omits it', () => {
      expect(progressWith({ nodeId: 'n-1', status: 'locked', blockReason: null }).nodes[0]).toEqual(
        { nodeId: 'n-1', status: 'locked' },
      );
      expect(progressWith({ nodeId: 'n-1', status: 'locked' }).nodes[0]).toEqual({
        nodeId: 'n-1',
        status: 'locked',
      });
    });

    it('drops the reason on enabled and completed nodes', () => {
      expect(
        progressWith({ nodeId: 'n-1', status: 'enabled', blockReason: 'no_lives' }).nodes[0],
      ).toEqual({ nodeId: 'n-1', status: 'enabled' });
      expect(progressWith({ nodeId: 'n-2', status: 'completed' }).nodes[0]).toEqual({
        nodeId: 'n-2',
        status: 'completed',
      });
    });

    it('translates single values', () => {
      expect(toNodeBlockReason(undefined)).toBeUndefined();
      expect(toNodeBlockReason(null)).toBeUndefined();
      expect(toNodeBlockReason('no_lives')).toBe('no_lives');
      expect(toNodeBlockReason('')).toBe('unknown');
    });
  });
});
