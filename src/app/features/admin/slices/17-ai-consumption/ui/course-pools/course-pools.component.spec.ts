import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ViewMode } from '@2026-p4-fe/ui';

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
  });

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => (host().textContent ?? '').replace(/\s+/g, ' ').trim();
  const fixButtons = (): HTMLButtonElement[] =>
    Array.from(host().querySelectorAll<HTMLButtonElement>('generic-button button'));

  it('render_cardsView_showsACardPerCourseWithItsThreeAmounts', () => {
    // GIVEN: the cards view, the default

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(host().querySelector('generic-card')).not.toBeNull();
    expect(host().querySelector('table')).toBeNull();
    expect(text()).toContain('Total');
    expect(text()).toContain('Asignado');
    expect(text()).toContain('Disponible');
    expect(text()).toContain('US$ 50,00');
    expect(text()).toContain('US$ 16,75');
    expect(text()).toContain('US$ 33,25');
  });

  it('render_courseNameResolved_showsTheNameAndNeverTheId', () => {
    // GIVEN
    fixture.componentRef.setInput(
      'courseNames',
      new Map([[MOCK_COURSE_POOL.courseCohortId, 'Curso test']]),
    );

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(text()).toContain('Curso test');
    expect(text()).not.toContain(MOCK_COURSE_POOL.courseCohortId.slice(0, 8));
  });

  it('render_courseNameResolved_cardLabelNamesTheCourseAndNeverThePlaceholder', () => {
    // GIVEN
    fixture.componentRef.setInput(
      'courseNames',
      new Map([[MOCK_COURSE_POOL.courseCohortId, 'Curso test']]),
    );

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(host().querySelector('generic-card')?.getAttribute('aria-label')).toBe(
      'Fijar el total del curso Curso test',
    );
  });

  it('render_listView_showsTheSameDataAndActionAsATable', () => {
    // GIVEN
    fixture.componentRef.setInput('view', 'list');

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(host().querySelector('generic-card')).toBeNull();
    const headers = Array.from(host().querySelectorAll('th')).map(th => th.textContent?.trim());
    expect(headers).toEqual(['Curso', 'Total', 'Asignado', 'Disponible', 'Acciones']);
    const cells = Array.from(host().querySelectorAll('tbody td')).map(td => td.textContent?.trim());
    expect(cells.slice(0, 4)).toEqual(['Curso sin nombre', 'US$ 50,00', 'US$ 16,75', 'US$ 33,25']);
    expect(fixButtons()[0].getAttribute('aria-label')).toBe(
      'Fijar el total del curso Curso sin nombre',
    );
  });

  it('onFixTotal_listViewAction_asksToFixThatCourse', () => {
    // GIVEN
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();
    const asked: string[] = [];
    component.fixTotalRequested.subscribe(id => asked.push(id));

    // WHEN
    fixButtons()[0].click();

    // THEN
    expect(asked).toEqual([MOCK_COURSE_POOL.courseCohortId]);
  });

  it('viewChange_adminPicksTabla_reportsListToThePage', () => {
    // GIVEN
    fixture.detectChanges();
    const picked: ViewMode[] = [];
    component.viewChange.subscribe(mode => picked.push(mode));
    const list = Array.from(
      host().querySelectorAll<HTMLButtonElement>('generic-view-toggle button'),
    ).find(
      button =>
        button.getAttribute('aria-label') === 'Tabla' || button.textContent?.includes('Tabla'),
    );

    // WHEN
    list!.click();

    // THEN
    expect(picked).toEqual(['list']);
  });

  it('render_noPools_saysSoWithoutGridNorViewSwitch', () => {
    // GIVEN
    fixture.componentRef.setInput('pools', []);

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(text()).toContain('No hay bolsas de cursos');
    expect(host().querySelector('generic-view-toggle')).toBeNull();
    expect(host().querySelector('.pools-grid')).toBeNull();
  });

  it('render_saveInFlight_disablesTheFixActionInBothViews', () => {
    // GIVEN: a submission is in flight and the page turns the actions off
    fixture.componentRef.setInput('disabled', true);

    // WHEN
    fixture.detectChanges();
    const cardButtons = fixButtons();
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();
    const rowButtons = fixButtons();

    // THEN: no second drawer can be opened mid-save
    expect(cardButtons.length).toBe(1);
    expect(cardButtons[0].disabled).toBe(true);
    expect(rowButtons.length).toBe(1);
    expect(rowButtons[0].disabled).toBe(true);
    expect(text()).toContain('Fijar total');
  });
  it('render_moreThanTenPools_showsTenPerPageWithThePagerInBothViews', () => {
    // GIVEN: 25 courses
    const many = Array.from({ length: 25 }, (_, index) => ({
      ...MOCK_COURSE_POOL,
      courseCohortId: `course-${index}`,
    }));
    fixture.componentRef.setInput('pools', many);

    // WHEN
    fixture.detectChanges();
    const cards = host().querySelectorAll('generic-card').length;
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();
    const rows = host().querySelectorAll('tbody tr').length;

    // THEN
    expect(cards).toBe(10);
    expect(rows).toBe(10);
    expect(host().querySelector('.pools-pager generic-pagination')).not.toBeNull();
    expect(text()).toContain('25');
  });

  it('page_adminGoesToTheLastPage_showsTheRestOfThePools', () => {
    // GIVEN
    const many = Array.from({ length: 25 }, (_, index) => ({
      ...MOCK_COURSE_POOL,
      courseCohortId: `course-${index}`,
    }));
    fixture.componentRef.setInput('pools', many);
    fixture.detectChanges();

    // WHEN
    component.page.set(2);
    fixture.detectChanges();

    // THEN
    expect(component.pagePools().map(pool => pool.courseCohortId)).toEqual([
      'course-20',
      'course-21',
      'course-22',
      'course-23',
      'course-24',
    ]);
  });

  it('render_tenOrFewerPools_hidesThePager', () => {
    // GIVEN: the single pool of the beforeEach

    // WHEN
    fixture.detectChanges();

    // THEN
    expect(host().querySelector('generic-pagination')).toBeNull();
  });
});
