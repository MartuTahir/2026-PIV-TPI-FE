import { Injectable, inject } from '@angular/core';
import { HttpContext } from '@angular/common/http';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';

import { PRACTICAL_CHALLENGE_API_PATH } from './practical-challenges.service';

/**
 * Practical environment of the platform: the desktop app (IDE) a student runs in Docker to solve
 * practical challenges. It is ONE image for every practical challenge, whatever its type or
 * language: the backend answers the global `app.assessment.desktop.image-ref`, the same value the
 * pairing-codes answer carries, so a course can offer the download before any attempt exists.
 */
export interface PracticalEnvironment {
  /**
   * Pinned image (`<repository>@sha256:<64 hex>`, or a bare `sha256:<64 hex>` for a local image in
   * demos). `null` while the team has not published it yet.
   */
  readonly imageRef: string | null;
}

/**
 * Endpoint of the practical environment. It is public like the launch scripts: the image is not a
 * secret (every pairing answer carries it) and the web reads it without an attempt.
 * @returns the assessment environment endpoint
 */
export const practicalEnvironmentEndpoint = (): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/public/assessment/environment`;

/**
 * Reads the practical environment of the platform once. It is asked the first time the course
 * offers the download, never on every screen: the image only changes when the team publishes a
 * new desktop build, and the value is cached for the session. A read that fails stays quiet (the
 * screen explains it inline) and `reload()` retries it.
 */
@Injectable({ providedIn: 'root' })
export class PracticalEnvironmentService {
  private readonly httpService = inject(HttpGenericService);
  private readonly quiet = (): HttpContext => new HttpContext().set(SKIP_ERROR_TOAST, true);

  /** Practical environment as the backend describes it. */
  readonly environment = this.httpService.resource<PracticalEnvironment>(() => ({
    url: practicalEnvironmentEndpoint(),
    context: this.quiet(),
  }));

  /** Reads the environment again, used by the retry action. */
  reload(): void {
    this.environment.reload();
  }
}
