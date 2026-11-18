import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OrganizationScopedStorageService } from '../../core/organization/organization-scoped-storage.service';
import { StudentTourState } from './student-tour.state';

describe('StudentTourState', () => {
  const navigateByUrl = vi.fn().mockResolvedValue(true);
  const setSessionItem = vi.fn();
  let state: StudentTourState;

  beforeEach(() => {
    navigateByUrl.mockClear();
    setSessionItem.mockClear();
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { navigateByUrl } },
        { provide: OrganizationScopedStorageService, useValue: { setSessionItem } },
      ],
    });
    state = TestBed.inject(StudentTourState);
  });

  it('starts without the practice unit', () => {
    expect(state.practiceUnit()).toBe(false);
  });

  it('enters the theory node: leaves the flag for the practical one and opens the quiz', () => {
    state.enter('theory', 'c1');

    expect(setSessionItem).toHaveBeenCalledWith('student-tour', 'resume', 'practical:c1');
    expect(navigateByUrl).toHaveBeenCalledWith(
      '/challenges/theoretical/attempts/practica?courseId=c1&tour=1',
    );
  });

  it('enters the practical node: leaves the flag for the shop and opens the setup', () => {
    state.enter('practical', 'c1');

    expect(setSessionItem).toHaveBeenCalledWith('student-tour', 'resume', 'goShop:c1');
    expect(navigateByUrl).toHaveBeenCalledWith('/desktop-setup?courseId=c1');
  });

  it('encodes the course, so an odd id never changes the route', () => {
    state.enter('practical', 'a/b?c');

    expect(navigateByUrl).toHaveBeenCalledWith('/desktop-setup?courseId=a%2Fb%3Fc');
  });
});
