import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ArcadeTone } from '@2026-p4-fe/ui';

import { ContractStatus, ReadContract } from '../../data-access/read-contract.model';
import {
  describeContractStatus,
  describeFreshness,
  describeMechanism,
  ReadContractCardComponent,
} from './read-contract-card.component';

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

describe('describeContractStatus', () => {
  const cases: readonly (readonly [ContractStatus, ArcadeTone, string])[] = [
    ['AGREED', 'green', 'Acordado'],
    ['REQUEST_READY', 'cyan', 'Solicitud lista'],
    ['IN_PROGRESS', 'gold', 'En curso'],
    ['PENDING', 'neutral', 'Pendiente'],
    ['NO_CONTRACT', 'neutral', 'Sin contrato'],
  ];

  for (const [status, tone, label] of cases) {
    it(`describeContractStatus_${status}_returns${label.replace(/ /g, '')}Badge`, () => {
      expect(describeContractStatus(status)).toEqual({ tone, label });
    });
  }

  it('describeContractStatus_unknownStatus_fallsBackToTheRawValue', () => {
    // GIVEN: a status the backend may add before the frontend knows it
    const unknown = 'SUSPENDED' as ContractStatus;

    // WHEN / THEN
    expect(describeContractStatus(unknown)).toEqual({ tone: 'neutral', label: 'SUSPENDED' });
  });
});

describe('describeMechanism', () => {
  it('describeMechanism_knownMechanisms_returnReadableLabels', () => {
    expect(describeMechanism('KAFKA')).toBe('Kafka');
    expect(describeMechanism('REST')).toBe('REST');
    expect(describeMechanism('KAFKA_REST')).toBe('Kafka + REST');
    expect(describeMechanism('NONE')).toBe('Sin envío de datos');
  });
});

describe('describeFreshness', () => {
  it('describeFreshness_fresh_returnsUpToDateBadgeWithMinutes', () => {
    expect(
      describeFreshness(buildContract({ freshness: 'FRESH', minutesSinceLastEvent: 3 })),
    ).toEqual({
      tone: 'green',
      label: 'Al día · hace 3 min',
    });
  });

  it('describeFreshness_stale_returnsStaleBadgeWithThreshold', () => {
    const contract = buildContract({
      freshness: 'STALE',
      minutesSinceLastEvent: 16,
      thresholdMinutes: 15,
    });

    expect(describeFreshness(contract)).toEqual({
      tone: 'red',
      label: 'Desactualizado · 16 min (umbral 15 min)',
    });
  });

  it('describeFreshness_staleWithoutMinutes_returnsPlainStaleBadge', () => {
    const contract = buildContract({ freshness: 'STALE', minutesSinceLastEvent: null });

    expect(describeFreshness(contract)).toEqual({ tone: 'red', label: 'Desactualizado' });
  });

  it('describeFreshness_noEvents_returnsNoEventsBadge', () => {
    expect(describeFreshness(buildContract({ freshness: 'NO_EVENTS' }))).toEqual({
      tone: 'neutral',
      label: 'Sin eventos todavía',
    });
  });

  it('describeFreshness_notApplicable_returnsNotApplicableBadge', () => {
    expect(describeFreshness(buildContract({ freshness: 'NOT_APPLICABLE' }))).toEqual({
      tone: 'neutral',
      label: 'No aplica',
    });
  });
});

describe('ReadContractCardComponent', () => {
  let fixture: ComponentFixture<ReadContractCardComponent>;

  async function render(contract: ReadContract): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [ReadContractCardComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(ReadContractCardComponent);
    fixture.componentRef.setInput('contract', contract);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('render_agreedKafkaContract_showsIdentityStatusTopicAndEventTypes', async () => {
    // GIVEN / WHEN
    const element = await render(buildContract());

    // THEN
    const text = element.textContent ?? '';
    expect(text).toContain('T03');
    expect(text).toContain('Desafios');
    expect(text).toContain('Acordado');
    expect(text).toContain('v1');
    expect(text).toContain('Kafka');
    expect(text).toContain('challenges.results');
    expect(text).toContain('CHALLENGE_COMPLETED');
    expect(text).toContain('Al día · hace 3 min');
  });

  it('render_freshContract_showsTheThreeCounters', async () => {
    // GIVEN / WHEN
    const element = await render(buildContract());

    // THEN
    expect(element.querySelectorAll('generic-stat').length).toBe(3);
  });

  it('render_undefinedTopicAndNoEventTypes_showsPendingPlaceholders', async () => {
    // GIVEN / WHEN
    const element = await render(
      buildContract({
        topic: null,
        eventTypes: [],
        contractVersion: null,
        contractStatus: 'PENDING',
      }),
    );

    // THEN
    const text = element.textContent ?? '';
    expect(text).toContain('A definir');
    expect(text).toContain('Sin tipos de evento acordados');
    expect(text).not.toContain('v1');
  });

  it('render_themeWithoutData_hidesCountersAndLastEvent', async () => {
    // GIVEN / WHEN
    const element = await render(
      buildContract({
        sourceTeam: 'T04',
        mechanism: 'NONE',
        topic: null,
        eventTypes: [],
        contractStatus: 'NO_CONTRACT',
        freshness: 'NOT_APPLICABLE',
      }),
    );

    // THEN
    expect(element.querySelectorAll('generic-stat').length).toBe(0);
    expect(element.textContent).toContain('No aplica');
    expect(element.textContent).not.toContain('Último evento');
  });

  it('render_noEventsYet_showsDashForTheLastEvent', async () => {
    // GIVEN / WHEN
    const element = await render(
      buildContract({ freshness: 'NO_EVENTS', lastEventAt: null, minutesSinceLastEvent: null }),
    );

    // THEN
    expect(element.querySelector('.last-event')?.textContent).toContain('—');
    expect(element.textContent).toContain('Sin eventos todavía');
  });
});
