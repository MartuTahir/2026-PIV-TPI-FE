import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericBadge } from '@2026-p4-fe/ui';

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
    const badge = fixture.debugElement.query(By.directive(GenericBadge))
      .componentInstance as GenericBadge;
    expect(badge.tone()).toBe('neutral');
    expect(badge.appearance()).toBe('outline');
    expect(badge.size()).toBe('sm');
  });

  it('renders the submitted label', () => {
    fixture.componentRef.setInput('status', AttemptStatus.Submitted);
    fixture.detectChanges();

    expect(nativeText()).toContain('Entregado');
    const badge = fixture.debugElement.query(By.directive(GenericBadge))
      .componentInstance as GenericBadge;
    expect(badge.tone()).toBe('success');
    expect(badge.appearance()).toBe('outline');
    expect(badge.size()).toBe('sm');
  });
});
