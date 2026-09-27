import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LlmModelStatusBadgeComponent } from './llm-model-status-badge.component';

describe('LlmModelStatusBadgeComponent', () => {
  let fixture: ComponentFixture<LlmModelStatusBadgeComponent>;
  let component: LlmModelStatusBadgeComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LlmModelStatusBadgeComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(LlmModelStatusBadgeComponent);
    component = fixture.componentInstance;
    // `status` is a required input: detectChanges() must wait until a test sets it,
    // otherwise Angular throws NG0950 on this first, input-less change detection pass.
  });

  it('maps ACTIVE to the green tone', () => {
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    expect(component.tone()).toBe('green');
  });

  it('maps REJECTED to the red tone', () => {
    fixture.componentRef.setInput('status', 'REJECTED');
    fixture.detectChanges();

    expect(component.tone()).toBe('red');
  });

  it('maps PENDING_REVIEW to the cyan tone', () => {
    fixture.componentRef.setInput('status', 'PENDING_REVIEW');
    fixture.detectChanges();

    expect(component.tone()).toBe('cyan');
  });
});
