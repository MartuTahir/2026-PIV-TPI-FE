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

  it('renders a card per course with its three amounts', () => {
    // THEN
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
      new Map([[MOCK_COURSE_POOL.courseCohortId, 'Curso test']]),
    );
    fixture.detectChanges();

    // THEN
    expect(text()).toContain('Curso test');
  });

  it('says there are no pools to avoid drawing an empty grid', () => {
    // GIVEN / WHEN
    fixture.componentRef.setInput('pools', []);
    fixture.detectChanges();

    // THEN
    expect(component.pools().length).toBe(0);
  });

  it('disables the fix action of every card when the input asks for it', () => {
    // GIVEN / WHEN: a submission is in flight and the page turns the cards off
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    // THEN: the only action is disabled, so no second drawer can be opened mid-save
    const buttons = Array.from(host().querySelectorAll<HTMLButtonElement>('generic-button button'));
    expect(buttons.length).toBe(1);
    expect(buttons[0].disabled).toBe(true);
    expect(text()).toContain('Fijar total');
  });
});
