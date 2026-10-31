/** Builds navigation within the student's course market. */
export function injectStudentMarketLink(): (
  courseId: string,
  ...path: (string | number)[]
) => string[] {
  return (courseId, ...path) => ['/courses', courseId, 'market', ...path.map(String)];
}
