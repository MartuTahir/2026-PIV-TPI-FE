import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { EXAMPLE_TIMELINE } from '../../data-access/dashboard-home.example';
import { HomeTimelineComponent } from './home-timeline.component';

describe('HomeTimelineComponent', () => {
  let fixture: ComponentFixture<HomeTimelineComponent>;

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function visibleTitles(): (string | null)[] {
    return [...element().querySelectorAll('.timeline-title')].map(
      item => item.textContent?.trim() ?? null,
    );
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HomeTimelineComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(HomeTimelineComponent);
    fixture.componentRef.setInput('activities', EXAMPLE_TIMELINE);
    fixture.detectChanges();
  });

  it('renders every activity without filters', () => {
    expect(visibleTitles()).toEqual([
      'T1',
      'Sprint 1 - Retrospectiva',
      'TP1: Concurrencia y Sockets TCP',
      'Estimación y Poker Planning',
    ]);
  });

  it('filters overdue activities', () => {
    fixture.componentInstance.onFilterChange('overdue');
    fixture.detectChanges();

    expect(visibleTitles()).toEqual(['T1']);
  });

  it('searches by activity or course', () => {
    fixture.componentInstance.search.set('concurrencia');
    fixture.detectChanges();

    expect(visibleTitles()).toEqual(['TP1: Concurrencia y Sockets TCP']);
  });

  it('sorts by course', () => {
    fixture.componentInstance.onSortChange('course');
    fixture.detectChanges();

    expect(visibleTitles()).toEqual([
      'Estimación y Poker Planning',
      'T1',
      'Sprint 1 - Retrospectiva',
      'TP1: Concurrencia y Sockets TCP',
    ]);
  });

  it('shows the empty state without matches', () => {
    fixture.componentInstance.search.set('inexistente');
    fixture.detectChanges();

    expect(element().querySelector('generic-empty-state')).not.toBeNull();
    expect(element().querySelector('.timeline-list')).toBeNull();
  });

  it('ignores unknown select values', () => {
    fixture.componentInstance.onFilterChange('unknown');
    fixture.componentInstance.onSortChange('unknown');
    fixture.detectChanges();

    expect(visibleTitles().length).toBe(4);
  });
});
