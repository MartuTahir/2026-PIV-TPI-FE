import { TestBed } from '@angular/core/testing';
import { ComponentFixture } from '@angular/core/testing';
import { I18nPort, provideFakeI18n } from '../../../../../core/i18n';
import {
  ReviewSubmissionModalComponent,
  ReviewSubmissionBody,
} from './review-submission-modal.component';

describe('ReviewSubmissionModalComponent', () => {
  let component: ReviewSubmissionModalComponent;
  let fixture: ComponentFixture<ReviewSubmissionModalComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReviewSubmissionModalComponent],
      providers: [provideFakeI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ReviewSubmissionModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('submission', {
      summary: 'Initial summary',
      decision: 'COMMENT_ONLY',
      comments: [],
    });
    fixture.detectChanges();
  });

  it('should update the submission draft', () => {
    component.updateSubmission({ summary: 'Updated summary' });
    expect(component.submission().summary).toBe('Updated summary');
  });

  it('should emit the submission when submitted', () => {
    component.updateSubmission({ summary: 'Final summary', decision: 'APPROVE' });
    
    spyOn(component.submit, 'emit');
    component.submit();

    expect(component.submit).toHaveBeenCalledWith({
      summary: 'Final summary',
      decision: 'APPROVE',
      comments: [],
    });
  });
});
