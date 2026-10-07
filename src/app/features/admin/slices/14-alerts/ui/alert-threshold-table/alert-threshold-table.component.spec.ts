import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AlertThreshold } from '../../data-access/alerts.models';
import { AlertThresholdTableComponent } from './alert-threshold-table.component';

describe('AlertThresholdTableComponent', () => {
  let component: AlertThresholdTableComponent;
  let fixture: ComponentFixture<AlertThresholdTableComponent>;

  const mockThresholds: AlertThreshold[] = [
    {
      id: 'th-1',
      indicator: 'FAILURE_RATE',
      courseId: 'CURS-2W2',
      minValue: 0,
      maxValue: 30,
      enabled: true,
      createdAt: '2026-10-07T12:00:00Z',
      updatedAt: null,
    },
    {
      id: 'th-2',
      indicator: 'INACTIVITY_DAYS',
      courseId: null,
      minValue: null,
      maxValue: 14,
      enabled: false,
      createdAt: '2026-10-07T12:00:00Z',
      updatedAt: null,
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AlertThresholdTableComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AlertThresholdTableComponent);
    component = fixture.componentInstance;
  });

  it('renders empty state when there are no thresholds', () => {
    fixture.componentRef.setInput('thresholds', []);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const emptyState = root.querySelector('generic-empty-state');
    expect(emptyState).toBeTruthy();
  });

  it('renders thresholds rows when thresholds are provided', () => {
    fixture.componentRef.setInput('thresholds', mockThresholds);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const rows = root.querySelectorAll('.threshold-row');
    expect(rows.length).toBe(2);
  });

  it('emits edit event when clicking edit button', () => {
    fixture.componentRef.setInput('thresholds', mockThresholds);
    fixture.detectChanges();

    let editedThreshold: AlertThreshold | undefined;
    component.edit.subscribe((th: AlertThreshold) => {
      editedThreshold = th;
    });

    const root = fixture.nativeElement as HTMLElement;
    const editBtn = root.querySelector('.threshold-row generic-button')!;
    editBtn.dispatchEvent(new CustomEvent('clicked'));

    expect(editedThreshold).toEqual(mockThresholds[0]);
  });
});
