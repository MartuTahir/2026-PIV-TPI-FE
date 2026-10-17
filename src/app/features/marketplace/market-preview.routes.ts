import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { I18nPort } from '../../core/i18n';

/** Development-only market view with the application shell and mock data. */
export const MARKET_PREVIEW_ROUTES: Routes = [
  {
    path: '',
    title: () => inject(I18nPort).t('marketplace.preview.routeTitle'),
    loadComponent: () =>
      import('./pages/market-preview-page/market-preview-page.component').then(
        m => m.MarketPreviewPageComponent,
      ),
  },
  {
    path: 'shop/:courseId',
    title: () => inject(I18nPort).t('marketplace.preview.store.routeTitle'),
    loadComponent: () =>
      import('./pages/market-preview-store-page/market-preview-store-page.component').then(
        m => m.MarketPreviewStorePageComponent,
      ),
  },
  {
    path: 'goals/:courseId',
    title: () => inject(I18nPort).t('marketplace.preview.goals.routeTitle'),
    loadComponent: () =>
      import('./pages/market-preview-goals-page/market-preview-goals-page.component').then(
        m => m.MarketPreviewGoalsPageComponent,
      ),
  },
  {
    path: 'orders/:courseId',
    title: () => inject(I18nPort).t('marketplace.preview.orders.routeTitle'),
    loadComponent: () =>
      import('./pages/market-preview-orders-page/market-preview-orders-page.component').then(
        m => m.MarketPreviewOrdersPageComponent,
      ),
  },
  {
    path: 'auctions/:courseId',
    title: () => inject(I18nPort).t('marketplace.preview.auctions.routeTitle'),
    loadComponent: () =>
      import('./pages/market-preview-auctions-page/market-preview-auctions-page.component').then(
        m => m.MarketPreviewAuctionsPageComponent,
      ),
  },
  {
    path: 'chests/:courseId',
    title: () => inject(I18nPort).t('marketplace.preview.chests.routeTitle'),
    loadComponent: () =>
      import('./pages/market-preview-chests-page/market-preview-chests-page.component').then(
        m => m.MarketPreviewChestsPageComponent,
      ),
  },
];
