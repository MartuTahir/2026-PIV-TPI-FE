import { DestroyRef, Injector, Signal, effect, untracked } from '@angular/core';

/** What `reloadAfterWrite` needs from a resource: `HttpResourceRef` and `SafeResource` both fit. */
export interface ReloadableResource {
  readonly isLoading: Signal<boolean>;
  reload(): boolean;
}

/** `RuntimeError.code` of NG0205, which Angular does not export. */
const INJECTOR_ALREADY_DESTROYED = -205;

/** Resources already waiting for their load to end: a second write must not queue a second read. */
const waiting = new WeakSet<ReloadableResource>();

/**
 * Reads a resource again after a write. Angular's `reload()` does nothing while the resource is
 * loading (it returns `false`), and that load may have left before the write: it would land the old
 * value and nothing would correct it until the next poll. In that case the read is asked again as
 * soon as the current load ends. Writes that land during one load share that single read.
 *
 * @param resource what to read again
 * @param injector the component's, so a pending read ends with it
 */
export function reloadAfterWrite(resource: ReloadableResource, injector: Injector): void {
  if (resource.reload() || !untracked(resource.isLoading) || waiting.has(resource)) return;
  // A late write answer can arrive after its component is gone: a destroyed injector refuses `get`
  // (NG0205) and `onDestroy` (NG0911), and an `effect` would have nowhere to live.
  let destroyRef: DestroyRef;
  try {
    destroyRef = injector.get(DestroyRef);
  } catch (error) {
    // Only the destroyed injector is expected here (Angular's INJECTOR_ALREADY_DESTROYED, -205);
    // anything else must not vanish silently, so it goes on to the caller.
    if (isInjectorDestroyedError(error)) return;
    throw error;
  }
  if (destroyRef.destroyed) return;
  waiting.add(resource);
  try {
    // A watcher that dies with its injector, even before it first runs, must not leave the
    // resource marked as waiting.
    const forget = destroyRef.onDestroy(() => waiting.delete(resource));
    const watcher = effect(
      () => {
        if (resource.isLoading()) return;
        watcher.destroy();
        waiting.delete(resource);
        forget();
        untracked(() => resource.reload());
      },
      { injector },
    );
  } catch (error) {
    // No watcher was set up, so nothing would ever clear the mark: later writes must still read.
    waiting.delete(resource);
    throw error;
  }
}

function isInjectorDestroyedError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === INJECTOR_ALREADY_DESTROYED
  );
}
