import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericDrawer,
  GenericInput,
  GenericOptionCard,
  GenericOptionCards,
  GenericSelect,
  GenericSelectOption,
  GenericSwitch,
  GenericTabItem,
  GenericTabs,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import {
  NOTEBOOK_STUDENT_KEY_DAILY_CAP,
  NotebookAnswerLength,
  NotebookDepth,
  NotebookProfile,
  NotebookProfileInput,
  NotebookTeachingStyle,
  NotebookTone,
} from '../../../data-access/notebook.models';

/** Letters, numbers, spaces and `. ' -` only, as the backend validates `display_name`. */
const DISPLAY_NAME = /^[\p{L}\p{N} .'-]*$/u;

/** The two tabs of the settings: how the assistant explains, and the key it answers with. */
export type NotebookSettingsTab = 'assistant' | 'key';

/** Which key answers: the course's or the student's own. */
export type NotebookKeyChoice = 'course' | 'student';

type OptionField = 'tone' | 'teachingStyle' | 'depth' | 'answerLength';

/** "Guardar" after "Restablecer de cero": which saved profiles to drop. */
export interface NotebookProfileRestore {
  /** "Usar en todas" was on: the default profile goes too. */
  readonly everywhere: boolean;
  /** The conversation has a profile of its own; an inherited one has nothing to drop. */
  readonly ownProfile: boolean;
}

/** What the student is editing in "Asistente"; nothing of it is saved until "Guardar". */
export interface NotebookAssistantDraft {
  readonly displayName: string;
  readonly tone: string;
  readonly teachingStyle: string;
  readonly depth: string;
  readonly answerLength: string;
  readonly instructions: string;
  /** "Usar en todas mis conversaciones": also save it as the default profile. */
  readonly saveAsDefault: boolean;
}

/**
 * The draft of a saved profile. "Usar en todas mis conversaciones" starts off in a conversation,
 * even one that inherits the default, so a change there stays there unless the student turns it
 * on. In the default conversation the profile saved is the default one: on, and fixed.
 */
export function draftFromProfile(
  profile: NotebookProfile,
  inConversation: boolean,
): NotebookAssistantDraft {
  return {
    displayName: profile.displayName ?? '',
    tone: profile.tone,
    teachingStyle: profile.teachingStyle,
    depth: profile.depth,
    answerLength: profile.answerLength,
    instructions: profile.instructions ?? '',
    saveAsDefault: !inConversation,
  };
}

/**
 * The draft "Restablecer de cero" leaves: no name, no instructions and no option chosen. The
 * front picks no value for the student; "Usar en todas" keeps what it said.
 */
export function blankDraft(current: NotebookAssistantDraft): NotebookAssistantDraft {
  return {
    displayName: '',
    tone: '',
    teachingStyle: '',
    depth: '',
    answerLength: '',
    instructions: '',
    saveAsDefault: current.saveAsDefault,
  };
}

/** Whether nothing is written nor chosen: "Restablecer de cero" would change nothing. */
export function isBlank(draft: NotebookAssistantDraft): boolean {
  return sameDraft(draft, blankDraft(draft));
}

/**
 * The body of `PUT .../profile` for a draft. What is empty or not chosen is left out: the
 * contract lets every field be missing.
 */
export function profileInput(
  draft: NotebookAssistantDraft,
  inConversation: boolean,
): NotebookProfileInput {
  const name = draft.displayName.trim();
  const instructions = draft.instructions.trim();
  return {
    ...(name ? { displayName: name } : {}),
    ...(draft.tone ? { tone: draft.tone as NotebookTone } : {}),
    ...(draft.teachingStyle ? { teachingStyle: draft.teachingStyle as NotebookTeachingStyle } : {}),
    ...(draft.depth ? { depth: draft.depth as NotebookDepth } : {}),
    ...(draft.answerLength ? { answerLength: draft.answerLength as NotebookAnswerLength } : {}),
    ...(instructions ? { instructions } : {}),
    ...(inConversation && draft.saveAsDefault ? { saveAsDefault: true } : {}),
  };
}

function sameDraft(a: NotebookAssistantDraft, b: NotebookAssistantDraft): boolean {
  return (Object.keys(a) as (keyof NotebookAssistantDraft)[]).every(key =>
    typeof a[key] === 'string'
      ? String(a[key]).trim() === String(b[key]).trim()
      : a[key] === b[key],
  );
}

/** One group of options of the assistant, shown as same-width buttons in a grid. */
interface OptionGroup {
  readonly field: OptionField;
  readonly columns: number;
  readonly options: readonly GenericSelectOption[];
}

/**
 * "Configuración" of the notebook: how the assistant explains ("Asistente") and the key it answers
 * with ("Key y modelo"). Everything is a draft copied from what is saved each time it opens:
 * "Guardar" applies it, while "Cancelar", the close button, Esc or a click outside drop it.
 */
@Component({
  selector: 'app-notebook-settings-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    // Applied by its selector to the <generic-drawer> below (focus trap and return), not by an
    // attribute; check:overlay-focus asks for it in every component with a modal or a drawer.
    OverlayFocusDirective,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericDrawer,
    GenericInput,
    GenericOptionCards,
    GenericSelect,
    GenericSwitch,
    GenericTabs,
    GenericTextarea,
    TPipe,
  ],
  templateUrl: './notebook-settings-drawer.component.html',
  styleUrl: './notebook-settings-drawer.component.css',
})
export class NotebookSettingsDrawerComponent {
  private readonly i18n = inject(I18nPort);

  readonly open = model(false);
  /** The profile in force in the conversation on screen; `undefined` while it loads. */
  readonly profile = input<NotebookProfile | undefined>(undefined);
  readonly profileFailed = input(false);
  /** A conversation (not the default one) is on screen: its profile can stay its own. */
  readonly inConversation = input(false);
  readonly saving = input(false);
  /** Message of the last failed save, already translated. */
  readonly error = input<string | null>(null);
  /** The key that answers now. */
  readonly keySource = input<NotebookKeyChoice>('course');
  readonly hasOwnKey = input(false);
  /** What the course key gives, already written ("Interacciones 34/40 · créditos 12.50"). */
  readonly courseKeySummary = input('');
  /** Choosing the key and the model needs a backend that can save it; until then it only shows. */
  readonly keyChoiceEnabled = input(false);
  /** Models the teacher enabled for the student keys; empty until the backend sends them. */
  readonly studentModels = input<readonly string[]>([]);

  readonly save = output<NotebookProfileInput>();
  /**
   * "Guardar" after "Restablecer de cero": drop what was saved (`DELETE .../profile`) instead of
   * saving a blank one, so a conversation inherits the default again and the default goes back to
   * the base. Sent with the loaded profile, so it says whether there is one of its own.
   */
  readonly restore = output<NotebookProfileRestore>();
  readonly reloadProfile = output<void>();
  /** The student confirmed leaving for their keys in the profile. */
  readonly manageKeys = output<void>();

  protected readonly tab = signal<NotebookSettingsTab>('assistant');
  protected readonly draft = signal<NotebookAssistantDraft | null>(null);
  protected readonly keyDraft = signal<NotebookKeyChoice>('course');
  protected readonly modelDraft = signal('');
  protected readonly resetOpen = signal(false);
  protected readonly leaveOpen = signal(false);
  private wasOpen = false;

  protected readonly tabs = computed<GenericTabItem[]>(() => [
    { id: 'assistant', label: this.i18n.t('courses.notebook.settings.tabs.assistant') },
    { id: 'key', label: this.i18n.t('courses.notebook.settings.tabs.key') },
  ]);

  /** Nothing written nor chosen: "Restablecer de cero" would change nothing. */
  protected readonly blank = computed(() => {
    const draft = this.draft();
    return !draft || isBlank(draft);
  });

  /** A conversation that follows the default: it has no profile of its own to drop. */
  protected readonly inherits = computed(
    () => this.inConversation() && this.profile()?.source !== 'conversation',
  );
  /**
   * "Guardar" after "Restablecer de cero" in a conversation that inherits, with "Usar en todas"
   * off: nothing can be dropped, so the drawer says so instead of closing with nothing done.
   */
  protected readonly inheritedNotice = signal(false);

  /**
   * In a conversation only its own profile is dropped: the confirmation says so, and says that one
   * that inherits needs "Usar en todas" on to go back to the base.
   */
  protected readonly resetMessage = computed(() => {
    if (!this.inConversation() || this.draft()?.saveAsDefault) {
      return 'courses.notebook.settings.resetConfirm.message';
    }
    return this.inherits()
      ? 'courses.notebook.settings.resetConfirm.messageInherited'
      : 'courses.notebook.settings.resetConfirm.messageConversation';
  });

  protected readonly nameInvalid = computed(
    () => !DISPLAY_NAME.test(this.draft()?.displayName ?? ''),
  );

  protected readonly groups = computed<OptionGroup[]>(() => {
    const profile = this.profile();
    if (!profile) return [];
    const fields: OptionField[] = ['tone', 'teachingStyle', 'depth', 'answerLength'];
    return fields.map(field => {
      const values: readonly string[] = profile.options[field];
      return {
        field,
        columns: values.length === 3 ? 3 : 2,
        options: values.map(value => ({
          value,
          label: this.i18n.t(`courses.notebook.profile.${field}.${value}`),
        })),
      };
    });
  });

  protected readonly keyOptions = computed<GenericOptionCard[]>(() => {
    const course = this.courseKeySummary();
    return [
      {
        value: 'course',
        title: this.i18n.t('courses.notebook.settings.key.course'),
        icon: 'users',
        ...(course ? { description: course } : {}),
      },
      {
        value: 'student',
        title: this.i18n.t('courses.notebook.settings.key.own'),
        icon: 'key',
        description: this.hasOwnKey()
          ? this.i18n.t('courses.notebook.settings.key.ownSummary', {
              cap: NOTEBOOK_STUDENT_KEY_DAILY_CAP,
            })
          : this.i18n.t('courses.notebook.settings.key.ownMissing'),
      },
    ];
  });

  protected readonly modelOptions = computed<GenericSelectOption[]>(() =>
    this.studentModels().map(name => ({ value: name, label: name })),
  );

  constructor() {
    // Each opening copies what is saved; closing in any way but "Guardar" drops the draft.
    effect(() => {
      const open = this.open();
      const profile = this.profile();
      untracked(() => {
        if (!open) {
          this.wasOpen = false;
          this.draft.set(null);
          this.inheritedNotice.set(false);
          this.resetOpen.set(false);
          this.leaveOpen.set(false);
          return;
        }
        if (!this.wasOpen) {
          this.wasOpen = true;
          this.tab.set('assistant');
          this.keyDraft.set(this.keySource());
          this.modelDraft.set(this.studentModels()[0] ?? '');
        }
        if (this.draft() === null && profile) {
          this.draft.set(draftFromProfile(profile, this.inConversation()));
        }
      });
    });
  }

  protected onTab(id: string): void {
    this.tab.set(id === 'key' ? 'key' : 'assistant');
  }

  protected patch(changes: Partial<NotebookAssistantDraft>): void {
    const draft = this.draft();
    if (draft) this.draft.set({ ...draft, ...changes });
    this.inheritedNotice.set(false);
  }

  /** Chooses an option; the one already chosen, touched again, is left unchosen. */
  protected pick(field: OptionField, value: string): void {
    this.patch({ [field]: this.value(field) === value ? '' : value });
  }

  protected value(field: OptionField): string {
    return this.draft()?.[field] ?? '';
  }

  protected pickKey(value: string | undefined): void {
    if (this.keyChoiceEnabled() && (value === 'course' || value === 'student')) {
      this.keyDraft.set(value);
    }
  }

  /** Confirmed "Restablecer de cero": only the draft changes, until "Guardar". */
  protected resetDraft(): void {
    const draft = this.draft();
    if (draft) this.draft.set(blankDraft(draft));
  }

  protected cancel(): void {
    this.open.set(false);
  }

  /**
   * Applies the draft; a draft equal to what is saved only closes, with nothing sent, and a blank
   * one drops what was saved.
   */
  protected submit(): void {
    const draft = this.draft();
    const profile = this.profile();
    if (!draft || !profile || this.nameInvalid() || this.saving()) return;
    if (sameDraft(draft, draftFromProfile(profile, this.inConversation()))) {
      this.open.set(false);
      return;
    }
    if (isBlank(draft)) {
      if (this.inherits() && !draft.saveAsDefault) {
        this.inheritedNotice.set(true);
        return;
      }
      this.restore.emit({
        everywhere: draft.saveAsDefault,
        ownProfile: profile.source === 'conversation',
      });
      return;
    }
    this.save.emit(profileInput(draft, this.inConversation()));
  }
}
