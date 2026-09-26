import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';

import { CourseDetailPageComponent } from './course-detail-page.component';

describe('CourseDetailPageComponent', () => {
  let fixture: ComponentFixture<CourseDetailPageComponent>;
  let compiled: HTMLElement;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CourseDetailPageComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(CourseDetailPageComponent);
    fixture.componentRef.setInput('courseId', 'cohort-101');
    fixture.detectChanges();
    compiled = fixture.nativeElement as HTMLElement;
  });

  it('renders the cohort identifier from the route parameter', () => {
    expect(compiled.querySelector('h2')?.textContent).toContain('Detalle del Curso / Cohorte');
    expect(compiled.querySelector('.context')?.textContent).toContain('cohort-101');
  });

  it('navigates back to Mis Cursos', () => {
    let navigatedUrl: unknown[] = [];
    router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
      navigatedUrl = [...commands];
      return Promise.resolve(true);
    };

    fixture.debugElement
      .queryAll(By.css('generic-button'))
      .find(btn => (btn.nativeElement as HTMLElement).textContent?.includes('Volver a Mis Cursos'))
      ?.triggerEventHandler('click', undefined);

    expect(navigatedUrl).toEqual(['/courses']);
  });

  it('navigates to the official roster view of the cohort', () => {
    let navigatedUrl: unknown[] = [];
    router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
      navigatedUrl = [...commands];
      return Promise.resolve(true);
    };

    fixture.debugElement
      .queryAll(By.css('generic-button'))
      .find(btn =>
        (btn.nativeElement as HTMLElement).textContent?.includes('Ver padrón de la cohorte'),
      )
      ?.triggerEventHandler('click', undefined);

    expect(navigatedUrl).toEqual(['/courses', 'cohort-101', 'roster']);
  });
});
