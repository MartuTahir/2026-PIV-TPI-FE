import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { API } from '../../../../../core/config/api.config';
import { HttpGenericService } from '../../../../../core/http';

import { AdminUser } from '../../../data-access/admin-users.model';
import { TeacherPanel, teacherPanelEndpoint } from './teacher-panel.models';

/**
 * Data access of the teacher panel (HU12). The backend scopes the answer to the caller: an ADMIN
 * reads any course, and a PROFESSOR only their own (everything else is a 403 with no data).
 */
@Injectable({ providedIn: 'root' })
export class TeacherPanelService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Panel of the course returned by `courseId`, re-read whenever it changes. A blank or missing
   * id keeps the resource idle, so nothing is requested until there is a course to ask for.
   * Resources must be created from an injection context (e.g. a component field initializer).
   *
   * @param courseId reactive source of the course id, usually a route param signal
   */
  panelResource(courseId: () => string | undefined): HttpResourceRef<TeacherPanel | undefined> {
    return this.httpService.resource<TeacherPanel>(() => {
      const id = courseId()?.trim();
      return id ? teacherPanelEndpoint(id) : undefined;
    });
  }

  /**
   * Users directory of T01, to put a name, an email and a legajo to the ids of the panel. One call
   * for the whole directory, not one per student. Only an ADMIN or a GESTOR may read it, so for
   * anyone else it fails and the panel falls back to showing ids.
   *
   * @param enabled reactive switch; while false nothing is requested
   */
  directoryResource(enabled: () => boolean): HttpResourceRef<AdminUser[] | undefined> {
    return this.httpService.resource<AdminUser[]>(() => (enabled() ? API.users : undefined));
  }
}
