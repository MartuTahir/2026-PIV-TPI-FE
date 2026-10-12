import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StudentCourse } from '../../data-access/student-courses.models';
import { StudentCourseCardComponent } from './student-course-card.component';

describe('StudentCourseCardComponent', () => {
  let fixture: ComponentFixture<StudentCourseCardComponent>;

  const course: StudentCourse = {
    id: 'cohort-1',
    name: 'Metodología de Sistemas II',
    period: '1/3/2026 – 30/6/2026',
    active: true,
    status: 'ACTIVE',
  };

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StudentCourseCardComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(StudentCourseCardComponent);
    fixture.componentRef.setInput('course', course);
    fixture.componentRef.setInput('enterLabel', 'Continuar cursada');
    fixture.detectChanges();
  });

  it('renders the grid card by default with banner and course name', () => {
    expect(element().querySelector('.card')).not.toBeNull();
    expect(element().querySelector('.banner')).not.toBeNull();
    expect(element().textContent).toContain('Metodología de Sistemas II');
    expect(element().textContent).toContain('1/3/2026 – 30/6/2026');
    expect(element().textContent).toContain('Continuar cursada');
  });

  it('renders dashes when accounting stats are not provided and does not render Mochila in card', () => {
    expect(element().textContent).toContain('— Vidas');
    expect(element().textContent).toContain('—');
    expect(element().textContent).toContain('monedas');
    expect(element().textContent).toContain('—');
    expect(element().textContent).toContain('XP');
    expect(element().textContent).not.toContain('Mochila');
  });

  it('renders gamification stats correctly when accounting stats are present', () => {
    const courseWithStats: StudentCourse = {
      ...course,
      stats: {
        lives: 3,
        maxLives: 5,
        coins: 450,
        xp: 120,
      },
    };
    fixture.componentRef.setInput('course', courseWithStats);
    fixture.detectChanges();

    expect(element().textContent).toContain('3 / 5 Vidas');
    expect(element().textContent).toContain('450');
    expect(element().textContent).toContain('monedas');
    expect(element().textContent).toContain('120');
    expect(element().textContent).toContain('XP');
  });

  it('renders description, professors, modality, schedule, classroom, and tags from cohort creation/edition', () => {
    const fullCourse: StudentCourse = {
      ...course,
      description: 'Materia avanzada de ingeniería de software',
      modality: 'VIRTUAL',
      startTime: '18:30',
      endTime: '22:30',
      classroom: 'Aula 304',
      tags: ['Angular', 'TypeScript'],
      professors: [
        { name: 'Prof. Casamayor', role: 'Titular', isCurrentUser: true },
        { name: 'Prof. Almada', role: 'Adjunto' },
      ],
    };
    fixture.componentRef.setInput('course', fullCourse);
    fixture.detectChanges();

    expect(element().textContent).toContain('Materia avanzada de ingeniería de software');
    expect(element().textContent).toContain('Virtual');
    expect(element().textContent).toContain('Aula 304');
    expect(element().textContent).toContain('18:30 – 22:30');
    expect(element().textContent).toContain('Equipo docente:');
    expect(element().textContent).toContain('Prof. Casamayor');
    expect(element().textContent).toContain('(tú)');
    expect(element().textContent).toContain('(Titular)');
    expect(element().textContent).toContain('Prof. Almada');
    expect(element().textContent).toContain('#Angular');
    expect(element().textContent).toContain('#TypeScript');
  });

  it('renders the compact row in list view with the course and chat actions', () => {
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();

    expect(element().querySelector('.row-card')).not.toBeNull();
    expect(element().querySelector('.card')).toBeNull();
    expect(element().querySelectorAll('button').length).toBe(2);
  });

  it('emits the cohort id once when continuing from the grid', () => {
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe(id => opened.push(id));

    element().querySelector<HTMLElement>('.enter')!.click();

    expect(opened).toEqual(['cohort-1']);
  });

  it('emits the cohort id once when continuing from the list row', () => {
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe(id => opened.push(id));

    element().querySelector<HTMLElement>('.row-action generic-button')!.click();

    expect(opened).toEqual(['cohort-1']);
  });

  it('emits the cohort id when clicking chat from list and grid', () => {
    const chats: string[] = [];
    fixture.componentInstance.chatOpened.subscribe(id => chats.push(id));

    element().querySelector<HTMLElement>('.actions generic-button:last-child')!.click();
    expect(chats).toEqual(['cohort-1']);

    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();

    const listButtons = element().querySelectorAll<HTMLElement>('.row-action generic-button');
    listButtons[1].click();
    expect(chats).toEqual(['cohort-1', 'cohort-1']);
  });
});
