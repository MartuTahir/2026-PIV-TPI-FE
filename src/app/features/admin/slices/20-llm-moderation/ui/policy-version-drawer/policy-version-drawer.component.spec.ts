import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { CATEGORIES } from '../../data-access/moderation.fixture';
import { DEFAULT_CATEGORY_MAP, KNOWN_PROVIDER_CATEGORIES } from '../../data-access/policy-draft';
import { PolicyVersionDrawerComponent, VersionFormValue } from './policy-version-drawer.component';

describe('PolicyVersionDrawerComponent', () => {
  let fixture: ComponentFixture<PolicyVersionDrawerComponent>;
  let form: PolicyVersionDrawerComponent;

  function render(): VersionFormValue[] {
    TestBed.configureTestingModule({
      imports: [PolicyVersionDrawerComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(PolicyVersionDrawerComponent);
    form = fixture.componentInstance;
    fixture.componentRef.setInput('categories', CATEGORIES);
    fixture.componentRef.setInput('initialMap', DEFAULT_CATEGORY_MAP);
    fixture.componentRef.setInput('initialThresholds', {
      default: { media: 0.5, alta: 0.85 },
      'omni-moderation': { media: 0.86, alta: 0.9 },
    });
    fixture.componentRef.setInput('calibratedProviders', ['omni-moderation']);
    fixture.componentRef.setInput('targets', KNOWN_PROVIDER_CATEGORIES);
    fixture.detectChanges();
    const values: VersionFormValue[] = [];
    form.saved.subscribe(value => values.push(value));
    return values;
  }

  afterEach(() => fixture?.destroy());

  it('thresholds_listTheProvidersFirstAndMarkTheCalibratedOnes', () => {
    render();

    expect(form.thresholdRows().map(row => [row.provider, row.calibrated])).toEqual([
      ['omni-moderation', true],
      ['default', false],
    ]);
  });

  it('save_blocksAMapTheServiceWouldReject_andSaysWhereToFixIt', () => {
    const values = render();
    form.reason.set('motivo');
    form.setTarget('insult', 'none');
    form.setThreshold('omni-moderation', 'media', '0.95');

    form.save();

    expect(values).toEqual([]);
    expect(form.mapErrors()['insult']).toBe(
      'Solo una categoría de severidad baja puede no ser violación.',
    );
    expect(form.thresholdErrors()['omni-moderation']).toBe(
      '«Media» no puede ser mayor que «alta».',
    );
  });

  it('save_emitsMapThresholdsAndReason', () => {
    const values = render();
    form.reason.set('  calibrada  ');
    form.setThreshold('omni-moderation', 'alta', '0.92');

    form.save();

    expect(values.length).toBe(1);
    expect(values[0].reason).toBe('calibrada');
    expect(values[0].thresholds['omni-moderation']).toEqual({ media: 0.86, alta: 0.92 });
    expect(values[0].categoryMap['scunthorpe']).toBe('none');
  });
});
