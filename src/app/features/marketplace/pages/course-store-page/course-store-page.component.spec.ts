import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseAccounting } from '../../../accounting/data-access/accounting.models';
import { CourseAccountingService } from '../../../accounting/data-access/course-accounting.service';
import { BackpackSummaryComponent } from '../../../accounting/ui/backpack-summary/backpack-summary.component';
import { CourseAuctionsStudentService } from '../../data-access/course-auctions-student.service';
import { StudentAuctionItem } from '../../data-access/course-auctions-student.models';
import { GoalSummary } from '../../data-access/course-goals-student.models';
import { CourseGoalsStudentService } from '../../data-access/course-goals-student.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { GoalStudentCardComponent } from '../../ui/goal-student-card/goal-student-card.component';
import { CatalogPageComponent } from '../catalog-page/catalog-page.component';
import { CourseChestsStudentPageComponent } from '../course-chests-student-page/course-chests-student-page.component';
import { CourseStorePageComponent } from './course-store-page.component';

function render(
  auctions: Partial<StudentAuctionItem>[],
  goals: Partial<GoalSummary>[],
  backpack: Partial<CourseAccounting> | undefined = undefined,
): HTMLElement {
  TestBed.configureTestingModule({
    imports: [CourseStorePageComponent],
    providers: [
      provideSpanishI18n(),
      provideRouter([]),
      {
        provide: CourseAuctionsStudentService,
        useValue: { openAuctions: (): unknown => ({ value: signal(auctions) }) },
      },
      {
        provide: CourseGoalsStudentService,
        useValue: { list: (): unknown => ({ value: signal({ content: goals }) }) },
      },
      {
        provide: CourseAccountingService,
        useValue: { courseAccounting: (): unknown => ({ value: signal(backpack) }) },
      },
      {
        provide: CourseMarketContextService,
        useValue: { canSeeOwnInventory: signal(backpack !== undefined) },
      },
    ],
  });
  // The blocks have their own specs; here only what the page decides to show.
  TestBed.overrideComponent(CourseStorePageComponent, {
    remove: {
      imports: [
        BackpackSummaryComponent,
        CatalogPageComponent,
        CourseChestsStudentPageComponent,
        GoalStudentCardComponent,
      ],
    },
    add: { schemas: [NO_ERRORS_SCHEMA] },
  });
  const fixture = TestBed.createComponent(CourseStorePageComponent);
  fixture.componentRef.setInput('courseId', 'c-1');
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('CourseStorePageComponent', () => {
  it('shows the shop and the chests, and no auction or goal block when there is none', () => {
    const page = render([], []);

    expect(page.querySelector('#store-shop-title')?.textContent?.trim()).toBe('Tienda');
    expect(page.querySelector('app-catalog-page')).not.toBeNull();
    expect(page.querySelector('app-course-chests-student-page')).not.toBeNull();
    expect(page.querySelector('generic-callout')).toBeNull();
    expect(page.querySelector('#store-goal-title')).toBeNull();
  });

  it('puts the open auction on top, with a link to bid on the auctions page', () => {
    const page = render(
      [
        { id: 'a-0', status: 'CLOSED' },
        { id: 'a-1', status: 'OPEN', lot: { name: 'Escudo' } },
      ] as Partial<StudentAuctionItem>[],
      [],
    );

    const strip = page.querySelector('generic-callout');
    expect(strip?.getAttribute('ng-reflect-title') ?? strip?.textContent).toBeTruthy();
    expect(page.querySelector('.strip a')?.getAttribute('href')).toBe('/auctions');
    expect(page.querySelector('.strip a')?.textContent?.trim()).toBe('Ofertar');
  });

  it('shows the course goal block only while a goal is open', () => {
    const page = render([], [{ goalId: 7, title: 'Clase de repaso' }]);

    expect(page.querySelector('#store-goal-title')?.textContent?.trim()).toBe('Meta del curso');
    expect(page.querySelector('app-goal-student-card')).not.toBeNull();
  });

  it('puts the course backpack beside the store, with its movements and purchases', () => {
    const page = render([], [], { courseId: 'c-1', equippedItems: [] });

    expect(page.querySelector('#store-backpack-title')?.textContent?.trim()).toBe('Mochila');
    expect(page.querySelector('app-backpack-summary')).not.toBeNull();
    expect(
      Array.from(page.querySelectorAll('.backpack-links a')).map(a => a.getAttribute('href')),
    ).toEqual(['/inventory/equipment', '/inventory/movements', '/orders']);
  });

  it('leaves the backpack out for whoever has none in the course', () => {
    expect(render([], []).querySelector('.backpack')).toBeNull();
  });
});
