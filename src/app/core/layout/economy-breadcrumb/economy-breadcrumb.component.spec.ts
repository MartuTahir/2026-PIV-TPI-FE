import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import type { MockInstance } from 'vitest';

import { GenericBreadcrumb } from '@2026-p4-fe/ui';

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
      providers: [provideRouter([])],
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

  it('navigates to the clicked ancestor and to the dashboard from the home icon', () => {
    breadcrumb().triggerEventHandler('itemClick', { href: '/accounting' });
    breadcrumb().triggerEventHandler('homeClick', undefined);

    expect(navigate.mock.calls).toEqual([['/accounting'], ['/dashboard']]);
  });

  it('does nothing when the current page, which has no link, is clicked', () => {
    breadcrumb().triggerEventHandler('itemClick', { href: undefined });

    expect(navigate).not.toHaveBeenCalled();
  });
});
