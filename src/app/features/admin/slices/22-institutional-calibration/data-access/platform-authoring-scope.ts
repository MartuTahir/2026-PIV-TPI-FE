import { inject, Provider, signal } from '@angular/core';

import {
  AUTHORING_SCOPE,
  AuthoringScope,
  PLATFORM_SCOPE,
} from '../../../../course-calibration/data-access/authoring-scope';
import { RubricTemplatesService } from '../../21-rubric-templates/data-access/rubric-templates.service';
import { INSTITUTIONAL_CALIBRATION_PATH } from './institutional-calibration-view';

/**
 * The admin builds with the teacher's screens: the rubric is the institutional template and its
 * cases the institutional golden set (`/admin/rubric-authoring/*`, llm-service P8).
 *
 * @returns the platform scope, for the admin's routes
 */
export function platformAuthoringScope(): Provider {
  return {
    provide: AUTHORING_SCOPE,
    useFactory: (): AuthoringScope => ({
      id: signal(PLATFORM_SCOPE).asReadonly(),
      platform: true,
      rubrics: inject(RubricTemplatesService).templatesResource(),
      templates: null,
      hubLink: signal([INSTITUTIONAL_CALIBRATION_PATH]).asReadonly(),
    }),
  };
}
