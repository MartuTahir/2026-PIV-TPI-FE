import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { CalibrationResource, coursePath, QUIET_WIRE, safe } from './course-calibration-api';
import { ContextEstimate, EvaluatorSkill, EvaluatorSkillContent } from './evaluator-skills.models';

/**
 * Model name the estimate is asked for. A teacher cannot read which model the course evaluator
 * uses (that endpoint is admin only), and the server only changes how it counts: an exact
 * tokenizer for GPT-like names, about four characters per token for anything else. The screen
 * says the count is approximate when `exact_tokenizer` comes back false.
 */
export const ESTIMATE_MODEL = 'course-evaluator';

/**
 * The evaluator skills of a course and the context they add to a calibration. The panel that uses
 * them explains every failure, so none of them raises the global error toast.
 */
@Injectable({ providedIn: 'root' })
export class CourseEvaluatorSkillsService {
  private readonly http = inject(HttpGenericService);

  /** @param courseId course cohort, or undefined to stay idle @returns every skill, with `is_active` */
  courseSkillsResource(courseId: () => string | undefined): CalibrationResource<EvaluatorSkill[]> {
    return safe(
      this.http.resource<EvaluatorSkill[]>(() => {
        const id = courseId();
        return id
          ? { url: `${coursePath(id)}/evaluator-skills`, context: QUIET_WIRE.context }
          : undefined;
      }),
    );
  }

  /** @param when whether to read now @returns the skills catalog the teacher may pick from */
  catalogResource(when: () => boolean): CalibrationResource<EvaluatorSkill[]> {
    return safe(
      this.http.resource<EvaluatorSkill[]>(() =>
        when() ? { url: '/llm/evaluator-skills', context: QUIET_WIRE.context } : undefined,
      ),
    );
  }

  /**
   * Replaces the active skills of the course: the next calibration uses exactly these. A key the
   * catalog does not have answers 422 `UNKNOWN_SKILL_KEY`.
   */
  saveCourseSkills(
    courseId: string,
    activeSkillKeys: readonly string[],
  ): Observable<EvaluatorSkill[]> {
    return this.http.put<EvaluatorSkill[]>(
      `${coursePath(courseId)}/evaluator-skills`,
      { active_skill_keys: activeSkillKeys },
      QUIET_WIRE,
    );
  }

  /** @param skillKey a skill @returns the text it adds to the evaluator prompt */
  content(skillKey: string): Observable<EvaluatorSkillContent> {
    return this.http.get<EvaluatorSkillContent>(
      `/llm/evaluator-skills/${encodeURIComponent(skillKey)}/content`,
      QUIET_WIRE,
    );
  }

  /**
   * @param components each part of the context by name (its text)
   * @returns the tokens of each part, the total and the server's limit
   */
  estimate(components: Readonly<Record<string, string>>): Observable<ContextEstimate> {
    return this.http.post<ContextEstimate>('/llm/evaluator-skill-context/estimate', components, {
      ...QUIET_WIRE,
      params: { model: ESTIMATE_MODEL },
    });
  }
}
