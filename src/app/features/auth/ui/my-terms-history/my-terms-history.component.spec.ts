import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpResourceRef } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { elementOf, textOf } from '../../../../testing/dom.testing';
import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import { MyTermsHistoryPageResponse, TermsHistoryEvent } from '../../../../core/models/auth.model';
import { TermsService } from '../../data-access/terms.service';
import { MyTermsHistoryComponent } from './my-terms-history.component';

type EventsPage = MyTermsHistoryPageResponse;

interface FakeResource<T> {
  value: () => T | undefined;
  isLoading: () => boolean;
  error: () => unknown;
}

function fakeResource<T>(state: {
  value?: T;
  isLoading?: boolean;
  error?: unknown;
}): FakeResource<T> {
  return {
    value: () => state.value,
    isLoading: () => state.isLoading ?? false,
    error: () => state.error,
  };
}

function eventsPage(events: TermsHistoryEvent[]): EventsPage {
  return { content: events, page: 0, size: 10, totalElements: events.length, totalPages: 1 };
}

async function createFixture(
  resource: FakeResource<EventsPage>,
): Promise<ComponentFixture<MyTermsHistoryComponent>> {
  await TestBed.configureTestingModule({
    imports: [MyTermsHistoryComponent],
    providers: [
      provideFakeI18n({ 'myTermsHistory.entryVersion': 'v. {{ version }}' }),
      {
        provide: TermsService,
        useValue: {
          myHistoryResource: (): HttpResourceRef<EventsPage | undefined> =>
            resource as unknown as HttpResourceRef<EventsPage | undefined>,
        },
      },
    ],
  }).compileComponents();
  return TestBed.createComponent(MyTermsHistoryComponent);
}

describe('MyTermsHistoryComponent', () => {
  it('shows an empty state when the account never accepted or revoked anything', async () => {
    const fixture = await createFixture(fakeResource({ value: eventsPage([]) }));
    fixture.detectChanges();
    expect(elementOf(fixture).querySelector('generic-empty-state')).toBeTruthy();
  });

  it('lists ACCEPTED and REVOKED events with their version', async () => {
    const fixture = await createFixture(
      fakeResource({
        value: eventsPage([
          { versionCode: 'v1', eventType: 'ACCEPTED', occurredAt: '2025-01-01T00:00:00Z' },
          { versionCode: 'v1', eventType: 'REVOKED', occurredAt: '2025-06-01T00:00:00Z' },
          { versionCode: 'v2', eventType: 'ACCEPTED', occurredAt: '2025-06-02T00:00:00Z' },
        ]),
      }),
    );
    fixture.detectChanges();
    expect(elementOf(fixture).querySelectorAll('.event').length).toBe(3);
    expect(textOf(fixture)).toContain('v1');
    expect(textOf(fixture)).toContain('v2');
  });

  it('lives inside its own collapsible section, like the other term histories', async () => {
    const fixture = await createFixture(fakeResource({ value: eventsPage([]) }));
    fixture.detectChanges();
    const disclosure = elementOf(fixture).querySelector('generic-disclosure');
    expect(disclosure).toBeTruthy();
    expect(disclosure?.querySelector('generic-empty-state')).toBeTruthy();
  });
});
