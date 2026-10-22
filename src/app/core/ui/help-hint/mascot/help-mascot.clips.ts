import type { ClipRole } from './help-mascot.pose';

/**
 * How each role is looked up among the clips of a model. Names come without the armature
 * prefix (`CharacterArmature|Wave` is `Wave`). The first pattern that matches wins; a role
 * with no match stays empty and the mascot does only its whole-body motion for it.
 *
 * Modeled on the clip names of the 18 Harbor pets (`Idle`, `Flying_Idle`, `Wave`, `Jump`, `Yes`,
 * `Fast_Flying`, `Robot_Dance`, `Eating`, `Bat_Flying`...).
 */
const ROLE_PATTERNS: Readonly<Record<ClipRole, readonly RegExp[]>> = {
  idle: [/^(flying_idle|idle|robot_idle|robot_standing|stand|bat_flying)$/i],
  greet: [/^(wave|robot_wave)$/i, /^yes$/i],
  hop: [/^(jump|robot_jump|jump_toidle)$/i, /^(yes|robot_yes)$/i],
  cheer: [/^robot_dance$/i, /^(wave|robot_wave)$/i, /^fast_flying$/i, /^jump$/i],
  sig: [/^(wave|robot_wave|robot_thumbsup)$/i, /^eating$/i, /^(no|robot_no)$/i, /^yes$/i],
};

const ROLES: readonly ClipRole[] = ['idle', 'greet', 'hop', 'cheer', 'sig'];

/** Clip name without its armature prefix. */
export function shortClipName(name: string): string {
  return name.replace(/^.*\|/, '');
}

/**
 * Picks the clip that plays each role.
 * @param names clip names of the loaded model
 * @returns role -> original clip name, only for the roles the model can play
 */
export function resolveClipRoles(names: readonly string[]): Partial<Record<ClipRole, string>> {
  const resolved: Partial<Record<ClipRole, string>> = {};
  for (const role of ROLES) {
    for (const pattern of ROLE_PATTERNS[role]) {
      const found = names.find(name => pattern.test(shortClipName(name)));
      if (found !== undefined) {
        resolved[role] = found;
        break;
      }
    }
  }
  return resolved;
}
