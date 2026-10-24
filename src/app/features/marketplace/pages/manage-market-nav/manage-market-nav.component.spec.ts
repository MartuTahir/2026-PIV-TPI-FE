import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';

import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { courseMarketContextDouble } from '../../../../testing/course-market-context.testing';
import { elementOf } from '../../../../testing/dom.testing';
import { marketHeaderDataDouble } from '../../data-access/market-header-data.testing';
import {
  ManageMarketHeaderComponent,
  ManageMarketSection,
} from '../../ui/manage-market-header/manage-market-header.component';
import { ManageMarketNavComponent } from './manage-market-nav.component';

describe('ManageMarketNavComponent', () => {
  let fixture: ComponentFixture<ManageMarketNavComponent>;
  let navigate: unknown[][];

  async function render(section: ManageMarketSection): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [ManageMarketNavComponent],
      providers: [
        provideRouter([]),
        provideSpanishI18n(),
        courseMarketContextDouble(signal(false), { name: signal('Programación II') }),
        marketHeaderDataDouble([
          { id: 'C1', name: 'Programación II' },
          { id: 'C2', name: 'Programación III' },
        ]),
      ],
    }).compileComponents();
    navigate = [];
    vi.spyOn(TestBed.inject(Router), 'navigate').mockImplementation(commands => {
      navigate.push(Array.from(commands as readonly unknown[]));
      return Promise.resolve(true);
    });
    fixture = TestBed.createComponent(ManageMarketNavComponent);
    fixture.componentRef.setInput('courseId', 'C1');
    fixture.componentRef.setInput('section', section);
    fixture.detectChanges();
  }

  afterEach(() => TestBed.resetTestingModule());

  function pick(id: string): void {
    const header = fixture.debugElement.query(By.directive(ManageMarketHeaderComponent))
      .componentInstance as ManageMarketHeaderComponent;
    header.courseChange.emit(id);
  }

  it('heads the page with the section and the course name from the context', async () => {
    await render('goals');
    expect(elementOf(fixture).querySelector('h1')?.textContent?.trim()).toBe(
      'Metas colaborativas · Programación II',
    );
  });

  const switches: readonly [ManageMarketSection, string[]][] = [
    ['store', ['/marketplace/manage', 'C2']],
    ['goals', ['/marketplace/manage', 'C2', 'goals']],
    ['auctions', ['/marketplace/manage', 'C2', 'auctions']],
    ['analysis', ['/marketplace/manage', 'C2', 'sales']],
  ];
  for (const [section, commands] of switches) {
    it(`keeps the ${section} section when the professor switches course`, async () => {
      await render(section);
      pick('C2');
      expect(navigate).toEqual([commands]);
    });
  }
});
