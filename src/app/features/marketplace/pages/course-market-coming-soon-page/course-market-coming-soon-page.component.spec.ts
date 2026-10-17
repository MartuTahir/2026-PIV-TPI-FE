import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';

import { GenericIcon } from '@2026-p4-fe/ui';

import { UserAccounting } from '../../../accounting/data-access/accounting.models';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { CourseMarketComingSoonPageComponent } from './course-market-coming-soon-page.component';

const contextStub: Pick<CourseMarketContextService, 'courseName' | 'canSeeOwnInventory'> = {
  courseName: () => signal<string | null>('Programación IV'),
  canSeeOwnInventory: signal(true),
};

describe('CourseMarketComingSoonPageComponent', () => {
  let fixture: ComponentFixture<CourseMarketComingSoonPageComponent>;
  const accounting = signal<UserAccounting | undefined>(undefined);

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    accounting.set(undefined);
    await TestBed.configureTestingModule({
      imports: [CourseMarketComingSoonPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: CourseMarketContextService, useValue: contextStub },
        {
          provide: AccountingService,
          useValue: {
            userAccounting: { value: accounting.asReadonly(), error: signal<unknown>(undefined) },
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CourseMarketComingSoonPageComponent);
    fixture.componentRef.setInput('courseId', 'c-1');
  });

  it('keeps the hub header of the course, with its tabs', () => {
    fixture.detectChanges();

    const header = element().querySelector('app-course-market-header');
    expect(header?.textContent).toContain('Programación IV');
    expect(header?.querySelectorAll('nav.tpi-tabs a').length).toBe(5);
  });

  it('shows the wallet of the course in the header once the balance is known', () => {
    fixture.detectChanges();
    expect(element().querySelector('a.wallet')).toBeNull();

    accounting.set({
      userId: 'u-1',
      courses: [{ courseId: 'c-1', coins: 1240 }],
    } as unknown as UserAccounting);
    fixture.detectChanges();

    expect(element().querySelector('a.wallet')?.textContent).toContain('1.240');
  });

  it('shows the section copy from the route data as an empty state, with its icon', () => {
    fixture.componentRef.setInput('title', 'No hay subastas abiertas en este curso.');
    fixture.componentRef.setInput(
      'description',
      'Cuando tu profesor abra una, vas a poder ofertar tus monedas acá.',
    );
    fixture.componentRef.setInput('icon', 'clock');
    fixture.detectChanges();

    const empty = element().querySelector('generic-empty-state');
    expect(empty?.textContent).toContain('No hay subastas abiertas en este curso.');
    expect(empty?.textContent).toContain(
      'Cuando tu profesor abra una, vas a poder ofertar tus monedas acá.',
    );
    expect(iconName()).toBe('clock');
  });

  /** Name of the kit icon drawn inside the empty state. */
  function iconName(): string | undefined {
    return fixture.debugElement
      .query(By.css('generic-empty-state generic-icon'))
      ?.injector.get(GenericIcon)
      .name();
  }

  it('draws the users icon for the goals', () => {
    fixture.componentRef.setInput('icon', 'users');
    fixture.detectChanges();

    expect(iconName()).toBe('users');
  });

  it('does not repeat a way to the vitrina: the tabs already lead there', () => {
    fixture.detectChanges();

    expect(element().querySelector('generic-empty-state generic-button')).toBeNull();
  });

  it('falls back to a generic copy when the route binds undefined', () => {
    fixture.componentRef.setInput('title', undefined);
    fixture.componentRef.setInput('icon', undefined);
    fixture.detectChanges();

    expect(element().textContent).toContain('Próximamente en este curso');
  });
});
