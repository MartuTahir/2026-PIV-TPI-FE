import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CoursePillComponent } from './course-pill.component';

describe('CoursePillComponent', () => {
  let fixture: ComponentFixture<CoursePillComponent>;
  let host: HTMLElement;
  const COURSES = [
    { id: 'c1', name: 'Programación 5' },
    { id: 'c2', name: 'Algoritmos' },
  ];

  const show = (extra: Record<string, unknown> = {}): void => {
    fixture.componentRef.setInput('courses', COURSES);
    fixture.componentRef.setInput('courseId', 'c1');
    fixture.componentRef.setInput('currentName', 'Programación 5');
    fixture.componentRef.setInput('level', 6);
    fixture.componentRef.setInput('progress', 0.25);
    fixture.componentRef.setInput('lives', 3);
    fixture.componentRef.setInput('coins', 1_000_000);
    for (const [key, value] of Object.entries(extra)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [CoursePillComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(CoursePillComponent);
    host = fixture.nativeElement as HTMLElement;
  });

  it('draws the level in its ring, the name, the lives and the coins in short form', () => {
    show();

    expect(host.querySelector('.level')?.textContent?.trim()).toBe('6');
    expect(host.querySelector('.name')?.textContent?.trim()).toBe('Programación 5');
    expect(host.querySelector('.lives')?.textContent?.trim()).toBe('3');
    expect(host.querySelector('.coins')?.textContent?.replace(/\s/g, '')).toMatch(/^1\s*(M|mill)/i);
  });

  it('paints the arc of the ring as far as the progress goes', () => {
    show({ progress: 0.25 });
    const [painted, total] = (host.querySelector('.arc')?.getAttribute('stroke-dasharray') ?? '')
      .split(' ')
      .map(Number);

    expect(painted / total).toBeCloseTo(0.25, 2);
  });

  it('shows a dash and no arc when the level is not known', () => {
    show({ level: null });

    expect(host.querySelector('.level')?.textContent?.trim()).toBe('–');
    expect(host.querySelector('.arc')).toBeNull();
  });

  it('names the whole pill for a screen reader and says it switches the course', () => {
    show();
    const trigger = host.querySelector('button.tpi-popover-trigger');

    expect(trigger?.getAttribute('aria-label')).toBe(
      'Programación 5, nivel 6, vidas: 3, monedas: 1.000.000. Cambiar de curso',
    );
  });

  it('opens the other courses and reports the one picked', async () => {
    const changed = vi.fn();
    fixture.componentInstance.courseChange.subscribe(changed);
    show();

    host.querySelector<HTMLButtonElement>('button.tpi-popover-trigger')?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const options = Array.from(document.querySelectorAll<HTMLButtonElement>('.menu .option'));

    expect(options.map(option => option.textContent?.trim())).toEqual(['Algoritmos']);
    options[0].click();
    expect(changed).toHaveBeenCalledWith('c2');
  });

  it('is plain information, with no arrow and no menu, when there is no other course', () => {
    show({ courses: [COURSES[0]] });

    expect(host.querySelector('button.tpi-popover-trigger')).toBeNull();
    expect(host.querySelector('.chevron')).toBeNull();
    expect(host.querySelector('.single')?.getAttribute('aria-label')).toBe(
      'Programación 5, nivel 6, vidas: 3, monedas: 1.000.000',
    );
  });
});
