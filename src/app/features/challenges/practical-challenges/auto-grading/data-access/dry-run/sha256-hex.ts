/**
 * SHA-256 of a text as lowercase hex. It hashes the UTF-8 bytes, the same ones the Sandbox hashes
 * for `config_sha256`, so the two values can be compared.
 * @param text text to hash
 * @returns the 64 lowercase hex characters of the digest
 */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}
