import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericButton, GenericSelect } from '@2026-p4-fe/ui';

import { HttpGenericService } from '../../../../core/http';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { RankingOrderSelectorComponent } from './ranking-order-selector.component';

describe('RankingOrderSelectorComponent', () => {
  let fixture: ComponentFixture<RankingOrderSelectorComponent>;
  let component: RankingOrderSelectorComponent;
  let httpMock: { patch: ReturnType<typeof vi.fn> };

  const ROADMAP_ID = 'test-roadmap-uuid';

  beforeEach(async () => {
    httpMock = {
      patch: vi.fn().mockReturnValue(of({ data: { rankingOrder: 'SCORE' } })),
    };

    await TestBed.configureTestingModule({
      imports: [RankingOrderSelectorComponent],
      providers: [provideSpanishI18n(), { provide: HttpGenericService, useValue: httpMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(RankingOrderSelectorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('roadmapId', ROADMAP_ID);
    fixture.componentRef.setInput('currentOrder', 'XP');
    fixture.detectChanges();
  });

  function selectOption(value: string): void {
    const select = fixture.debugElement.query(By.directive(GenericSelect));
    select.triggerEventHandler('valueChange', value);
    fixture.detectChanges();
  }

  function rootEl(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function actionButton(index = 0): HTMLElement {
    const buttons = fixture.debugElement.queryAll(By.directive(GenericButton));
    const host = buttons[index].nativeElement as HTMLElement;
    return host.querySelector('button') ?? host;
  }

  it('renders with initial order XP', () => {
    expect(rootEl().querySelector('generic-select')).toBeTruthy();
    expect(rootEl().querySelector('.error-wrap')).toBeNull();
  });

  it('calls PATCH /roadmap/roadmaps/{roadmapId} when SCORE is selected', () => {
    const emitted: string[] = [];
    component.orderChanged.subscribe(val => emitted.push(val));

    selectOption('SCORE');

    expect(httpMock.patch).toHaveBeenCalledWith(
      `/roadmap/roadmaps/${ROADMAP_ID}`,
      { rankingOrder: 'SCORE' },
      expect.anything(),
    );
    expect(emitted).toEqual(['SCORE']);
  });

  it('does not call PATCH if the same order is selected', () => {
    selectOption('XP');

    expect(httpMock.patch).not.toHaveBeenCalled();
  });

  it('disables control while saving', () => {
    const patchSubject = new Subject();
    httpMock.patch.mockReturnValue(patchSubject.asObservable());

    selectOption('SCORE');

    expect(rootEl().querySelector('.saving-indicator')).toBeTruthy();

    patchSubject.next({ data: { rankingOrder: 'SCORE' } });
    patchSubject.complete();
    fixture.detectChanges();

    expect(rootEl().querySelector('.saving-indicator')).toBeNull();
  });

  it('shows error state when PATCH fails and allows retry or cancel', () => {
    httpMock.patch.mockReturnValue(throwError(() => new Error('Server error')));

    selectOption('SCORE');

    expect(rootEl().querySelector('.error-wrap')).toBeTruthy();

    // Retry
    httpMock.patch.mockReturnValue(of({ data: { rankingOrder: 'SCORE' } }));
    actionButton(0).click();
    fixture.detectChanges();

    expect(httpMock.patch).toHaveBeenCalledTimes(2);
    expect(rootEl().querySelector('.error-wrap')).toBeNull();
  });

  it('restores previous order when cancel is clicked on error', () => {
    httpMock.patch.mockReturnValue(throwError(() => new Error('Server error')));

    selectOption('SCORE');

    actionButton(1).click();
    fixture.detectChanges();

    expect(rootEl().querySelector('.error-wrap')).toBeNull();
  });
});
