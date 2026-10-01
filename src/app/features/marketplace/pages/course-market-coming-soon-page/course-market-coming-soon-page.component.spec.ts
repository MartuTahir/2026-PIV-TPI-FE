import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { CourseCohortDetail } from '../../../courses/data-access/cohort-detail.models';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { CourseMarketComingSoonPageComponent } from './course-market-coming-soon-page.component';

const contextStub: Pick<CourseMarketContextService, 'cohortResource'> = {
  cohortResource: () =>
    ({
      hasValue: (): boolean => true,
      value: (): CourseCohortDetail => ({
        id: 'c-1',
        courseBaseId: 'base-1',
        courseBaseName: 'Programación IV',
        status: 'ACTIVE',
        startDate: '2026-03-01',
        endDate: '2026-07-31',
      }),
    }) as unknown as ReturnType<CourseMarketContextService['cohortResource']>,
};

describe('CourseMarketComingSoonPageComponent', () => {
  let fixture: ComponentFixture<CourseMarketComingSoonPageComponent>;

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CourseMarketComingSoonPageComponent],
      providers: [
        provideRouter([]),
        { provide: CourseMarketContextService, useValue: contextStub },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CourseMarketComingSoonPageComponent);
    fixture.componentRef.setInput('courseId', 'c-1');
  });

  it('keeps the hub header of the course', () => {
    fixture.detectChanges();

    expect(element().querySelector('app-course-market-header')?.textContent).toContain(
      'Programación IV',
    );
  });

  it('shows the section copy from the route data, with a way back to the vitrina', () => {
    fixture.componentRef.setInput('title', 'Subastas: próximamente en este curso');
    fixture.componentRef.setInput('description', 'Todavía no hay subastas.');
    fixture.detectChanges();

    expect(element().textContent).toContain('Subastas: próximamente en este curso');
    expect(element().textContent).toContain('Todavía no hay subastas.');
    const back = element().querySelector('generic-empty-state generic-button');
    expect(back?.textContent).toContain('Ir a la vitrina');
  });

  it('falls back to a generic copy when the route binds undefined', () => {
    fixture.componentRef.setInput('title', undefined);
    fixture.detectChanges();

    expect(element().textContent).toContain('Próximamente en este curso');
  });
});
