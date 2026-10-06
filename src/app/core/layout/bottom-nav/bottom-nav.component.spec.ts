import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../i18n/i18n-testing';
import { NavItem } from '../navigation/navigation';
import { BottomNavComponent } from './bottom-nav.component';

@Component({ standalone: true, template: '' })
class PageStub {}

const ITEMS: readonly NavItem[] = [
  { path: '/dashboard', labelKey: 'navbar.items.dashboard', icon: 'home' },
  { path: '/courses', labelKey: 'navbar.items.courses', icon: 'courses' },
] as unknown as readonly NavItem[];

describe('BottomNavComponent', () => {
  let fixture: ComponentFixture<BottomNavComponent>;
  let host: HTMLElement;

  const links = (): HTMLAnchorElement[] => Array.from(host.querySelectorAll('a.item'));

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [BottomNavComponent],
      providers: [
        provideRouter([
          { path: 'dashboard', component: PageStub },
          { path: 'courses', component: PageStub },
        ]),
        provideSpanishI18n(),
      ],
    });
    fixture = TestBed.createComponent(BottomNavComponent);
    fixture.componentRef.setInput('items', ITEMS);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('renders one translated link per item inside a labelled nav', () => {
    expect(host.querySelector('nav')?.getAttribute('aria-label')).toBeTruthy();
    expect(links().map(link => link.textContent?.trim())).toEqual(['Inicio', 'Cursos']);
    expect(links().map(link => link.getAttribute('href'))).toEqual(['/dashboard', '/courses']);
  });

  it('points each icon at its sprite symbol and hides it from assistive technology', () => {
    const icon = links()[0].querySelector('svg');
    expect(icon?.getAttribute('aria-hidden')).toBe('true');
    expect(icon?.querySelector('use')?.getAttribute('href')).toBe('#nav-home');
  });

  it('marks only the current route with aria-current', async () => {
    await TestBed.inject(Router).navigateByUrl('/courses');
    fixture.detectChanges();

    expect(links()[0].getAttribute('aria-current')).toBeNull();
    expect(links()[1].getAttribute('aria-current')).toBe('page');
  });
});
