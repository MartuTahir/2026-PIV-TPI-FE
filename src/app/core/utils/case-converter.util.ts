/**
 * Converts a string from camelCase to snake_case.
 */
export const camelToSnake = (str: string): string =>
  str.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);

/**
 * Converts a string from snake_case to camelCase.
 */
export const snakeToCamel = (str: string): string =>
  str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());

/**
 * Recursively transforms keys of an object using the provided key mapping function.
 */
export const transformKeys = (obj: any, keyMapFn: (key: string) => string): any => {
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(item => transformKeys(item, keyMapFn));
  }

  const transformedObj: Record<string, any> = {};
  for (const key of Object.keys(obj)) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      const transformedKey = keyMapFn(key);
      transformedObj[transformedKey] = transformKeys(obj[key], keyMapFn);
    }
  }
  return transformedObj;
};
