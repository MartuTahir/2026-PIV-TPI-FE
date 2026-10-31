import type { Observable } from 'rxjs';
import { concatMap, defer, from, map, of, switchMap, tap, toArray } from 'rxjs';

import {
  isEditableActivity,
  withSubsections,
  type Activity,
  type Connection,
  type NewActivity,
  type Roadmap,
  type Section,
} from '../../roadmap/data-access/roadmap/roadmap.models';

/** The Roadmap operations needed after Courses has created the destination cohort. */
export interface CourseRoadmapClonePort {
  getRoadmap(courseCohortId: string): Observable<Roadmap>;
  addActivity(
    courseCohortId: string,
    sectionId: string,
    activity: NewActivity,
    sortOrder?: number,
  ): Observable<Activity>;
  addConnection(
    courseCohortId: string,
    nodeOriginId: string,
    nodeDestinationId: string,
  ): Observable<Connection>;
}

/** Exact identifiers produced by the Courses clone operation; labels and positions are never used. */
export interface CourseRoadmapCloneMaps {
  readonly sectionIds: ReadonlyMap<string, string>;
  readonly materialIds: ReadonlyMap<string, string>;
}

export interface CourseRoadmapCloneRequest extends CourseRoadmapCloneMaps {
  readonly originCohortId: string;
  readonly destinationCohortId: string;
}

/** One source element that could not be recreated without guessing an identifier. */
export type CourseRoadmapCloneOmission =
  | {
      readonly kind: 'section';
      readonly sourceSectionId: string;
      readonly sourceNodeId: string;
    }
  | {
      readonly kind: 'material';
      readonly sourceSectionId: string;
      readonly sourceNodeId: string;
      readonly sourceMaterialId: string;
    }
  | {
      readonly kind: 'connection';
      readonly sourceConnectionId: string;
      readonly sourceOriginNodeId: string;
      readonly sourceDestinationNodeId: string;
    };

/** Result of replaying an origin roadmap in a cloned cohort. */
export interface CourseRoadmapCloneResult {
  /** Exact source-node to created destination-node identifiers. */
  readonly nodeIds: ReadonlyMap<string, string>;
  readonly omissions: readonly CourseRoadmapCloneOmission[];
}

interface SourceNode {
  readonly section: Section;
  readonly activity: Activity;
}

/**
 * Takes one immutable read of the origin roadmap and recreates its editable nodes in the destination.
 * It deliberately accepts only exact id maps: a missing section or linked material is reported and
 * skipped, rather than pairing similarly named or similarly ordered data.
 */
export function cloneCourseRoadmap(
  port: CourseRoadmapClonePort,
  request: CourseRoadmapCloneRequest,
  originSnapshot?: Roadmap,
): Observable<CourseRoadmapCloneResult> {
  return defer(() => {
    const nodeIds = new Map<string, string>();
    const omissions: CourseRoadmapCloneOmission[] = [];

    return (originSnapshot ? of(originSnapshot) : port.getRoadmap(request.originCohortId)).pipe(
      switchMap(origin =>
        from(sourceNodes(origin)).pipe(
          concatMap(source => createNode(port, request, source, nodeIds, omissions)),
          toArray(),
          switchMap(() =>
            recreateConnections(port, request, origin.connections, nodeIds, omissions),
          ),
          map(() => ({ nodeIds, omissions })),
        ),
      ),
    );
  });
}

function sourceNodes(roadmap: Roadmap): SourceNode[] {
  return withSubsections(roadmap.sections).flatMap(section =>
    section.activities.filter(isEditableActivity).map(activity => ({ section, activity })),
  );
}

function createNode(
  port: CourseRoadmapClonePort,
  request: CourseRoadmapCloneRequest,
  source: SourceNode,
  nodeIds: Map<string, string>,
  omissions: CourseRoadmapCloneOmission[],
): Observable<Activity | null> {
  const destinationSectionId = request.sectionIds.get(source.section.id);
  if (!destinationSectionId) {
    omissions.push({
      kind: 'section',
      sourceSectionId: source.section.id,
      sourceNodeId: source.activity.id,
    });
    return from([null]);
  }

  const destinationMaterialId = source.activity.contentId
    ? request.materialIds.get(source.activity.contentId)
    : undefined;
  if (source.activity.contentId && !destinationMaterialId) {
    omissions.push({
      kind: 'material',
      sourceSectionId: source.section.id,
      sourceNodeId: source.activity.id,
      sourceMaterialId: source.activity.contentId,
    });
    return from([null]);
  }

  return port
    .addActivity(
      request.destinationCohortId,
      destinationSectionId,
      cloneActivity(source.activity, destinationMaterialId),
      source.activity.sortOrder,
    )
    .pipe(tap(created => nodeIds.set(source.activity.id, created.id)));
}

function recreateConnections(
  port: CourseRoadmapClonePort,
  request: CourseRoadmapCloneRequest,
  connections: readonly Connection[],
  nodeIds: ReadonlyMap<string, string>,
  omissions: CourseRoadmapCloneOmission[],
): Observable<unknown[]> {
  return from(connections).pipe(
    concatMap(connection => {
      const originId = nodeIds.get(connection.nodeOriginId);
      const destinationId = nodeIds.get(connection.nodeDestinationId);
      if (!originId || !destinationId) {
        omissions.push({
          kind: 'connection',
          sourceConnectionId: connection.id,
          sourceOriginNodeId: connection.nodeOriginId,
          sourceDestinationNodeId: connection.nodeDestinationId,
        });
        return from([null]);
      }
      return port.addConnection(request.destinationCohortId, originId, destinationId);
    }),
    toArray(),
  );
}

function cloneActivity(activity: Activity, contentId: string | undefined): NewActivity {
  if (!isEditableActivity(activity)) {
    throw new Error('Only editable roadmap activities can be cloned.');
  }
  return {
    name: activity.name,
    type: activity.type,
    isMandatory: activity.isMandatory,
    ...(activity.allowedItemEffects
      ? { allowedItemEffects: [...activity.allowedItemEffects] }
      : {}),
    ...(activity.allowedRetries !== undefined ? { allowedRetries: activity.allowedRetries } : {}),
    ...(activity.description !== undefined ? { description: activity.description } : {}),
    ...(activity.difficulty !== undefined ? { difficulty: activity.difficulty } : {}),
    ...(activity.resourceUrl !== undefined ? { resourceUrl: activity.resourceUrl } : {}),
    ...(activity.resourceType !== undefined ? { resourceType: activity.resourceType } : {}),
    ...(activity.challengeId !== undefined ? { challengeId: activity.challengeId } : {}),
    ...(activity.livesPolicy !== undefined ? { livesPolicy: activity.livesPolicy } : {}),
    ...(activity.available !== undefined ? { available: activity.available } : {}),
    ...(activity.iconKey !== undefined ? { iconKey: activity.iconKey } : {}),
    positionX: activity.positionX,
    positionY: activity.positionY,
    ...(activity.biome !== undefined ? { biome: activity.biome } : {}),
    ...(activity.availableFrom !== undefined ? { availableFrom: activity.availableFrom } : {}),
    ...(activity.availableUntil !== undefined ? { availableUntil: activity.availableUntil } : {}),
    ...(activity.timeLimitMinutes !== undefined
      ? { timeLimitMinutes: activity.timeLimitMinutes }
      : {}),
    ...(activity.usesAi !== undefined ? { usesAi: activity.usesAi } : {}),
    ...(contentId !== undefined ? { contentId } : {}),
  };
}
