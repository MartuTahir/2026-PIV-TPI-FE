import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { CourseMarketHeaderComponent } from './course-market-header.component';

describe('CourseMarketHeaderComponent', () => {
  let fixture: ComponentFixture<CourseMarketHeaderComponent>;

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  async function render(courseName: string | null): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [CourseMarketHeaderComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(CourseMarketHeaderComponent);
    fixture.componentRef.setInput('courseId', 'c-1');
    fixture.componentRef.setInput('courseName', courseName);
    fixture.detectChanges();
  }

  it('names the course and links back to the course picker', async () => {
    await render('Programación IV');

    expect(element().querySelector('.course-name')?.textContent).toContain('Programación IV');
    const back = element().querySelector('generic-button[routerLink="/marketplace"]');
    expect(back?.textContent).toContain('Cambiar curso');
  });

  it('falls back to a generic name while the course is unknown', async () => {
    await render(null);

    expect(element().querySelector('.course-name')?.textContent).toContain('Curso');
  });

  it('links every market section of the course inside a labelled nav', async () => {
    await render('Programación IV');

    const nav = element().querySelector('nav[aria-label="Secciones del mercado del curso"]');
    const links = Array.from(nav?.querySelectorAll<HTMLAnchorElement>('a') ?? []);
    expect(links.map(a => a.textContent?.trim())).toEqual([
      'Vitrina',
      'Subastas',
      'Metas colaborativas',
      'Mi inventario',
      'Mis compras',
    ]);
    expect(links.map(a => a.getAttribute('href'))).toEqual([
      '/marketplace/course/c-1',
      '/marketplace/course/c-1/auctions',
      '/marketplace/course/c-1/goals',
      '/marketplace/course/c-1/inventory',
      '/marketplace/course/c-1/orders',
    ]);
  });

  it('hides the inventory section when showInventory is false', async () => {
    await render('Programación IV');
    fixture.componentRef.setInput('showInventory', false);
    fixture.detectChanges();

    const nav = element().querySelector('nav[aria-label="Secciones del mercado del curso"]');
    const links = Array.from(nav?.querySelectorAll<HTMLAnchorElement>('a') ?? []);
    expect(links.map(a => a.textContent?.trim())).toEqual([
      'Vitrina',
      'Subastas',
      'Metas colaborativas',
    ]);
  });
});
