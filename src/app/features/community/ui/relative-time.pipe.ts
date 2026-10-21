import { Pipe, PipeTransform, inject } from '@angular/core';

import { I18nPort } from '../../../core/i18n';

/**
 * Transforms an ISO date string into a localized relative time description
 * (e.g., "hace 5 minutos", "hace 2 horas", "hace 3 días").
 */
@Pipe({
  name: 'relativeTime',
})
export class RelativeTimePipe implements PipeTransform {
  private readonly i18n = inject(I18nPort);

  transform(value: string | null | undefined): string {
    if (!value) return '';

    const date = new Date(value);
    if (isNaN(date.getTime())) return '';

    return formatRelativeTime(date, new Date(), this.i18n.currentLang());
  }
}

/**
 * Formats difference between target date and current date into localized relative text.
 */
export function formatRelativeTime(date: Date, now: Date = new Date(), lang = 'es'): string {
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);

  if (diffSec < 60) {
    return lang.startsWith('en') ? 'just now' : 'recién';
  }

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    if (lang.startsWith('en')) {
      return diffMin === 1 ? '1 minute ago' : `${diffMin} minutes ago`;
    }
    return diffMin === 1 ? 'hace 1 minuto' : `hace ${diffMin} minutos`;
  }

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    if (lang.startsWith('en')) {
      return diffHours === 1 ? '1 hour ago' : `${diffHours} hours ago`;
    }
    return diffHours === 1 ? 'hace 1 hora' : `hace ${diffHours} horas`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) {
    if (lang.startsWith('en')) {
      return diffDays === 1 ? '1 day ago' : `${diffDays} days ago`;
    }
    return diffDays === 1 ? 'hace 1 día' : `hace ${diffDays} días`;
  }

  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) {
    if (lang.startsWith('en')) {
      return diffMonths === 1 ? '1 month ago' : `${diffMonths} months ago`;
    }
    return diffMonths === 1 ? 'hace 1 mes' : `hace ${diffMonths} meses`;
  }

  const diffYears = Math.floor(diffDays / 365);
  if (lang.startsWith('en')) {
    return diffYears === 1 ? '1 year ago' : `${diffYears} years ago`;
  }
  return diffYears === 1 ? 'hace 1 año' : `hace ${diffYears} años`;
}
