import { HttpResourceRef } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ReadContract } from '../../data-access/read-contract.model';
import { ReadContractsService } from '../../data-access/read-contracts.service';
import { ReadContractsPageComponent } from './read-contracts-page.component';

interface FakeResourceState<T> {
  value?: T;
  isLoading?: boolean;
  error?: unknown;
}

interface FakeResource<T> {
  value: () => T | undefined;
  isLoading: () => boolean;
  error: () => unknown;
  reload: () => boolean;
  reloadCalls: number;
}

function stubResource<T>(state: FakeResourceState<T>): FakeResource<T> {
  const fake: FakeResource<T> = {
    value: (): T | undefined => state.value,
    isLoading: (): boolean => state.isLoading ?? false,
    error: (): unknown => state.error,
    reload: (): boolean => {
      fake.reloadCalls++;
      return true;
    },
    reloadCalls: 0,
  };
  return fake;
}

function buildContract(overrides: Partial<ReadContract> = {}): ReadContract {
  return {
    sourceTeam: 'T03',
    sourceName: 'Desafios',
    topic: 'challenges.results',
    mechanism: 'KAFKA',
    eventTypes: ['CHALLENGE_COMPLETED'],
    contractStatus: 'AGREED',
    contractVersion: 'v1',
    freshness: 'FRESH',
    lastEventAt: '2026-09-27T10:00:00Z',
    eventsProcessed: 12,
    duplicatesDiscarded: 2,
    deadLettered: 1,
    minutesSinceLastEvent: 3,
    thresholdMinutes: 15,
    ...overrides,
  };
}

describe('ReadContractsPageComponent', () => {
  let fixture: ComponentFixture<ReadContractsPageComponent>;
  let contracts: FakeResource<ReadContract[]>;

  async function createFixture(state: FakeResourceState<ReadContract[]>): Promise<void> {
    contracts = stubResource(state);
    const serviceStub = {
      contractsResource: (): HttpResourceRef<ReadContract[] | undefined> =>
        contracts as unknown as HttpResourceRef<ReadContract[] | undefined>,
    };
    await TestBed.configureTestingModule({
      imports: [ReadContractsPageComponent],
      providers: [{ provide: ReadContractsService, useValue: serviceStub }],
    }).compileComponents();
    fixture = TestBed.createComponent(ReadContractsPageComponent);
    fixture.detectChanges();
  }

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('init_loading_showsSpinnerAndNoCards', async () => {
    // GIVEN / WHEN
    await createFixture({ isLoading: true });

    // THEN
    expect(element().querySelector('generic-spinner')).not.toBeNull();
    expect(element().querySelectorAll('app-read-contract-card').length).toBe(0);
  });

  it('init_error_showsErrorCalloutAndRetryReloadsTheResource', async () => {
    // GIVEN
    await createFixture({ error: new Error('503') });
    expect(element().textContent).toContain('No se pudieron cargar los contratos de lectura');

    // WHEN
    const retry = Array.from(element().querySelectorAll('button')).find(
      button => button.textContent?.trim() === 'Reintentar',
    );
    retry?.click();

    // THEN
    expect(retry).toBeDefined();
    expect(contracts.reloadCalls).toBe(1);
  });

  it('init_emptyRegistry_showsEmptyState', async () => {
    // GIVEN / WHEN
    await createFixture({ value: [] });

    // THEN
    expect(element().querySelector('generic-empty-state')).not.toBeNull();
    expect(element().querySelectorAll('app-read-contract-card').length).toBe(0);
  });

  it('init_noValueYet_defaultsToAnEmptyList', async () => {
    // GIVEN / WHEN
    await createFixture({});

    // THEN
    expect(fixture.componentInstance.contracts()).toEqual([]);
  });

  it('init_contractsLoaded_rendersOneCardPerTheme', async () => {
    // GIVEN / WHEN
    await createFixture({
      value: [buildContract(), buildContract({ sourceTeam: 'T02', sourceName: 'Cursos' })],
    });

    // THEN
    expect(element().querySelectorAll('app-read-contract-card').length).toBe(2);
    expect(element().textContent).toContain('Cursos');
  });

  it('summary_mixedContracts_countsThemesAgreedAndStale', async () => {
    // GIVEN / WHEN
    await createFixture({
      value: [
        buildContract({ sourceTeam: 'T03', contractStatus: 'AGREED', freshness: 'FRESH' }),
        buildContract({ sourceTeam: 'T08', contractStatus: 'AGREED', freshness: 'STALE' }),
        buildContract({
          sourceTeam: 'T02',
          contractStatus: 'REQUEST_READY',
          freshness: 'NO_EVENTS',
        }),
        buildContract({
          sourceTeam: 'T04',
          contractStatus: 'NO_CONTRACT',
          freshness: 'NOT_APPLICABLE',
        }),
      ],
    });

    // THEN
    expect(fixture.componentInstance.summary()).toEqual({ total: 4, agreed: 2, stale: 1 });
    expect(element().querySelector('.summary')?.textContent).toContain('4 temas');
    expect(element().querySelector('.summary')?.textContent).toContain('2 acordados');
    expect(element().querySelector('.summary')?.textContent).toContain('1 desactualizado');
  });

  it('summary_noStaleTheme_saysAllFresh', async () => {
    // GIVEN / WHEN
    await createFixture({ value: [buildContract()] });

    // THEN
    expect(element().querySelector('.summary')?.textContent).toContain('ninguno desactualizado');
  });
});
