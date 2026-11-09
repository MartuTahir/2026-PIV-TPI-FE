import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericTimeline, type GenericTimelineItem } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import type { TimelineEntry } from '../../data-access/privacy.models';

/**
 * What happened to a request, when and with which role, never with the name of an admin: the
 * person sees roles only. Events are translated; an event this version does not know shows
 * the generic text instead of a raw code.
 */
@Component({
  selector: 'app-request-timeline',
  standalone: true,
  imports: [GenericTimeline],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-timeline
      orientation="vertical"
      [items]="items()"
      [ariaLabel]="i18n.t('privacy.timeline.label')"
    />
  `,
})
export class RequestTimelineComponent {
  protected readonly i18n = inject(I18nPort);

  readonly entries = input<readonly TimelineEntry[] | undefined>();

  protected readonly items = computed<GenericTimelineItem[]>(() => {
    this.i18n.lang();
    return (this.entries() ?? []).map((entry, index) => ({
      id: `${index}-${entry.event}`,
      title: this.eventText(entry.event),
      timestamp: new Date(entry.at),
      description: entry.actorRole
        ? this.i18n.t('privacy.timeline.byRole', { role: this.roleText(entry.actorRole) })
        : undefined,
      tone: /REJECT|FAIL|CANCEL/.test(entry.event)
        ? 'danger'
        : /COMPLETED|APPROVED/.test(entry.event)
          ? 'success'
          : 'primary',
    }));
  });

  private eventText(event: string): string {
    const key = `privacy.timeline.events.${event}`;
    const text = this.i18n.t(key);
    return text === key ? this.i18n.t('privacy.timeline.events.UNKNOWN') : text;
  }

  private roleText(role: string): string {
    const key = `privacy.timeline.roles.${role}`;
    const text = this.i18n.t(key);
    return text === key ? this.i18n.t('privacy.timeline.roles.UNKNOWN') : text;
  }
}
