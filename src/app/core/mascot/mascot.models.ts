/** Mascots an organization can pick; `NONE` means it shows no mascot at all. */
export type MascotKind = 'ROBOT' | 'NONE';

/** A mascot the selectors offer. `NONE` is not an option: the switch turns the mascot off. */
export interface MascotOption {
  kind: Exclude<MascotKind, 'NONE'>;
  /** i18n key of the name shown in the selector. */
  labelKey: string;
}

/** Catalog of the selectors. A new mascot is added here and in `app-platform-mascot`. */
export const MASCOT_OPTIONS: readonly MascotOption[] = [
  { kind: 'ROBOT', labelKey: 'mascot.kinds.robot' },
];

/** Where the mascot of an organization is shown. */
export interface MascotSettings {
  mascot: MascotKind;
  onSignIn: boolean;
  forStudents: boolean;
  forStaff: boolean;
}

/** Everything off: what an organization starts with. */
export const MASCOT_SETTINGS_OFF: MascotSettings = {
  mascot: 'NONE',
  onSignIn: false,
  forStudents: false,
  forStaff: false,
};
