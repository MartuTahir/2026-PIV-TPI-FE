type UnionToIntersection<Union> = (Union extends unknown ? (part: Union) => void : never) extends (
  part: infer Intersection,
) => void
  ? Intersection
  : never;

/**
 * Merges the dictionaries of a language (the core one and its scopes) into one nested object.
 * A group may be spread over several of them, so groups are merged key by key.
 * @param parts the nested dictionaries; a later one wins on a repeated key
 * @returns one dictionary with the keys of all of them
 */
export function mergeDictionaries<Parts extends readonly object[]>(
  ...parts: Parts
): UnionToIntersection<Parts[number]> {
  const merged: Record<string, unknown> = {};
  for (const part of parts) mergeInto(merged, part as Record<string, unknown>);
  return merged as UnionToIntersection<Parts[number]>;
}

function mergeInto(target: Record<string, unknown>, source: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(source)) {
    const current = target[key];
    if (isGroup(value)) {
      const group: Record<string, unknown> = isGroup(current) ? current : {};
      target[key] = group;
      mergeInto(group, value);
    } else {
      target[key] = value;
    }
  }
}

function isGroup(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
