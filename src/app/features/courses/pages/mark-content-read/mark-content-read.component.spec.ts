import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { RoadmapStore } from '../../../roadmap/data-access/roadmap/roadmap.store';
import { MarkContentReadComponent } from './mark-content-read.component';

describe('MarkContentReadComponent', () => {
  it('gates the reading action on the capability and reacts to changes', () => {
    const allowed = signal(false);
    const markContentRead = vi.fn();
    const ensureOpen = vi.fn();
    TestBed.configureTestingModule({
      imports: [MarkContentReadComponent],
      providers: [
        provideFakeI18n(),
        { provide: PermissionsService, useValue: { can: () => allowed() } },
        {
          provide: RoadmapStore,
          useValue: {
            sections: signal([{ activities: [{ id: 'node-1', contentId: 'content-1' }] }]),
            completedNodeIds: signal(new Set<string>()),
            ensureOpen,
            markContentRead,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(MarkContentReadComponent);
    fixture.componentRef.setInput('courseCohortId', 'cohort-1');
    fixture.componentRef.setInput('contentId', 'content-1');
    fixture.detectChanges();
    expect(fixture.componentInstance.nodes()).toEqual([]);
    expect(ensureOpen).not.toHaveBeenCalled();

    allowed.set(true);
    fixture.detectChanges();
    expect(fixture.componentInstance.pendingIds()).toEqual(['node-1']);
    expect(ensureOpen).toHaveBeenCalledWith('cohort-1');
    fixture.componentInstance.markRead();
    expect(markContentRead).toHaveBeenCalledWith('node-1');

    allowed.set(false);
    fixture.detectChanges();
    expect(fixture.componentInstance.nodes()).toEqual([]);
  });
});
