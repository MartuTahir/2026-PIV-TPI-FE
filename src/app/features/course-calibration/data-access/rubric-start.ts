import { RubricStart } from './authoring-flow.store';

/** The fields shared by a course rubric pack and a platform rubric template. */
interface RubricLike {
  id: string;
  name: string;
  version: number;
  dimensions?:
    | readonly {
        label: string | null;
        criterion: string | null;
        weight: number | null;
      }[]
    | null;
}

/**
 * @returns a rubric as a starting point of the flow: name, weight and description of each
 *   criterion (an old rubric without weights starts at 0 and the teacher adjusts them)
 */
export function rubricStartOf(rubric: RubricLike): RubricStart {
  return {
    id: rubric.id,
    name: rubric.name,
    version: rubric.version,
    criteria: (rubric.dimensions ?? []).map(item => ({
      name: item.label ?? '',
      weight: item.weight ?? 0,
      description: item.criterion ?? '',
    })),
  };
}
