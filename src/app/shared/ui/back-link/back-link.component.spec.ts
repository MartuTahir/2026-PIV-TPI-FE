import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { BackLinkComponent } from './back-link.component';

describe('BackLinkComponent', () => {
  function render(inputs: Record<string, unknown>): HTMLElement {
    TestBed.configureTestingModule({
      imports: [BackLinkComponent],
      providers: [provideRouter([])],
    });
    const fixture = TestBed.createComponent(BackLinkComponent);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('is a link of the app with the label and the kit arrow', () => {
    const host = render({ to: '/attempts', label: 'Volver a mis intentos' });
    const link = host.querySelector('a');

    expect(link?.getAttribute('href')).toBe('/attempts');
    expect(link?.textContent).toContain('Volver a mis intentos');
    expect(host.querySelector('generic-icon[name="arrow-left"]')).not.toBeNull();
  });

  it('keeps the query it is given, to return to a tab', () => {
    const host = render({
      to: ['/courses', 'c1', 'settings', 'calibration'],
      queryParams: { tab: 'rubric' },
      label: 'Volver',
    });

    expect(host.querySelector('a')?.getAttribute('href')).toBe(
      '/courses/c1/settings/calibration?tab=rubric',
    );
  });

  it('accepts a ready UrlTree with its own query', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const tree = TestBed.inject(Router).parseUrl('/profile?tab=security&section=sessions');
    TestBed.resetTestingModule();
    const host = render({ to: tree, label: 'Volver' });

    expect(host.querySelector('a')?.getAttribute('href')).toBe(
      '/profile?tab=security&section=sessions',
    );
  });
});
