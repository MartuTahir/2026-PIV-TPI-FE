/**
 * Converts a string from camelCase to snake_case.
 */
export const camelToSnake = (str: string): string =>
  str.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);

/**
 * Converts a string from snake_case to camelCase.
 */
export const snakeToCamel = (str: string): string =>
  str.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());

/**
 * Recursively transforms keys of an object using the provided key mapping function.
 */
export const transformKeys = (obj: unknown, keyMapFn: (key: string) => string): unknown => {
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map((item: unknown) => transformKeys(item, keyMapFn));
  }

  const record = obj as Record<string, unknown>;
  const transformedObj: Record<string, unknown> = {};
  for (const key of Object.keys(record)) {
    if (Object.prototype.hasOwnProperty.call(record, key)) {
      const transformedKey = keyMapFn(key);
      transformedObj[transformedKey] = transformKeys(record[key], keyMapFn);
    }
  }
  return transformedObj;
};
