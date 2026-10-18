import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';

try {
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
} catch {
  // Already initialized by test runner
}
import { Subject, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import { VoteResponse } from '../../data-access/community.models';
import { CommunityService } from '../../data-access/community.service';
import { VoteButtonsComponent } from './vote-buttons.component';

describe('VoteButtonsComponent', () => {
  let fixture: ComponentFixture<VoteButtonsComponent>;
  let component: VoteButtonsComponent;
  let communityServiceMock: {
    votePost: ReturnType<typeof vi.fn>;
    voteAnswer: ReturnType<typeof vi.fn>;
  };
  let toastServiceMock: {
    error: ReturnType<typeof vi.fn>;
  };

  const fakeDictionary = {
    'community.votes.upvote': 'Votar a favor',
    'community.votes.downvote': 'Votar en contra',
    'community.votes.scoreAria': 'Puntaje: {{ score }}',
    'community.votes.errors.selfVote': 'No podés votar tu propio contenido.',
    'community.votes.errors.locked': 'Esta publicación está bloqueada y no acepta votos.',
    'community.votes.errors.generic': 'No se pudo registrar tu voto. Probá de nuevo.',
  };

  beforeEach(async () => {
    communityServiceMock = {
      votePost: vi.fn(),
      voteAnswer: vi.fn(),
    };
    toastServiceMock = {
      error: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [VoteButtonsComponent],
      providers: [
        provideFakeI18n(fakeDictionary),
        { provide: CommunityService, useValue: communityServiceMock },
        { provide: ToastService, useValue: toastServiceMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(VoteButtonsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('score', 10);
    fixture.componentRef.setInput('myVote', 0);
    fixture.componentRef.setInput('targetType', 'post');
    fixture.componentRef.setInput('targetId', 'post-99');
    fixture.componentRef.setInput('disabled', false);
    fixture.detectChanges();
  });

  it('renders initial score and unpressed buttons', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const scoreEl = compiled.querySelector('.community-vote-score');
    expect(scoreEl?.textContent?.trim()).toBe('10');

    const buttons = compiled.querySelectorAll<HTMLButtonElement>('button');
    expect(buttons.length).toBe(2);
    expect(buttons[0].getAttribute('aria-pressed')).toBe('false');
    expect(buttons[1].getAttribute('aria-pressed')).toBe('false');
  });

  it('updates optimistically when upvoting and confirms with backend response', () => {
    const responseSubject = new Subject<VoteResponse>();
    communityServiceMock.votePost.mockReturnValue(responseSubject.asObservable());

    const compiled = fixture.nativeElement as HTMLElement;
    const upvoteBtn = compiled.querySelectorAll<HTMLButtonElement>('button')[0];
    upvoteBtn.click();
    fixture.detectChanges();

    // Optimistic state immediately applied
    expect(component.effectiveScore()).toBe(11);
    expect(component.effectiveVote()).toBe(1);
    expect(upvoteBtn.getAttribute('aria-pressed')).toBe('true');

    // Server responds with final confirmation
    const serverResponse: VoteResponse = {
      score: 11,
      upvotesCount: 11,
      downvotesCount: 0,
      myVote: 1,
    };
    responseSubject.next(serverResponse);
    responseSubject.complete();
    fixture.detectChanges();

    expect(component.effectiveScore()).toBe(11);
    expect(component.effectiveVote()).toBe(1);
    expect(toastServiceMock.error).not.toHaveBeenCalled();
  });

  it('reverts score and vote to previous state and shows toast on backend failure', () => {
    const errorSubject = new Subject<VoteResponse>();
    communityServiceMock.votePost.mockReturnValue(errorSubject.asObservable());

    const compiled = fixture.nativeElement as HTMLElement;
    const upvoteBtn = compiled.querySelectorAll<HTMLButtonElement>('button')[0];
    upvoteBtn.click();
    fixture.detectChanges();

    // Optimistic state
    expect(component.effectiveScore()).toBe(11);
    expect(component.effectiveVote()).toBe(1);

    // Backend failure (e.g. self-vote error)
    const apiError = new ApiError(
      {
        type: 'https://tpi.utn.frc/errors/self-vote',
        title: 'Self vote forbidden',
        status: 422,
        detail: 'Cannot vote own content',
        instance: '/api/community/posts/post-99/vote',
        requestId: 'req-1',
      },
      'self-vote',
    );
    errorSubject.error(apiError);
    fixture.detectChanges();

    // Reverted back to initial
    expect(component.effectiveScore()).toBe(10);
    expect(component.effectiveVote()).toBe(0);
    expect(upvoteBtn.getAttribute('aria-pressed')).toBe('false');

    // Toast triggered with translated error message
    expect(toastServiceMock.error).toHaveBeenCalledWith('No podés votar tu propio contenido.');
  });

  it('handles toggling off an active upvote', () => {
    fixture.componentRef.setInput('score', 5);
    fixture.componentRef.setInput('myVote', 1);
    fixture.detectChanges();

    const responseSubject = new Subject<VoteResponse>();
    communityServiceMock.votePost.mockReturnValue(responseSubject.asObservable());

    const compiled = fixture.nativeElement as HTMLElement;
    const upvoteBtn = compiled.querySelectorAll<HTMLButtonElement>('button')[0];
    upvoteBtn.click();
    fixture.detectChanges();

    // Toggling active upvote optimistically cancels it (score 5 -> 4, vote 1 -> 0)
    expect(component.effectiveScore()).toBe(4);
    expect(component.effectiveVote()).toBe(0);
    expect(upvoteBtn.getAttribute('aria-pressed')).toBe('false');

    responseSubject.next({
      score: 4,
      upvotesCount: 4,
      downvotesCount: 0,
      myVote: 0,
    });
    responseSubject.complete();
  });

  it('handles switching from downvote to upvote with delta of +2', () => {
    fixture.componentRef.setInput('score', -1);
    fixture.componentRef.setInput('myVote', -1);
    fixture.detectChanges();

    communityServiceMock.votePost.mockReturnValue(
      of({
        score: 1,
        upvotesCount: 1,
        downvotesCount: 0,
        myVote: 1,
      }),
    );

    const compiled = fixture.nativeElement as HTMLElement;
    const upvoteBtn = compiled.querySelectorAll<HTMLButtonElement>('button')[0];
    upvoteBtn.click();
    fixture.detectChanges();

    expect(component.effectiveScore()).toBe(1);
    expect(component.effectiveVote()).toBe(1);
    expect(communityServiceMock.votePost).toHaveBeenCalledWith('post-99', 1);
  });

  it('dispatches to voteAnswer when targetType is answer', () => {
    fixture.componentRef.setInput('targetType', 'answer');
    fixture.componentRef.setInput('targetId', 'answer-123');
    fixture.detectChanges();

    communityServiceMock.voteAnswer.mockReturnValue(
      of({
        score: 9,
        upvotesCount: 9,
        downvotesCount: 0,
        myVote: -1,
      }),
    );

    const compiled = fixture.nativeElement as HTMLElement;
    const downvoteBtn = compiled.querySelectorAll<HTMLButtonElement>('button')[1];
    downvoteBtn.click();
    fixture.detectChanges();

    expect(communityServiceMock.voteAnswer).toHaveBeenCalledWith('answer-123', -1);
  });

  it('does not trigger vote when disabled is true', () => {
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const upvoteBtn = compiled.querySelectorAll<HTMLButtonElement>('button')[0];
    upvoteBtn.click();
    fixture.detectChanges();

    expect(communityServiceMock.votePost).not.toHaveBeenCalled();
    expect(component.effectiveScore()).toBe(10);
  });
});
