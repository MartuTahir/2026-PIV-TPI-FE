import { describe, expect, it } from 'vitest';

import es from '../../../../../assets/course-create/plantilla-curso.es.json';
import en from '../../../../../assets/course-create/plantilla-curso.en.json';
import pt from '../../../../../assets/course-create/plantilla-curso.pt.json';
import { parseCourseImport } from './course-import.parser';

/** Contract: each shipped template is a valid import, and all three describe the same course. */
describe('course import templates', () => {
  it.each([
    ['es', es],
    ['en', en],
    ['pt', pt],
  ])('the %s template parses without errors or warnings', (_lang, template) => {
    const result = parseCourseImport(JSON.stringify(template));
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('the three templates have the same canonical document', () => {
    const spanish = parseCourseImport(JSON.stringify(es)).document;
    const english = parseCourseImport(JSON.stringify(en)).document;
    const portuguese = parseCourseImport(JSON.stringify(pt)).document;

    expect(english).not.toBeNull();
    expect(spanish).toEqual(english);
    expect(portuguese).toEqual(english);
  });
});
