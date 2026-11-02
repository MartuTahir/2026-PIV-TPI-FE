/**
 * Turns serialized newline escapes into actual line breaks when a generated
 * text field contains no real line breaks. The guard preserves legitimate
 * source code and string literals that already use escaped newlines.
 * @param text text returned by the authoring copilot
 * @returns text with serialized line breaks restored when clearly escaped
 */
export function normalizeAuthoringText(text: string): string {
  if (/\r?\n/.test(text)) return text;
  return text.replace(/\\r\\n|\\n|\\r/g, match =>
    match === '\\r\\n' ? '\r\n' : match === '\\r' ? '\r' : '\n',
  );
}
