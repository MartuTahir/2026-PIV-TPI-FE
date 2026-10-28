/**
 * Scheme the macOS app registers (it runs the attempt in a native microVM). The Windows and Linux
 * launcher has its own, so a computer with both opens each link in the right app.
 */
export const VM_URI_SCHEME = 'tpi-assessment-vm';

/** Opens the macOS app without a code: an app already linked to the attempt reopens its session. */
export const VM_OPEN_URI = `${VM_URI_SCHEME}://open`;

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
