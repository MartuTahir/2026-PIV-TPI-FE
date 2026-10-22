import type { Provider } from '@angular/core';

import { InMemorySandboxExecutionsAdapter } from './data-access/in-memory-sandbox-executions.adapter';
import { SandboxExecutionsPort } from './data-access/sandbox-executions.port';

/**
 * Providers of the teacher executions screen. The port is bound in this one place.
 *
 * TODO(#575): confirmar contrato. The listing endpoint of tpi-sandbox#575 does not exist yet, so the
 * screen runs on sample data. When it ships, this is the single line to change:
 *
 *   { provide: SandboxExecutionsPort, useClass: HttpSandboxExecutionsAdapter }
 *
 * `HttpSandboxExecutionsAdapter` already speaks the real regrade (PR 574) and statistics (PR 579).
 */
export const SANDBOX_EXECUTIONS_PROVIDERS: Provider[] = [
  { provide: SandboxExecutionsPort, useClass: InMemorySandboxExecutionsAdapter },
];
