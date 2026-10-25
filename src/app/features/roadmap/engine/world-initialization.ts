import { isAssetLoadCancelled } from './asset-load-cancelled';

/** One rejection boundary for all awaited engine loads: cancellation is neither ready nor failed. */
export async function completeWorldInitialization(
  initialization: Promise<void>,
  onReady: () => void,
  onError: (error: unknown) => void,
): Promise<void> {
  try {
    await initialization;
    onReady();
  } catch (error) {
    if (!isAssetLoadCancelled(error)) onError(error);
  }
}
