import { provideMarketHeaderTesting } from '../../../../testing/market-header.testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

import { Component, input, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AccountingPageComponent } from '../../../accounting/pages/accounting-page/accounting-page.component';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { CourseWallet } from '../../data-access/market-header-data.service';
import { CourseInventoryPageComponent } from './course-inventory-page.component';

/** Stands in for the Economía page, which has its own spec. */
@Component({ selector: 'app-accounting-page', template: '' })
class AccountingPageStub {
  readonly courseId = input<string>();
}

const contextStub: Pick<CourseMarketContextService, 'courseName' | 'canSeeOwnInventory'> = {
  courseName: () => signal<string | null>(null),
  canSeeOwnInventory: signal(true),
};

describe('CourseInventoryPageComponent', () => {
  let fixture: ComponentFixture<CourseInventoryPageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CourseInventoryPageComponent],
      providers: [
        provideMarketHeaderTesting(signal<CourseWallet | null | undefined>(undefined)),
        provideSpanishI18n(),
        provideRouter([]),
        { provide: CourseMarketContextService, useValue: contextStub },
      ],
    })
      .overrideComponent(CourseInventoryPageComponent, {
        remove: { imports: [AccountingPageComponent] },
        add: { imports: [AccountingPageStub] },
      })
      .compileComponents();
    fixture = TestBed.createComponent(CourseInventoryPageComponent);
    fixture.componentRef.setInput('courseId', 'c-1');
    fixture.detectChanges();
  });

  it('keeps the market header above the Economía page', () => {
    const host = fixture.nativeElement as HTMLElement;
    const header = host.querySelector('app-course-market-header');
    const economy = host.querySelector('app-accounting-page');

    expect(header).not.toBeNull();
    expect(economy).not.toBeNull();
    expect(header?.compareDocumentPosition(economy!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('hands the course of the route to the Economía page, so it is fixed', () => {
    const stub = fixture.debugElement.query(
      debug => debug.componentInstance instanceof AccountingPageStub,
    ).componentInstance as AccountingPageStub;

    expect(stub.courseId()).toBe('c-1');
  });
});
