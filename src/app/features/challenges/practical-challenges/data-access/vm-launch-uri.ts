/**
 * Scheme the macOS app registers (it runs the attempt in a microVM, without Docker). The container app
 * of Windows and Linux has its own, so a computer with both opens each link in the right one.
 */
export const VM_URI_SCHEME = 'tpi-assessment-vm';

/**
 * The link that opens the macOS app on the attempt: the pairing link of the code with the macOS app's
 * scheme, the same rewrite the backend applies for that app. The code is the same for every app.
 * @param launchUri the pairing link the backend sent with the code
 * @returns the macOS link, or null when the backend sent no usable link
 */
export function vmLaunchUri(launchUri: string | null | undefined): string | null {
  const separator = launchUri?.indexOf('://') ?? -1;
  return launchUri && separator > 0 ? `${VM_URI_SCHEME}${launchUri.slice(separator)}` : null;
}
