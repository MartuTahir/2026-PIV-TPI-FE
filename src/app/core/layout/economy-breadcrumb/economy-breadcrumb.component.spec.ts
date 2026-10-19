import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import type { MockInstance } from 'vitest';

import { GenericBreadcrumb } from '@2026-p4-fe/ui';

import { provideEnglishI18n, provideSpanishI18n } from '../../i18n/i18n-testing';
import { EconomyBreadcrumbComponent } from './economy-breadcrumb.component';

describe('EconomyBreadcrumbComponent', () => {
  let fixture: ComponentFixture<EconomyBreadcrumbComponent>;
  let host: HTMLElement;
  let navigate: MockInstance<Router['navigateByUrl']>;

  const breadcrumb = (): { triggerEventHandler: (name: string, event: unknown) => void } =>
    fixture.debugElement.query(By.directive(GenericBreadcrumb));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EconomyBreadcrumbComponent],
      providers: [provideRouter([]), provideSpanishI18n()],
    }).compileComponents();
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(EconomyBreadcrumbComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('section', { label: 'Billetera', href: '/accounting' });
    fixture.detectChanges();
  });

  it('shows Economía and the section, and the course only when there is one', () => {
    expect(host.textContent).toContain('Economía');
    expect(host.textContent).toContain('Billetera');
    expect(host.textContent).not.toContain('Angular Avanzado');

    fixture.componentRef.setInput('course', 'Angular Avanzado');
    fixture.detectChanges();

    expect(host.textContent).toContain('Angular Avanzado');
  });

  it('names the trail, its home and Economía in the language the student picked', () => {
    expect(host.querySelector('nav')?.getAttribute('aria-label')).toBe('Ruta de Economía');
    expect(host.textContent).toContain('Inicio');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [EconomyBreadcrumbComponent],
      providers: [provideRouter([]), provideEnglishI18n()],
    });
    fixture = TestBed.createComponent(EconomyBreadcrumbComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('section', { label: 'Wallet', href: '/accounting' });
    fixture.detectChanges();

    expect(host.querySelector('nav')?.getAttribute('aria-label')).toBe('Economy breadcrumb');
    expect(host.textContent).toContain('Home');
    expect(host.textContent).toContain('Economy');
    expect(host.textContent).not.toContain('Inicio');
  });

  it('navigates to the clicked ancestor and to the dashboard from the home icon', () => {
    breadcrumb().triggerEventHandler('itemClick', { id: 'economy', label: 'Economía' });
    breadcrumb().triggerEventHandler('homeClick', undefined);

    expect(navigate.mock.calls).toEqual([['/accounting'], ['/dashboard']]);
  });

  it('does nothing when the current page, which has no route, is clicked', () => {
    breadcrumb().triggerEventHandler('itemClick', { id: 'course', label: 'Angular Avanzado' });

    expect(navigate).not.toHaveBeenCalled();
  });

  it('renders the ancestors as buttons, so a click never reloads the page', () => {
    fixture.componentRef.setInput('course', 'Angular Avanzado');
    fixture.detectChanges();

    expect(host.querySelectorAll('generic-breadcrumb a').length).toBe(0);
    const ancestors = Array.from(host.querySelectorAll('generic-breadcrumb button')).map(button =>
      button.textContent?.trim(),
    );
    expect(ancestors).toEqual(['Inicio', 'Economía', 'Billetera']);
  });

  it('carries the course query param in the wallet and inventory routes', () => {
    fixture.componentRef.setInput('course', 'Angular Avanzado');
    fixture.componentRef.setInput('courseId', 'course-node-api');
    fixture.componentRef.setInput('section', {
      label: 'Inventario',
      href: '/accounting/inventory',
    });
    fixture.detectChanges();

    breadcrumb().triggerEventHandler('itemClick', { id: 'economy', label: 'Economía' });
    breadcrumb().triggerEventHandler('itemClick', { id: 'section', label: 'Inventario' });

    expect(navigate.mock.calls).toEqual([
      ['/accounting?course=course-node-api'],
      ['/accounting/inventory?course=course-node-api'],
    ]);
  });
});
