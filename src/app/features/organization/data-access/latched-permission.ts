import { Signal, inject, linkedSignal } from '@angular/core';

import { UserCapabilitiesService } from '../../../core/services/user-capabilities.service';

/**
 * A permission check that keeps its last answer while the capability snapshot is being read again.
 *
 * After every Users mutation the app refreshes that snapshot, and until it is back `can()` answers
 * `false` for platform capabilities (fail closed). A screen gated on it would flash "no access" and
 * rebuild itself, losing its scroll, filters and chosen area. The answer only changes once the new
 * snapshot is ready, so a real revocation still takes effect. Call it in an injection context.
 */
export function latched(read: () => boolean): Signal<boolean> {
  const capabilities = inject(UserCapabilitiesService);
  return linkedSignal<{ ready: boolean; value: boolean }, boolean>({
    source: () => ({ ready: capabilities.state() === 'ready', value: read() }),
    computation: (next, previous) => (next.ready ? next.value : (previous?.value ?? next.value)),
  });
}
