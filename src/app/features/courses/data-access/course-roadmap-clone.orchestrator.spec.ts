import { firstValueFrom, of } from 'rxjs';

import type {
  Activity,
  Connection,
  NewActivity,
  Roadmap,
} from '../../roadmap/data-access/roadmap/roadmap.models';

import {
  cloneCourseRoadmap,
  type CourseRoadmapClonePort,
} from './course-roadmap-clone.orchestrator';

const originRoadmap: Roadmap = {
  courseCohortId: 'origin',
  name: 'Origin',
  sections: [
    {
      id: 'section-origin',
      name: 'Unit 1',
      xpThreshold: 0,
      order: 1,
      activities: [
        {
          id: 'theory-origin',
          name: 'Read first',
          type: 'theory',
          isMandatory: true,
          contentId: 'material-origin',
          positionX: 10,
          positionY: 20,
          sortOrder: 3,
        },
        {
          id: 'challenge-origin',
          name: 'Challenge',
          type: 'practical-challenge',
          isMandatory: true,
          challengeId: 'challenge-kept',
          positionX: 30,
          positionY: 40,
          sortOrder: 7,
        },
      ],
    },
  ],
  connections: [
    {
      id: 'connection-origin',
      nodeOriginId: 'theory-origin',
      nodeDestinationId: 'challenge-origin',
    },
  ],
};

class RoadmapPortStub implements CourseRoadmapClonePort {
  getRoadmapCalls = 0;
  readonly created: {
    cohortId: string;
    sectionId: string;
    activity: NewActivity;
    sortOrder?: number;
  }[] = [];
  readonly connections: { cohortId: string; originId: string; destinationId: string }[] = [];

  getRoadmap(): ReturnType<CourseRoadmapClonePort['getRoadmap']> {
    this.getRoadmapCalls += 1;
    return of(originRoadmap);
  }

  addActivity(
    cohortId: string,
    sectionId: string,
    activity: NewActivity,
    sortOrder?: number,
  ): ReturnType<CourseRoadmapClonePort['addActivity']> {
    this.created.push({ cohortId, sectionId, activity, sortOrder });
    return of({ ...activity, id: `created-${this.created.length}`, positionX: 0, positionY: 0 });
  }

  addConnection(
    cohortId: string,
    originId: string,
    destinationId: string,
  ): ReturnType<CourseRoadmapClonePort['addConnection']> {
    this.connections.push({ cohortId, originId, destinationId });
    return of({
      id: `connection-${this.connections.length}`,
      nodeOriginId: originId,
      nodeDestinationId: destinationId,
    });
  }
}

describe('cloneCourseRoadmap', () => {
  it('uses only exact section and material ids while preserving source node order', async () => {
    const port = new RoadmapPortStub();

    const result = await firstValueFrom(
      cloneCourseRoadmap(port, {
        originCohortId: 'origin',
        destinationCohortId: 'destination',
        sectionIds: new Map([['section-origin', 'section-destination']]),
        materialIds: new Map([['material-origin', 'material-destination']]),
      }),
    );

    expect(port.created).toEqual([
      jasmine.objectContaining({
        cohortId: 'destination',
        sectionId: 'section-destination',
        sortOrder: 3,
        activity: jasmine.objectContaining({ contentId: 'material-destination' }),
      }),
      jasmine.objectContaining({ sortOrder: 7 }),
    ]);
    expect(result.nodeIds).toEqual(
      new Map([
        ['theory-origin', 'created-1'],
        ['challenge-origin', 'created-2'],
      ]),
    );
  });

  it('reuses challenge ids and recreates dependencies with destination node ids', async () => {
    const port = new RoadmapPortStub();

    await firstValueFrom(
      cloneCourseRoadmap(port, {
        originCohortId: 'origin',
        destinationCohortId: 'destination',
        sectionIds: new Map([['section-origin', 'section-destination']]),
        materialIds: new Map([['material-origin', 'material-destination']]),
      }),
    );

    expect(port.created[1]?.activity.challengeId).toBe('challenge-kept');
    expect(port.connections).toEqual([
      { cohortId: 'destination', originId: 'created-1', destinationId: 'created-2' },
    ]);
  });

  it('skips a node with an unmapped material and its dependency', async () => {
    const port = new RoadmapPortStub();

    const result = await firstValueFrom(
      cloneCourseRoadmap(port, {
        originCohortId: 'origin',
        destinationCohortId: 'destination',
        sectionIds: new Map([['section-origin', 'section-destination']]),
        materialIds: new Map(),
      }),
    );

    expect(port.created.map(created => created.activity.name)).toEqual(['Challenge']);
    expect(port.connections).toEqual([]);
    expect(result.omissions).toEqual([
      {
        kind: 'material',
        sourceSectionId: 'section-origin',
        sourceNodeId: 'theory-origin',
        sourceMaterialId: 'material-origin',
      },
      {
        kind: 'connection',
        sourceConnectionId: 'connection-origin',
        sourceOriginNodeId: 'theory-origin',
        sourceDestinationNodeId: 'challenge-origin',
      },
    ]);
  });

  it('does not infer destination ids when the maps are empty', async () => {
    const port = new RoadmapPortStub();

    const result = await firstValueFrom(
      cloneCourseRoadmap(port, {
        originCohortId: 'origin',
        destinationCohortId: 'destination',
        sectionIds: new Map(),
        materialIds: new Map(),
      }),
    );

    expect(port.created).toEqual([]);
    expect(port.connections).toEqual([]);
    expect(result.omissions).toEqual([
      { kind: 'section', sourceSectionId: 'section-origin', sourceNodeId: 'theory-origin' },
      { kind: 'section', sourceSectionId: 'section-origin', sourceNodeId: 'challenge-origin' },
      {
        kind: 'connection',
        sourceConnectionId: 'connection-origin',
        sourceOriginNodeId: 'theory-origin',
        sourceDestinationNodeId: 'challenge-origin',
      },
    ]);
  });

  it('replays the snapshot captured before the course clone without reading the origin again', async () => {
    const port = new RoadmapPortStub();

    await firstValueFrom(
      cloneCourseRoadmap(
        port,
        {
          originCohortId: 'origin',
          destinationCohortId: 'destination',
          sectionIds: new Map([['section-origin', 'section-destination']]),
          materialIds: new Map([['material-origin', 'material-destination']]),
        },
        originRoadmap,
      ),
    );

    expect(port.getRoadmapCalls).toBe(0);
  });
});
