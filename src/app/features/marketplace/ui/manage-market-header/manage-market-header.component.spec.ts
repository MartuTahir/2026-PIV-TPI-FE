import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { elementOf, textOf } from '../../../../testing/dom.testing';
import { CourseSwitcherComponent } from '../../../../shared/ui/course-switcher/course-switcher.component';
import { ManageMarketHeaderComponent } from './manage-market-header.component';

describe('ManageMarketHeaderComponent', () => {
  let fixture: ComponentFixture<ManageMarketHeaderComponent>;

  async function render(section: 'store' | 'goals' | 'auctions' | 'analysis'): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [ManageMarketHeaderComponent],
      providers: [provideRouter([]), provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(ManageMarketHeaderComponent);
    fixture.componentRef.setInput('courseId', 'C1');
    fixture.componentRef.setInput('courseName', 'Programación II · Comisión 2');
    fixture.componentRef.setInput('section', section);
    fixture.componentRef.setInput('courses', [
      { id: 'C1', name: 'Programación II · Comisión 2' },
      { id: 'C2', name: 'Programación III · Comisión 1' },
    ]);
    fixture.detectChanges();
  }

  afterEach(() => TestBed.resetTestingModule());

  function tabs(): HTMLAnchorElement[] {
    return Array.from(elementOf(fixture).querySelectorAll<HTMLAnchorElement>('nav a'));
  }

  it('links the four sections of the professor market, in order', async () => {
    await render('store');
    expect(tabs().map(tab => tab.textContent?.trim())).toEqual([
      'Tienda',
      'Metas colaborativas',
      'Subastas',
      'Análisis',
    ]);
    expect(tabs().map(tab => tab.getAttribute('href'))).toEqual([
      '/marketplace/manage/C1',
      '/marketplace/manage/C1/goals',
      '/marketplace/manage/C1/auctions',
      '/marketplace/manage/C1/sales',
    ]);
  });

  it('marks the current section and names it with the course in the page heading', async () => {
    await render('auctions');
    const current = tabs().filter(tab => tab.getAttribute('aria-current') === 'page');
    expect(current.map(tab => tab.textContent?.trim())).toEqual(['Subastas']);
    expect(elementOf(fixture).querySelector('h1')?.textContent?.trim()).toBe(
      'Subastas · Programación II · Comisión 2',
    );
    expect(textOf(fixture)).toContain('Mercado del curso');
  });

  it('emits the course the professor picks in the switcher', async () => {
    await render('goals');
    const picked: string[] = [];
    fixture.componentInstance.courseChange.subscribe(id => picked.push(id));
    const switcher = fixture.debugElement.query(By.directive(CourseSwitcherComponent))
      .componentInstance as CourseSwitcherComponent;
    switcher.courseChange.emit('C2');
    expect(picked).toEqual(['C2']);
  });
});
