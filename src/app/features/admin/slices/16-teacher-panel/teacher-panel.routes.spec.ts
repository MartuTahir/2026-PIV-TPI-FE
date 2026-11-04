import { Route } from '@angular/router';

import { TEACHER_PANEL_ROUTES } from './teacher-panel.routes';

describe('TEACHER_PANEL_ROUTES (the panel of a professor, outside the Backoffice)', () => {
  const children = (): Route[] => TEACHER_PANEL_ROUTES[0].children ?? [];

  it('teacherPanelRoutes_courseInTheUrl_redirectsToTheTabOfThatCourse', () => {
    // GIVEN / WHEN
    const course = children().find(route => route.path === ':courseId');

    // THEN: old links and the home of the professor land on the panel inside the course
    expect(course?.redirectTo).toBe('/courses/:courseId/teacher-panel');
    expect(course?.canMatch?.length).toBe(1);
  });

  it('teacherPanelRoutes_withoutCourse_keepsThePickerAndOpensTheTabOfThePickedCourse', () => {
    // GIVEN / WHEN
    const picker = children().find(route => route.path === '');

    // THEN
    expect(picker?.loadComponent).toBeDefined();
    expect(picker?.data).toEqual({ pickerOpensCourseTab: true });
  });
});
