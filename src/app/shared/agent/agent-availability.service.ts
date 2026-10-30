import { HttpContext } from '@angular/common/http';
import { computed, inject, Injectable, Signal } from '@angular/core';

import { HttpGenericService } from '../../core/http';
import { SKIP_ERROR_TOAST } from '../../core/interceptors/auth.interceptor';

/** What llm-service answers about the agent of a course. */
interface AgentAvailability {
  readonly available: boolean;
}

/**
 * Whether the course @agente can be mentioned (2026-10-29): the teacher can turn it off, and then
 * the chat and the forums stop offering it.
 */
@Injectable({ providedIn: 'root' })
export class AgentAvailabilityService {
  private readonly http = inject(HttpGenericService);

  /**
   * Whether the agent of a course answers its mentions. Only a confirmed `available: true` offers
   * it: while it reads, and when the read fails, the agent is not offered, so a teacher's switch
   * holds even when llm-service cannot answer. llm-service also discards a mention of a turned off
   * agent typed by hand.
   *
   * @param courseId the course (cohort), or `undefined` when there is none
   */
  availability(courseId: () => string | undefined): Signal<boolean> {
    const resource = this.http.resource<AgentAvailability>(() => {
      const id = courseId();
      return id
        ? {
            url: `/llm/courses/${encodeURIComponent(id)}/agent/availability`,
            context: new HttpContext().set(SKIP_ERROR_TOAST, true),
          }
        : undefined;
    });
    return computed(() => resource.hasValue() && resource.value()?.available === true);
  }
}
