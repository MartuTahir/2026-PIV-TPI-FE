import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  GenericButton,
  GenericCard,
  GenericInput,
  GenericSegmented,
  GenericSelect,
  GenericSwitch,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { ROADMAP_HELP_TOPICS } from '../../help-topics';
import type { CourseMentor } from '../../data-access/mentor/course-mentor.service';
import {
  DEFAULT_MENTOR_LOOK,
  MENTOR_COLORS,
  MENTOR_HAIR_STYLES,
  MENTOR_NAME_MAX_LENGTH,
  type MentorHair,
  type MentorLook,
  cleanMentorName,
} from '../../domain/npc/mentor-look';
import { MentorPreviewComponent } from '../mentor-preview/mentor-preview.component';

/**
 * "Personaje guía" section of the course editor (HU-69, T-69.2): the teacher renames the guide
 * and picks its hair (short, long or bald) and beard (with or without), each with its color, with
 * a 3D preview. The robe, the book and each biome's accessory are fixed. Only presentation: the
 * page loads and saves.
 */
@Component({
  selector: 'app-mentor-editor',
  imports: [
    HelpHintComponent,
    GenericButton,
    GenericCard,
    GenericInput,
    GenericSegmented,
    GenericSelect,
    GenericSwitch,
    MentorPreviewComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mentor-editor.component.html',
  styleUrl: './mentor-editor.component.css',
})
export class MentorEditorComponent {
  protected readonly helpTopics = ROADMAP_HELP_TOPICS;
  /** What the course has saved (null fields = Hernán's defaults). */
  readonly mentor = input.required<CourseMentor>();
  /** A save is in flight: the form waits. */
  readonly saving = input(false);
  /** Message of a failed save, already translated; empty when there is none. */
  readonly error = input('');

  /** The teacher saves the guide. */
  readonly save = output<CourseMentor>();

  private readonly i18n = inject(I18nPort);

  /** Default name, as the world shows it. */
  protected readonly defaultName = computed(() => this.i18n.t('npc.name.archibaldo'));

  protected readonly name = signal('');
  protected readonly hair = signal<MentorHair>(DEFAULT_MENTOR_LOOK.hair);
  protected readonly hairColor = signal(DEFAULT_MENTOR_LOOK.hairColor);
  protected readonly beard = signal(DEFAULT_MENTOR_LOOK.beard);
  protected readonly beardColor = signal(DEFAULT_MENTOR_LOOK.beardColor);

  protected readonly maxName = MENTOR_NAME_MAX_LENGTH;

  protected readonly hairOptions = computed(() =>
    MENTOR_HAIR_STYLES.map(value => ({ value, label: this.i18n.t(`mentorEditor.hair.${value}`) })),
  );
  protected readonly colorOptions = computed(() =>
    MENTOR_COLORS.map(c => ({ value: c.hex, label: this.i18n.t(c.name) })),
  );

  /** The look being edited, for the preview and the save. */
  protected readonly look = computed<MentorLook>(() => ({
    hair: this.hair(),
    hairColor: this.hairColor(),
    beard: this.beard(),
    beardColor: this.beardColor(),
  }));

  /** Name to show in the preview description and the title. */
  protected readonly shownName = computed(() => cleanMentorName(this.name()) ?? this.defaultName());

  /** Something differs from what is saved: only then Save is enabled. */
  protected readonly changed = computed(() => {
    const saved = this.mentor();
    const savedLook = saved.look ?? DEFAULT_MENTOR_LOOK;
    const look = this.look();
    return (
      cleanMentorName(this.name()) !== saved.name ||
      (Object.keys(look) as (keyof MentorLook)[]).some(k => look[k] !== savedLook[k])
    );
  });

  constructor() {
    // A new saved value (first load, or after a save) resets the form to it
    effect(() => {
      const saved = this.mentor();
      untracked(() => this.fill(saved));
    });
  }

  protected onHair(value: string): void {
    if ((MENTOR_HAIR_STYLES as readonly string[]).includes(value))
      this.hair.set(value as MentorHair);
  }

  protected submit(): void {
    if (this.saving() || !this.changed()) return;
    const look = this.look();
    const isDefault = (Object.keys(look) as (keyof MentorLook)[]).every(
      k => look[k] === DEFAULT_MENTOR_LOOK[k],
    );
    this.save.emit({ name: cleanMentorName(this.name()), look: isDefault ? null : look });
  }

  /** Back to Hernán as he comes (still needs Save, so the teacher can undo it). */
  protected restoreDefaults(): void {
    this.fill({ name: null, look: null });
  }

  private fill(mentor: CourseMentor): void {
    const look = mentor.look ?? DEFAULT_MENTOR_LOOK;
    this.name.set(mentor.name ?? '');
    this.hair.set(look.hair);
    this.hairColor.set(look.hairColor);
    this.beard.set(look.beard);
    this.beardColor.set(look.beardColor);
  }
}
