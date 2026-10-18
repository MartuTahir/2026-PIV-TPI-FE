import { vi } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RecentCourseCard } from '../../data-access/dashboard-home.models';
import { RecentCoursesComponent } from './recent-courses.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('RecentCoursesComponent', () => {
  let fixture: ComponentFixture<RecentCoursesComponent>;

  const courses: readonly RecentCourseCard[] = [
    { cohortId: 'cohort-msi', name: 'Metodología de Sistemas II', period: 'mar 2026 – jul 2026' },
    { cohortId: 'cohort-gds', name: 'Gestión de Desarrollo de Software', period: '' },
  ];

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function navButtons(): HTMLButtonElement[] {
    return [...element().querySelectorAll<HTMLButtonElement>('.recent-nav button')];
  }

  async function render(list: readonly RecentCourseCard[]): Promise<void> {
    fixture.componentRef.setInput('courses', list);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RecentCoursesComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(RecentCoursesComponent);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders one card per course, without a period', async () => {
    await render(courses);

    expect(element().querySelectorAll('.recent-card').length).toBe(2);
    expect(element().textContent).toContain('Metodología de Sistemas II');
    expect(element().querySelector('.recent-period')).toBeNull();
  });

  it('emits the cohort id of the clicked card', async () => {
    await render(courses);
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe(id => opened.push(id));

    const buttons = element().querySelectorAll<HTMLElement>('.recent-card .enter button');
    buttons[1].click();

    expect(opened).toEqual(['cohort-gds']);
  });

  it('names the scroll buttons on the inner button for screen readers', async () => {
    await render(courses);

    expect(navButtons().map(button => button.getAttribute('aria-label'))).toEqual([
      'Cursos anteriores',
      'Cursos siguientes',
    ]);
  });

  it('shows the empty state without courses', async () => {
    await render([]);

    expect(element().querySelector('generic-empty-state')).not.toBeNull();
    expect(element().querySelector('.recent-track')).toBeNull();
  });

  it('enables "next" when courses arrive after the first render and overflow', async () => {
    await render([]);
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(1200);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600);

    await render(courses);

    expect(fixture.componentInstance.canGoPrev()).toBe(false);
    expect(fixture.componentInstance.canGoNext()).toBe(true);
  });
});
