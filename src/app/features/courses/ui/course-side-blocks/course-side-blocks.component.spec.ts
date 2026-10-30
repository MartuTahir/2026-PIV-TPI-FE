import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseSideBlocksComponent } from './course-side-blocks.component';

describe('CourseSideBlocksComponent', () => {
  let fixture: ComponentFixture<CourseSideBlocksComponent>;
  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CourseSideBlocksComponent],
      providers: [provideRouter([]), provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(CourseSideBlocksComponent);
    fixture.componentRef.setInput('courseId', 'c-1');
  });

  it('summarizes the attendance and the challenges', () => {
    fixture.componentRef.setInput('attendance', { percent: 86 });
    fixture.componentRef.setInput('grade', {
      passed: 5,
      pendingCorrection: 1,
      challenges: new Array(9).fill({}),
    });
    fixture.detectChanges();

    expect(text()).toContain('86%');
    expect(text()).toContain('5 de 9');
    expect(text()).toContain('Pendientes de corrección');
  });

  it('leaves the summary out when its sources did not answer, and keeps the links', () => {
    fixture.detectChanges();

    expect(text()).not.toContain('Mi cursada');
    const links = (fixture.nativeElement as HTMLElement).querySelectorAll('a');
    expect(Array.from(links).map(link => link.getAttribute('href'))).toEqual([
      '/roadmap/play/c-1',
      '/courses/c-1/market/inventory/equipment',
      '/roadmap/badges/c-1',
    ]);
  });
});
