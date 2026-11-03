import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { describe, expect, it, vi, beforeEach } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { StudentCourse } from '../../../courses/data-access/student-courses.models';
import { HarborCourseCardComponent } from './harbor-course-card.component';

function makeStudentCourse(overrides: Partial<StudentCourse> = {}): StudentCourse {
  return {
    id: 'c-1',
    name: 'Programación IV',
    description: 'Desarrollo avanzado de software',
    period: '1/3/2026 – 30/6/2026',
    active: true,
    status: 'ACTIVE',
    color: '#3b82f6',
    modality: 'VIRTUAL',
    stats: {
      lives: 3,
      maxLives: 5,
      coins: 450,
      xp: 120,
      level: 2,
      currentXp: 120,
      levelXp: 200,
    },
    ...overrides,
  };
}

describe('HarborCourseCardComponent', () => {
  let fixture: ComponentFixture<HarborCourseCardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HarborCourseCardComponent],
      providers: [provideSpanishI18n(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(HarborCourseCardComponent);
    fixture.componentRef.setInput('course', makeStudentCourse());
  });

  it('renders the course name, description and gamification HUD', () => {
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Programación IV');
    expect(root.textContent).toContain('Desarrollo avanzado de software');
    expect(root.textContent).toContain('3/5');
    expect(root.textContent).toContain('450');
  });

  it('says the balance is not available when the account of the course could not be read', () => {
    fixture.componentRef.setInput(
      'course',
      makeStudentCourse({ stats: undefined, balanceUnavailable: true }),
    );
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.hud-unavailable')?.textContent).toContain('Saldo no disponible');
    expect(root.textContent).not.toContain('3/5');
  });

  it('says nothing about the balance when there are no stats but nothing failed', () => {
    fixture.componentRef.setInput('course', makeStudentCourse({ stats: undefined }));
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.hud-unavailable')).toBeNull();
  });

  it('highlights the card when it is the active cohort', () => {
    fixture.componentRef.setInput('active', true);
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.course-card-wrapper.is-active-cohort'),
    ).not.toBeNull();
  });

  it('emits opened with the course id on enterRoadmap click', () => {
    fixture.detectChanges();

    const openedSpy = vi.fn();
    fixture.componentInstance.opened.subscribe(openedSpy);

    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('generic-button')!.click();
    expect(openedSpy).toHaveBeenCalledWith('c-1');
  });

  it('renders a ranking link with /courses/:id/ranking and accessible label (T-45.9)', () => {
    fixture.detectChanges();

    const link = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      'a[href="/courses/c-1/ranking"]',
    );
    expect(link).not.toBeNull();
    expect(link?.getAttribute('aria-label')).toBe('Ver el ranking de Programación IV');
    expect(link?.querySelector('generic-icon[name="trophy"]')).not.toBeNull();
  });

  it('emits opened with the course id when the card itself is clicked', () => {
    fixture.detectChanges();

    const openedSpy = vi.fn();
    fixture.componentInstance.opened.subscribe(openedSpy);

    const title = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '.course-name',
    )!;
    title.click();

    expect(openedSpy).toHaveBeenCalledWith('c-1');
  });

  it('does not emit opened when the ranking link is clicked', () => {
    fixture.detectChanges();

    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const openedSpy = vi.fn();
    fixture.componentInstance.opened.subscribe(openedSpy);

    const link = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      'a[href="/courses/c-1/ranking"]',
    )!;
    link.click();

    expect(openedSpy).not.toHaveBeenCalled();
  });

  it('emits opened on Enter and Space keydown on the card article', () => {
    fixture.detectChanges();

    const openedSpy = vi.fn();
    fixture.componentInstance.opened.subscribe(openedSpy);

    const article = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '.sidebar-course-card',
    )!;
    article.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(openedSpy).toHaveBeenCalledTimes(1);
    expect(openedSpy).toHaveBeenCalledWith('c-1');

    article.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(openedSpy).toHaveBeenCalledTimes(2);
  });
});
