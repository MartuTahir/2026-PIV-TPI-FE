/**
 * Motion of the help mascot as pure logic: no `three`, no DOM, no WebGL.
 *
 * `MascotMotion` is a small state machine. The renderer asks it for a {@link MascotPose} every
 * frame and applies that pose to the 3D model. Keeping the motion here makes it testable in a
 * plain unit test, with an injected clock and random source.
 */

/** Animation roles a pet model may offer as clips (resolved by name in `help-mascot.clips.ts`). */
export type ClipRole = 'idle' | 'greet' | 'hop' | 'cheer' | 'sig';

/** A clip the renderer should play once, for at most `cap` seconds, if the model has it. */
export interface ClipRequest {
  readonly role: Exclude<ClipRole, 'idle'>;
  readonly cap: number;
}

/** How a pet moves around: flying pets float, ground pets stand. */
export type PetType = 'fly' | 'ground';

/** Whole-body gestures a pet can do from time to time. `clip` plays a clip of the model. */
export type SignatureName = 'clip' | 'peck' | 'scan' | 'look' | 'swoop' | 'fade';

/** 2D offset in scene units, relative to where the mascot rests. */
export interface Offset {
  readonly x: number;
  readonly y: number;
}

/** Everything the renderer needs to draw one frame. */
export interface MascotPose {
  /** False while the mascot has not entered yet, or has already left. */
  readonly visible: boolean;
  readonly x: number;
  readonly y: number;
  /** Uniform scale (1 at rest, around 0 while appearing or leaving). */
  readonly scale: number;
  readonly squashX: number;
  readonly squashY: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
  /** Opacity multiplier for translucent materials (1 = untouched). */
  readonly fade: number;
  /** Speed multiplier for rotors and saucers. */
  readonly spin: number;
  /** Wing flap amplitude multiplier (procedural owl). */
  readonly flap: number;
  /** Head yaw the mascot should look at, or `null` to look around by itself. */
  readonly look: number | null;
}

/** Personality of one pet: how it rests, which gesture it repeats and how it "talks". */
export interface Persona {
  /** Vertical bob: [amplitude, frequency]. */
  readonly bob: readonly [number, number];
  /** Sideways turn: [amplitude, frequency]. */
  readonly yaw: readonly [number, number];
  /** Rocking: [amplitude, frequency]. */
  readonly roll: readonly [number, number];
  readonly sig: {
    readonly name: SignatureName;
    /** Whole-body gesture used when the model has no clip for `clip`. */
    readonly fallback?: SignatureName;
    readonly dur: number;
    /** Seconds between gestures: [min, max]. */
    readonly every: readonly [number, number];
  };
  /** Head nod while talking: [amplitude, frequency]. */
  readonly talk: readonly [number, number];
}

const FLY: Persona = {
  bob: [0.045, 2.0],
  yaw: [0.2, 0.8],
  roll: [0.06, 1.4],
  sig: { name: 'clip', fallback: 'swoop', dur: 0.8, every: [5, 8] },
  talk: [0.04, 6],
};

const GROUND: Persona = {
  bob: [0.02, 2.2],
  yaw: [0.16, 0.7],
  roll: [0.04, 1.2],
  sig: { name: 'clip', fallback: 'peck', dur: 0.8, every: [5, 8] },
  talk: [0.06, 8],
};

/** Pets with a personality of their own. Any other pet uses the flying or ground default. */
const PERSONAS: Readonly<Record<string, Persona>> = {
  chicken: {
    bob: [0.03, 2.0],
    yaw: [0.2, 0.7],
    roll: [0.05, 3.0],
    sig: { name: 'peck', dur: 0.8, every: [3.5, 6] },
    talk: [0.09, 11],
  },
  drone: {
    bob: [0.02, 4.2],
    yaw: [0.15, 0.9],
    roll: [0.08, 1.3],
    sig: { name: 'scan', dur: 1.1, every: [5, 8] },
    talk: [0.04, 9],
  },
  owl: {
    bob: [0.04, 1.8],
    yaw: [0.18, 0.7],
    roll: [0.03, 1.1],
    sig: { name: 'look', dur: 1.6, every: [4, 7] },
    talk: [0.05, 7.5],
  },
  bat: {
    bob: [0.05, 3.4],
    yaw: [0.3, 1.1],
    roll: [0.12, 2.2],
    sig: { name: 'swoop', dur: 0.8, every: [4, 6] },
    // Slow nod: a faster one looks nervous on a bat.
    talk: [0.03, 4],
  },
  ghost: {
    bob: [0.05, 1.6],
    yaw: [0.2, 0.6],
    roll: [0.04, 0.9],
    sig: { name: 'fade', dur: 1.4, every: [6, 9] },
    talk: [0.05, 7.5],
  },
  ovni: {
    bob: [0.035, 1.5],
    yaw: [0.12, 0.6],
    roll: [0.09, 1.1],
    sig: { name: 'scan', dur: 1.1, every: [5, 8] },
    talk: [0.03, 5],
  },
};

/**
 * Personality of a pet.
 * @param kind value of the avatar's `pet` field
 * @param type flying or ground, to pick the default
 * @returns its own persona, or the default of its type
 */
export function personaOf(kind: string, type: PetType): Persona {
  return PERSONAS[kind] ?? (type === 'fly' ? FLY : GROUND);
}

/** Duration in seconds of each effect. */
const DURATION = { appear: 0.6, exit: 0.28, hop: 0.45, cheer: 0.9 } as const;
/** Heights of the jumps, in scene units: small, the mascot has little room around it. */
const HOP_HEIGHT = 0.09;
const CHEER_HEIGHT = 0.11;

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

const easeOutBack = (k: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
};
const easeInQuad = (k: number): number => k * k;
const easeInOut = (k: number): number => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

/** What a still, fully visible mascot looks like. */
const REST: MascotPose = {
  visible: true,
  x: 0,
  y: 0,
  scale: 1,
  squashX: 1,
  squashY: 1,
  yaw: 0,
  pitch: 0,
  roll: 0,
  fade: 1,
  spin: 1,
  flap: 1,
  look: null,
};

export interface MotionOptions {
  /** Value of the avatar's `pet` field. */
  readonly kind: string;
  readonly type: PetType;
  /** Source of randomness, injectable so tests are deterministic. */
  readonly random?: () => number;
  /** `prefers-reduced-motion`: when true nothing flies, jumps or turns. */
  readonly reducedMotion?: () => boolean;
}

interface ActiveSignature {
  readonly t0: number;
  readonly dir: 1 | -1;
  readonly name: SignatureName;
  readonly dur: number;
}

export class MascotMotion {
  private readonly persona: Persona;
  private readonly random: () => number;
  private readonly reduced: () => boolean;

  private hidden = true;
  private leftScene = false;
  private appear: { readonly t0: number; readonly from: Offset } | null = null;
  private exit: { readonly t0: number; readonly to: Offset } | null = null;
  private hopAt: number | null = null;
  private cheerAt: number | null = null;
  private talk: { readonly t0: number; readonly t1: number } | null = null;
  private signature: ActiveSignature | null = null;
  private signatureNext = 0;
  private roles: ReadonlySet<ClipRole> = new Set();
  private requests: ClipRequest[] = [];

  constructor(private readonly options: MotionOptions) {
    this.persona = personaOf(options.kind, options.type);
    this.random = options.random ?? Math.random;
    this.reduced = options.reducedMotion ?? ((): boolean => false);
  }

  /** The mascot has gone (its exit finished): the stage can hide itself. */
  get gone(): boolean {
    return this.leftScene;
  }

  /** Tells the motion which clip roles the loaded model has, so gestures can fall back. */
  setClipRoles(roles: ReadonlySet<ClipRole>): void {
    this.roles = roles;
  }

  /** Clips the renderer should play now. Reading them empties the list. */
  takeClipRequests(): ClipRequest[] {
    const taken = this.requests;
    this.requests = [];
    return taken;
  }

  /** Appears flying from `from` (the info button) and greets. */
  enter(time: number, from: Offset): void {
    this.hidden = false;
    this.leftScene = false;
    this.exit = null;
    this.signature = null;
    this.signatureNext = 0;
    if (this.reduced()) {
      this.appear = null;
      return;
    }
    this.appear = { t0: time, from };
    this.requests.push({ role: 'greet', cap: 1.8 });
  }

  /** Leaves flying towards `to`. Once finished, {@link gone} is true. */
  leave(time: number, to: Offset): void {
    if (this.hidden) {
      this.leftScene = true;
      return;
    }
    this.appear = null;
    this.signature = null;
    if (this.reduced()) {
      this.hidden = true;
      this.leftScene = true;
      return;
    }
    this.exit = { t0: time, to };
  }

  hop(time: number): void {
    if (this.hidden || this.reduced()) return;
    this.hopAt = time;
    this.requests.push({ role: 'hop', cap: 0.9 });
  }

  cheer(time: number): void {
    if (this.hidden || this.reduced()) return;
    this.cheerAt = time;
    this.requests.push({ role: 'cheer', cap: 1.5 });
  }

  /** "Talks" for `seconds`: a soft nod. */
  speak(time: number, seconds: number): void {
    if (this.hidden || this.reduced()) return;
    this.talk = { t0: time, t1: time + clamp(seconds, 0.5, 3) };
  }

  /** Does its signature gesture now (normally it does it by itself from time to time). */
  gesture(time: number): void {
    if (this.hidden || this.reduced()) return;
    this.startSignature(time);
  }

  /**
   * The pose at `time` (seconds, monotonic).
   * @param time current time in seconds
   * @returns what the renderer has to draw
   */
  update(time: number): MascotPose {
    if (this.reduced()) {
      return { ...REST, visible: !this.hidden };
    }

    const kind = this.options.kind;
    const P = this.persona;
    let x = 0;
    let y = 0;
    let scale = this.hidden ? 0.0001 : 1;
    let squashX = 1;
    let squashY = 1;
    let yaw = 0;
    let pitch = 0;
    let roll = 0;
    let fade = 1;
    let spin = 1;
    let flap = 1;
    let look: number | null = null;

    // Rest: organic breathing, multi-harmonic bob and sway with natural inertia.
    // Combining two out-of-phase harmonics avoids the stiff, robotic sine wave.
    const bobH1 = Math.sin(time * P.bob[1]) * P.bob[0];
    const bobH2 = Math.sin(time * P.bob[1] * 0.47 + 1.2) * (P.bob[0] * 0.35);
    y += bobH1 + bobH2;

    const yawH1 = Math.sin(time * P.yaw[1]) * P.yaw[0];
    const yawH2 = Math.sin(time * P.yaw[1] * 0.38 + 2.1) * (P.yaw[0] * 0.25);
    yaw += -0.32 + yawH1 + yawH2;

    const rollH1 = Math.sin(time * P.roll[1]) * P.roll[0];
    const rollH2 = Math.sin(time * P.roll[1] * 0.52 + 0.8) * (P.roll[0] * 0.3);
    roll += rollH1 + rollH2;

    // Banking physics: when drifting horizontally/vertically, tilt slightly in direction of motion
    if (this.options.type === 'fly') {
      roll += -yawH1 * 0.45;
      pitch += bobH1 * 0.35;
    }

    if (kind === 'drone') {
      x += (Math.sin(time * 23) + Math.sin(time * 37) * 0.5) * 0.0035;
      y += (Math.sin(time * 29) + Math.sin(time * 43) * 0.5) * 0.0028;
      pitch += Math.sin(time * 19) * 0.015;
    } else if (kind === 'ghost') {
      x += (Math.sin(time * 0.5) + Math.sin(time * 1.3 + 1.7) * 0.5) * 0.035;
    } else if (kind === 'bat') {
      x += Math.sin(time * 1.1) * 0.025;
    }

    // Signature gesture: only when nothing else is going on.
    if (!this.signature && this.signatureNext === 0 && !this.hidden) {
      this.signatureNext = time + this.between(P.sig.every);
    }
    if (!this.signature && !this.hidden && this.signatureNext !== 0 && time >= this.signatureNext) {
      if (this.isQuiet()) this.startSignature(time);
      else this.signatureNext = time + 0.5;
    }
    if (this.signature) {
      const sig = this.signature;
      const k = (time - sig.t0) / sig.dur;
      if (k >= 1) {
        this.signature = null;
      } else {
        const d = sig.dir;
        const wave = Math.sin(Math.PI * k);
        switch (sig.name) {
          case 'clip':
            yaw += wave * 0.1 * d;
            break;
          case 'peck':
            pitch += Math.abs(Math.sin(2 * Math.PI * k)) * 0.42;
            y -= Math.abs(Math.sin(2 * Math.PI * k)) * 0.025;
            break;
          case 'scan':
            yaw += Math.sin(2 * Math.PI * k) * 0.7 * d;
            roll += Math.sin(2 * Math.PI * k) * 0.18 * d;
            break;
          case 'look':
            look = wave * 0.85 * d;
            yaw += wave * 0.12 * d;
            break;
          case 'swoop':
            y -= wave * 0.08;
            x += wave * 0.035 * d;
            roll += wave * 0.4 * d;
            break;
          case 'fade':
            fade = 1 - 0.75 * wave;
            y -= wave * 0.03;
            break;
        }
      }
    }

    // Entrance: smooth cinematic arc from the button with overshoot and banking.
    if (this.appear) {
      const k = (time - this.appear.t0) / DURATION.appear;
      if (k >= 1) {
        this.appear = null;
      } else {
        const t = clamp(k, 0, 1);
        const inverse = 1 - t;
        // Ease-out cubic with parabolic arc (lift higher mid-flight for natural trajectory)
        const arcY = Math.sin(Math.PI * t) * 0.12;
        x += this.appear.from.x * (inverse * inverse * inverse);
        y += this.appear.from.y * (inverse * inverse) + arcY;
        scale = Math.max(easeOutBack(t), 0.0001);
        yaw += inverse * Math.PI * 1.5;
        // Subtle banking during entry flight
        roll += Math.sin(Math.PI * t) * (this.appear.from.x > 0 ? -0.2 : 0.2);
      }
    }

    // Hop when the step changes. Each pet does it its own way.
    if (this.hopAt !== null) {
      const k = (time - this.hopAt) / DURATION.hop;
      if (k >= 1) {
        this.hopAt = null;
      } else {
        const s = Math.sin(Math.PI * k);
        y += s * (kind === 'bat' ? HOP_HEIGHT * 0.7 : HOP_HEIGHT);
        if (kind !== 'bat') {
          const squash = 0.06 * Math.sin(2 * Math.PI * k) * (1 - k);
          squashY *= 1 + squash;
          squashX *= 1 - squash * 0.6;
        }
        if (kind === 'chicken') roll += Math.sin(4 * Math.PI * k) * 0.16;
        else if (kind === 'drone') pitch -= s * 0.25;
        else if (kind === 'owl') flap = Math.max(flap, 1 + 1.6 * s);
        else if (kind === 'bat') roll += s * 0.12;
        else if (kind === 'ghost') squashY *= 1 + 0.1 * s;
      }
    }

    // Cheer on the last step.
    if (this.cheerAt !== null) {
      const k = (time - this.cheerAt) / DURATION.cheer;
      if (k >= 1) {
        this.cheerAt = null;
      } else {
        y += Math.abs(Math.sin(Math.PI * 2 * k)) * CHEER_HEIGHT;
        squashY *= 1 + 0.05 * Math.sin(Math.PI * 4 * k) * (1 - k);
        const turn = easeInOut(k) * Math.PI * 2;
        if (kind === 'drone') {
          roll += turn;
          spin = Math.max(spin, 4);
        } else if (kind === 'bat') {
          pitch += turn;
        } else if (kind === 'owl') {
          yaw += turn;
          flap = Math.max(flap, 2.6);
        } else if (kind === 'ghost') {
          yaw += turn;
          fade *= 0.6 + 0.4 * Math.abs(Math.cos(6 * Math.PI * k));
        } else if (kind === 'ovni') {
          yaw += turn * 2;
          spin = Math.max(spin, 5);
        } else {
          yaw += turn;
        }
      }
    }

    // Talking.
    if (this.talk) {
      if (time >= this.talk.t1) {
        this.talk = null;
      } else {
        const envelope = Math.min((time - this.talk.t0) / 0.15, (this.talk.t1 - time) / 0.2, 1);
        const e = clamp(envelope, 0, 1);
        if (kind !== 'bat') {
          squashY *= 1 + 0.035 * e * Math.sin(time * 15);
          squashX *= 1 - 0.02 * e * Math.sin(time * 15);
        }
        pitch += P.talk[0] * e * Math.sin(time * P.talk[1]);
        if (kind === 'drone') spin = Math.max(spin, 1 + 1.5 * e);
        if (kind === 'owl') look = 0.55 * e;
      }
    }

    // Exit: flies back to the button, spinning and shrinking.
    if (this.exit) {
      const k = (time - this.exit.t0) / DURATION.exit;
      const kk = clamp(k, 0, 1);
      const e = easeInQuad(kk);
      x += this.exit.to.x * e;
      y += this.exit.to.y * e;
      scale = Math.max(1 - e, 0.0001);
      yaw += kk * Math.PI * 1.5;
      if (k >= 1) {
        this.exit = null;
        this.hidden = true;
        this.leftScene = true;
      }
    }

    return {
      visible: !this.hidden,
      x,
      y,
      scale,
      squashX,
      squashY,
      yaw,
      pitch,
      roll,
      fade,
      spin,
      flap,
      look,
    };
  }

  /** Nothing else is going on, so a signature gesture will not clash with another effect. */
  private isQuiet(): boolean {
    return (
      !this.appear &&
      !this.exit &&
      this.hopAt === null &&
      this.cheerAt === null &&
      !this.talk &&
      !this.signature &&
      !this.hidden
    );
  }

  private startSignature(time: number): void {
    const P = this.persona;
    const dir: 1 | -1 = this.random() < 0.5 ? -1 : 1;
    let name = P.sig.name;
    let dur = P.sig.dur;
    if (name === 'clip') {
      if (this.roles.has('sig')) {
        this.requests.push({ role: 'sig', cap: 2.2 });
        // The model's clip does the gesture: the body only accompanies it for about as long.
        dur = Math.max(dur, 1.2);
      } else {
        name = P.sig.fallback ?? 'swoop';
      }
    }
    this.signature = { t0: time, dir, name, dur };
    this.signatureNext = time + dur + this.between(P.sig.every);
  }

  private between(range: readonly [number, number]): number {
    return range[0] + this.random() * (range[1] - range[0]);
  }
}
