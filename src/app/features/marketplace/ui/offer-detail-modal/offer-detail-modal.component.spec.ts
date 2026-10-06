import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { OfferDetailModalComponent } from './offer-detail-modal.component';

const OFFER: MarketplaceOffer = {
  id: 7,
  courseId: 'course-1',
  templateId: 'tpl-shield',
  itemType: 'SHIELD',
  name: 'Escudo Rúnico',
  description: 'Protege tu racha.',
  coinPrice: 350,
  limitedStock: true,
  availableStock: 3,
  configuration: { effectSummary: 'Absorbe 2 golpes' },
};

@Component({
  standalone: true,
  imports: [OfferDetailModalComponent],
  template: `
    <app-offer-detail-modal [offer]="offer" [(open)]="isOpen">
      <button footer type="button" class="projected-action">Acción</button>
    </app-offer-detail-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ModalHostComponent {
  readonly offer = OFFER;
  readonly isOpen = signal(false);
}

describe('OfferDetailModalComponent', () => {
  let fixture: ComponentFixture<ModalHostComponent>;
  let host: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModalHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalHostComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  function open(): void {
    fixture.componentInstance.isOpen.set(true);
    fixture.detectChanges();
  }

  it('renders nothing while closed', () => {
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(host.querySelector('.projected-action')).toBeNull();
  });

  it('renders the offer details when open', () => {
    open();

    const dialog = host.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Escudo Rúnico');
    expect(dialog?.textContent).toContain('Absorbe 2 golpes');
  });

  it('projects [footer] content into the modal footer slot', () => {
    open();

    const action = host.querySelector('.projected-action');
    expect(action).not.toBeNull();
    expect(action?.closest('[role="dialog"] footer')).not.toBeNull();
    expect(action?.closest('.tpi-modal-body')).toBeNull();
  });
});
