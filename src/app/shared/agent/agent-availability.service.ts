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
   * Whether the agent of a course answers its mentions. False while it reads, so a turned off
   * agent never shows up for a moment; true when the read fails, as it was before the switch.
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
    return computed(() => {
      if (resource.error()) {
        return true;
      }
      return resource.hasValue() ? (resource.value()?.available ?? true) : false;
    });
  }
}
