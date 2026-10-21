/** The size the user picked, if it's one of `options` and different from `current`; `null` otherwise. */
export function pickPageSize(
  options: readonly number[],
  current: number,
  requestedId: string,
): number | null {
  const size = Number(requestedId);
  return options.includes(size) && size !== current ? size : null;
}
