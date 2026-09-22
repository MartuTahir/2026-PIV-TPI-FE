import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AttemptStatus } from '../../data-access/practical-challenges.models';
import { AttemptStatusBadgeComponent } from './attempt-status-badge.component';

describe('AttemptStatusBadgeComponent', () => {
  let fixture: ComponentFixture<AttemptStatusBadgeComponent>;

  const nativeText = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AttemptStatusBadgeComponent] });
    fixture = TestBed.createComponent(AttemptStatusBadgeComponent);
  });

  it('renders the started label', () => {
    fixture.componentRef.setInput('status', AttemptStatus.Started);
    fixture.detectChanges();

    expect(nativeText()).toContain('En curso');
  });

  it('renders the submitted label', () => {
    fixture.componentRef.setInput('status', AttemptStatus.Submitted);
    fixture.detectChanges();

    expect(nativeText()).toContain('Entregado');
  });
});
