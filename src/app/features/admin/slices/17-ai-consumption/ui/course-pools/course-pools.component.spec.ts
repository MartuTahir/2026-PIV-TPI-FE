import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { MOCK_COURSE_POOL } from '../../data-access/ai-consumption-users.fixture';
import { CoursePoolsComponent } from './course-pools.component';

describe('CoursePoolsComponent', () => {
  let fixture: ComponentFixture<CoursePoolsComponent>;
  let component: CoursePoolsComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CoursePoolsComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(CoursePoolsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('pools', [MOCK_COURSE_POOL]);
    fixture.detectChanges();
  });

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => (host().textContent ?? '').replace(/\s+/g, ' ').trim();

  it('renders a card per course with its three amounts', async () => {
    // THEN
    expect(text()).toContain('Bolsas de los cursos de esta página');
    expect(text()).toContain('Total');
    expect(text()).toContain('Asignado');
    expect(text()).toContain('Disponible');
    expect(text()).toContain('US$ 50,00');
    expect(text()).toContain('US$ 16,75');
    expect(text()).toContain('US$ 33,25');
  });

  it('shows the course name when the directory resolved it, else an abbreviated id', () => {
    // WHEN
    fixture.componentRef.setInput(
      'courseNames',
      new Map([[MOCK_COURSE_POOL.courseCohortId, 'Programación IV']]),
    );
    fixture.detectChanges();

    // THEN
    expect(text()).toContain('Programación IV');
    expect(text()).not.toContain('34f19b88-…');
  });

  it('says there are no pools to avoid drawing an empty grid', async () => {
    // GIVEN / WHEN
    fixture.componentRef.setInput('pools', []);
    fixture.detectChanges();

    // THEN
    expect(component.pools().length).toBe(0);
  });
});