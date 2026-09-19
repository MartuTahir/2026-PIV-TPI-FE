import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { Observable } from 'rxjs';
import { CatalogItem, Auction, InventoryItem } from './marketplace.models';

@Injectable({ providedIn: 'root' })
export class MarketplaceService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  getCatalog(courseId: string): Observable<CatalogItem[]> {
    return this.http.get<CatalogItem[]>(
      `${this.apiUrl}/api/v1/courses/${courseId}/marketplace/catalog`,
    );
  }

  purchase(courseId: string, itemId: string): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/api/v1/courses/${courseId}/marketplace/purchase`, {
      itemId,
    });
  }

  getAuctions(courseId: string): Observable<Auction[]> {
    return this.http.get<Auction[]>(
      `${this.apiUrl}/api/v1/courses/${courseId}/marketplace/auctions`,
    );
  }

  placeBid(courseId: string, auctionId: string, amount: number): Observable<void> {
    return this.http.post<void>(
      `${this.apiUrl}/api/v1/courses/${courseId}/marketplace/auctions/${auctionId}/bid`,
      { amount },
    );
  }

  getInventory(courseId: string): Observable<InventoryItem[]> {
    return this.http.get<InventoryItem[]>(
      `${this.apiUrl}/api/v1/courses/${courseId}/marketplace/inventory`,
    );
  }
}
