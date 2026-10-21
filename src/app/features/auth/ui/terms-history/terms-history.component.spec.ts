import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpResourceRef } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { elementOf, textOf } from '../../../../testing/dom.testing';
import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import {
  TermsHistoryPageResponse,
  TermsOfServiceDocument,
  TermsVersionHistoryEntry,
} from '../../../../core/models/auth.model';
import { TermsService } from '../../data-access/terms.service';
import { TermsHistoryComponent } from './terms-history.component';

type HistoryPage = TermsHistoryPageResponse;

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

function historyPage(entries: TermsVersionHistoryEntry[]): HistoryPage {
  return { content: entries, page: 0, size: 10, totalElements: entries.length, totalPages: 1 };
}

const ENTRY: TermsVersionHistoryEntry = {
  versionCode: 'v1',
  status: 'RETIRED',
  effectiveFrom: '2025-01-01T00:00:00Z',
  retiredAt: '2026-01-01T00:00:00Z',
  changeSummary: 'Primera version, ahora retirada.',
};

const FULL_DOC: TermsOfServiceDocument = {
  versionCode: 'v1',
  effectiveFrom: '2025-01-01T00:00:00Z',
  enforcementDate: null,
  changeSummary: ENTRY.changeSummary,
  sections: {
    STUDENT: 'Texto completo retirado para estudiantes.',
    PROFESSOR: 'Texto completo retirado para profesores.',
    GESTOR: 'Texto completo retirado para gestores.',
    ADMIN: 'Texto completo retirado para administradores.',
  },
  upcoming: null,
};

async function createFixture(
  historyResource: FakeResource<HistoryPage>,
  versionResource: FakeResource<TermsOfServiceDocument>,
): Promise<ComponentFixture<TermsHistoryComponent>> {
  await TestBed.configureTestingModule({
    imports: [TermsHistoryComponent],
    providers: [
      provideFakeI18n(),
      {
        provide: TermsService,
        useValue: {
          historyResource: (): HttpResourceRef<HistoryPage | undefined> =>
            historyResource as unknown as HttpResourceRef<HistoryPage | undefined>,
          versionResource: (): HttpResourceRef<TermsOfServiceDocument | undefined> =>
            versionResource as unknown as HttpResourceRef<TermsOfServiceDocument | undefined>,
        },
      },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(TermsHistoryComponent);
  fixture.componentRef.setInput('role', 'STUDENT');
  return fixture;
}

describe('TermsHistoryComponent', () => {
  it('shows an empty state when there is no retired version', async () => {
    const fixture = await createFixture(fakeResource({ value: historyPage([]) }), fakeResource({}));
    fixture.detectChanges();
    expect(elementOf(fixture).querySelector('generic-empty-state')).toBeTruthy();
  });

  it('lists each retired version with its change summary, collapsed by default', async () => {
    const fixture = await createFixture(
      fakeResource({ value: historyPage([ENTRY]) }),
      fakeResource({}),
    );
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('Primera version, ahora retirada.');
    expect(textOf(fixture)).not.toContain('Texto completo retirado para estudiantes.');
  });

  it('fetches and shows the full text of the role section once a row is expanded', async () => {
    const fixture = await createFixture(
      fakeResource({ value: historyPage([ENTRY]) }),
      fakeResource({ value: FULL_DOC }),
    );
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      toggleVersion(versionCode: string, open: boolean): void;
    };
    component.toggleVersion('v1', true);
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('Texto completo retirado para estudiantes.');
  });

  it("keeps each version's change summary in its body, readable once the row is open", async () => {
    const fixture = await createFixture(
      fakeResource({ value: historyPage([ENTRY]) }),
      fakeResource({ value: FULL_DOC }),
    );
    fixture.detectChanges();
    const inner = elementOf(fixture).querySelector('li generic-disclosure');
    expect(inner?.querySelector('.change-summary')?.textContent).toContain(ENTRY.changeSummary);
  });
});
