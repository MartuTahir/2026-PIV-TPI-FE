import { HttpErrorResponse } from '@angular/common/http';
import { computed } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { fakeResource } from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CredentialsConsumption } from '../../../admin/slices/17-ai-consumption/data-access/ai-consumption.models';
import { AiConsumptionService } from '../../../admin/slices/17-ai-consumption/data-access/ai-consumption.service';
import { MyKeysConsumptionComponent } from './my-keys-consumption.component';

const key = (patch: Record<string, unknown> = {}): CredentialsConsumption['items'][number] => ({
  credentialId: 'k1',
  providerKey: 'openai-compatible',
  displayName: 'Mi Groq',
  scope: 'USER',
  courseCohortId: null,
  fundedUsd: '10.0000',
  consumedUsd: '2.5000',
  remainingUsd: '7.5000',
  since: null,
  lastMovement: null,
  periodSpentUsd: '1.2500',
  ...patch,
});

describe('MyKeysConsumptionComponent', () => {
  let fixture: ComponentFixture<MyKeysConsumptionComponent>;
  let funds: ReturnType<typeof fakeResource<CredentialsConsumption | undefined>>;

  function render(value: CredentialsConsumption | undefined): HTMLElement {
    funds = fakeResource<CredentialsConsumption | undefined>(value);
    // Like a real httpResource, value() throws while it is in error.
    const stored = funds.value;
    Object.assign(funds, {
      value: computed(() => {
        if (funds.error()) {
          throw new Error('ResourceValueError');
        }
        return stored();
      }),
    });
    TestBed.configureTestingModule({
      imports: [MyKeysConsumptionComponent],
      providers: [
        provideSpanishI18n(),
        { provide: AiConsumptionService, useValue: { myCredentialsResource: () => funds } },
      ],
    });
    fixture = TestBed.createComponent(MyKeysConsumptionComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('showsWhatEachKeySpentThisMonthAndItsBalance', () => {
    const host = render({ items: [key(), key({ credentialId: 'k2', displayName: 'Mi Claude' })] });

    expect(host.querySelectorAll('.key').length).toBe(2);
    expect(host.textContent).toContain('Mi Groq');
    expect(host.textContent).toContain('Gastado este mes');
    expect(host.textContent).toContain('1,25');
    expect(host.textContent).toContain('7,50');
    expect(host.querySelector('.depleted')).toBeNull();
  });

  it('flagsAKeyWithoutBalance', () => {
    const host = render({ items: [key({ remainingUsd: '-0.2000' })] });

    expect(host.querySelector('.depleted')?.textContent).toContain('Sin saldo');
  });

  it('doesNotFlagAKeyThatWasNeverFunded', () => {
    const host = render({
      items: [key({ fundedUsd: '0.0000', consumedUsd: '0.0000', remainingUsd: '0.0000' })],
    });

    expect(host.querySelector('.depleted')).toBeNull();
    expect(host.querySelector('.amounts')?.textContent).toContain('—');
  });

  it('staysSilentWhenTheServiceHasNothingForThisTeacher', () => {
    const host = render(undefined);
    funds.error.set(new HttpErrorResponse({ status: 404 }));
    fixture.detectChanges();

    expect(host.querySelector('generic-callout')).toBeNull();
  });

  it('stillReportsAForbiddenResponse', () => {
    const host = render(undefined);
    funds.error.set(new HttpErrorResponse({ status: 403 }));
    fixture.detectChanges();

    expect(host.querySelector('generic-callout')).not.toBeNull();
  });

  it('staysOutOfTheWayWhenTheTeacherHasNoKeys', () => {
    const host = render({ items: [] });

    expect(host.querySelector('.consumption')).toBeNull();
    expect(host.textContent?.trim()).toBe('');
  });

  it('asksToRetryWhenItCannotLoad', () => {
    const host = render(undefined);
    funds.error.set({ status: 500 });
    fixture.detectChanges();

    expect(host.querySelector('generic-callout')?.textContent).toContain('Reintentar');
    host.querySelector<HTMLElement>('generic-button')?.click();
    expect(funds.reload).toHaveBeenCalled();
  });

  it('showsASkeletonWhileLoading', () => {
    const host = render(undefined);
    funds.isLoading.set(true);
    fixture.detectChanges();

    expect(host.querySelector('generic-skeleton')).not.toBeNull();
  });
});
