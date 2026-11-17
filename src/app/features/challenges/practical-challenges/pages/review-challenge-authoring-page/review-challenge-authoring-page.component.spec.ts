import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import { ReviewAuthoringWorkbenchComponent } from '../../ui/review-authoring-workbench/review-authoring-workbench.component';
import { ReviewChallengeAuthoringPageComponent } from './review-challenge-authoring-page.component';

describe('ReviewChallengeAuthoringPageComponent', () => {
  let fixture: ComponentFixture<ReviewChallengeAuthoringPageComponent>;
  let component: ReviewChallengeAuthoringPageComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReviewChallengeAuthoringPageComponent, ReviewAuthoringWorkbenchComponent],
      providers: [
        provideFakeI18n(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ challengeId: 'challenge-1' }),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
        {
          provide: Router,
          useValue: { navigate: vi.fn().mockResolvedValue(true) },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReviewChallengeAuthoringPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('reads the challenge id from the route', () => {
    expect(component.challengeId).toBe('challenge-1');
  });

  it('renders the authoring workbench', () => {
    const workbench = fixture.debugElement.children[0];
    expect(workbench.componentInstance).toBeInstanceOf(ReviewAuthoringWorkbenchComponent);
  });
});
