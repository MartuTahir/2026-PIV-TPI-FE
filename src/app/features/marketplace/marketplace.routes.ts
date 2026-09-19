import { Routes } from '@angular/router';
import { CatalogPageComponent } from './pages/catalog-page/catalog-page.component';
import { AuctionsPageComponent } from './pages/auctions-page/auctions-page.component';
import { InventoryPageComponent } from './pages/inventory-page/inventory-page.component';

export const MARKETPLACE_ROUTES: Routes = [
  { path: '', component: CatalogPageComponent },
  { path: 'auctions', component: AuctionsPageComponent },
  { path: 'inventory', component: InventoryPageComponent },
];
