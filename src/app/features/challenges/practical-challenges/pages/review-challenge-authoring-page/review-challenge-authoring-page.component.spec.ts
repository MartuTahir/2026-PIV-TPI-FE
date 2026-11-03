import { TestBed } from '@angular/core/testing';
import { ComponentFixture } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ToastService } from '../../../../../core/services/toast.service';
import { I18nPort, provideFakeI18n } from '../../../../../core/i18n';
import { ReviewChallengeAuthoringPageComponent } from './review-challenge-authoring-page.component';
import { ReviewChallengeAuthoringService } from '../../data-access/review-challenge-authoring.service';
import { of, throwError } from 'rxjs';

describe('ReviewChallengeAuthoringPageComponent', () => {
  let component: ReviewChallengeAuthoringPageComponent;
  let fixture: ComponentFixture<ReviewChallengeAuthoringPageComponent>;
  let service: jasmine.SpyObj<ReviewChallengeAuthoringService>;
  let router: jasmine.SpyObj<Router>;
  let toast: jasmine.SpyObj<ToastService>;

  beforeEach(async () => {
    const serviceSpy = jasmine.createSpyObj('ReviewChallengeAuthoringService', ['createChallenge']);
    const routerSpy = jasmine.createSpyObj('Router', ['navigate']);
    const toastSpy = jasmine.createSpyObj('ToastService', ['success', 'error']);

    await TestBed.configureTestingModule({
      imports: [ReviewChallengeAuthoringPageComponent],
      providers: [
        provideFakeI18n(),
        { provide: ReviewChallengeAuthoringService, useValue: serviceSpy },
        { provide: Router, useValue: routerSpy },
        { provide: ToastService, useValue: toastSpy },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReviewChallengeAuthoringPageComponent);
    component = fixture.componentInstance;
    service = TestBed.inject(ReviewChallengeAuthoringService) as jasmine.SpyObj<ReviewChallengeAuthoringService>;
    router = TestBed.inject(Router) as jasmine.SpyObj<Router>;
    toast = TestBed.inject(ToastService) as jasmine.SpyObj<ToastService>;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should disable save button when form is incomplete', () => {
    component.title.set('');
    component.description.set('');
    component.originalFiles.set({});
    component.modifiedFiles.set({});
    fixture.detectChanges();
    expect(component.canSave()).toBeFalse();
  });

  it('should enable save button when form is complete', () => {
    component.title.set('Test Title');
    component.description.set('Test Description');
    component.originalFiles.set({ 'file1.java': 'content1' });
    component.modifiedFiles.set({ 'file1.java': 'content1_mod' });
    fixture.detectChanges();
    expect(component.canSave()).toBeTrue();
  });

  it('should call service.createChallenge when save is clicked', () => {
    component.title.set('Test Title');
    component.description.set('Test Description');
    component.originalFiles.set({ 'file1.java': 'content1' });
    component.modifiedFiles.set({ 'file1.java': 'content1_mod' });
    
    service.createChallenge.and.returnValue(of({ id: '1', title: 'Test Title', description: 'Test Description' }));
    
    component.save();

    expect(service.createChallenge).toHaveBeenCalledWith({
      title: 'Test Title',
      description: 'Test Description',
      files_original: { 'file1.java': 'content1' },
      files_modified: { 'file1.java': 'content1_mod' },
    });
    expect(toast.success).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/challenges']);
  });

  it('should handle service error during save', () => {
    component.title.set('Test Title');
    component.description.set('Test Description');
    component.originalFiles.set({ 'file1.java': 'content1' });
    component.modifiedFiles.set({ 'file1.java': 'content1_mod' });
    
    service.createChallenge.and.returnValue(throwError(() => new Error('API Error')));
    
    component.save();

    expect(toast.error).toHaveBeenCalled();
  });

});
