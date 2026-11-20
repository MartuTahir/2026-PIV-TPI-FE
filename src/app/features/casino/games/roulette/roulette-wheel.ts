import * as THREE from 'three';

import { RouletteBetDraft, RouletteBetResult } from '../../data-access/casino-play.models';
import {
  CameraFitBounds,
  CasinoPalette,
  CasinoStage,
  RouletteFeltMarkings,
  collectChips,
  createChipStack,
  createMetalMaterial,
  createWoodMaterial,
  disposeChipStack,
  disposeObject3D,
  dropChipStack,
  parallel,
  payWinningChips,
  wait,
} from '../../ui/casino-3d';
import { feltSpotWorldPosition, spotId } from './roulette-board.model';
import {
  EUROPEAN_WHEEL_ORDER,
  ROULETTE_POCKET_ARC,
  ROULETTE_POCKET_COUNT,
  ROULETTE_RED_NUMBERS,
  planWheelSpin,
  pocketAngle,
  sampleWheelSpin,
} from './roulette-wheel.model';

/** Oval roulette table dimensions matching the 3D kit's roulette layout. */
const TABLE_RADIUS_X = 3.6;
const TABLE_RADIUS_Z = 2.2;

/** Position of the European wheel on the left side of the oval table. */
const WHEEL_CENTER_X = -1.92;
const WHEEL_CENTER_Z = 0.0;
const WHEEL_BASE_Y = 0.015;

/** Wheel radii in world units (1 unit = 100 mm). */
const BOWL_OUTER_RADIUS = 1.28;
const BALL_TRACK_RADIUS = 1.07;
const POCKET_RING_OUTER_RADIUS = 0.86;
const POCKET_BALL_RADIUS = 0.69;
const POCKET_RING_INNER_RADIUS = 0.56;
const BALL_RADIUS = 0.042;

/** Height levels inside the wheel bowl. */
const TRACK_HEIGHT = 0.245;
const POCKET_FLOOR_HEIGHT = 0.115;

/** Scale factor so 3D clay chip stacks fit crisply inside printed felt cells. */
const FELT_CHIP_SCALE = 0.44;

/** Where the croupier rakes losing chips and slides winning payouts. */
const DEALER_RAKE_TARGET: THREE.Vector3Like = { x: 0.4, y: 0, z: -1.75 };
const PLAYER_PAYOUT_TARGET: THREE.Vector3Like = { x: 1.5, y: 0, z: 1.85 };

/** Default camera framing showing the full European wheel, ball track, and printed layout. */
export const ROULETTE_CAMERA_POSITION: THREE.Vector3Like = { x: 0.0, y: 4.9, z: 5.2 };
export const ROULETTE_CAMERA_TARGET: THREE.Vector3Like = { x: 0.0, y: 0.05, z: 0.05 };

/** Bounding-box camera fit for betting & settlement (fills ~90% of desktop and mobile canvases). */
const ROULETTE_BETTING_FIT: CameraFitBounds = {
  center: { x: 0.0, y: 0.06, z: 0.32 },
  halfWidth: 3.92,
  halfDepth: 2.52,
  height: 0.4,
  direction: { x: 0.0, y: 0.56, z: 0.83 },
  fill: 0.94,
};

/** Close-up wheel framing during the spin so the player can clearly follow the bouncing ivory ball. */
const ROULETTE_SPIN_FIT: CameraFitBounds = {
  center: { x: WHEEL_CENTER_X, y: 0.12, z: WHEEL_CENTER_Z + 0.14 },
  halfWidth: 1.38,
  halfDepth: 1.38,
  height: 0.36,
  direction: { x: 0.1, y: 0.78, z: 0.62 },
  fill: 0.92,
};

/** Options for constructing {@link RouletteWheelScene}. */
export interface RouletteWheelSceneOptions {
  /** Localized labels printed onto the 3D oval felt layout. */
  readonly feltLabels?: RouletteFeltMarkings['labels'];
}

/**
 * European single-zero 3D roulette scene built on top of the shared {@link CasinoStage} kit.
 *
 * Includes:
 * - Oval green baize table with mahogany rail, leather bumper, and gold layout markings.
 * - Authentic single-zero wooden bowl with curved ball track, 8 alternating brass diamond
 *   deflectors, 37-pocket numbered rotor in exact European sequence separated by brass frets,
 *   central brass turret with 4-arm cross handle, and ivory ball.
 * - Live 3D clay chip stacks on the felt layout with croupier dolly marker, winning payout
 *   placement/slide, and losing rake sweep.
 */
export class RouletteWheelScene {
  private readonly stage: CasinoStage;
  private readonly wheelRoot = new THREE.Group();
  private readonly rotorGroup = new THREE.Group();
  private readonly ballMesh: THREE.Mesh;
  private readonly pocketHighlightMesh: THREE.Mesh;
  private readonly dollyGroup: THREE.Group;
  private readonly chipsRoot = new THREE.Group();

  private readonly chipStacks = new Map<
    string,
    { readonly amount: number; readonly group: THREE.Group }
  >();
  private readonly payoutStacks: THREE.Group[] = [];

  private rotorAngle = 0;
  private ballAngle = 0;
  private idleAngularVelocity = 0.34;
  private lastWinningNumber: number | null = 0;
  private spinning = false;
  private preSpinning = false;
  private disposed = false;

  private stopTick: (() => void) | null = null;
  private activeSpinAbort: AbortController | null = null;

  constructor(stage: CasinoStage, options: RouletteWheelSceneOptions = {}) {
    this.stage = stage;
    const { palette } = stage;

    const table = stage.createFeltTable({
      shape: 'oval',
      radius: TABLE_RADIUS_X,
      radiusZ: TABLE_RADIUS_Z,
      markings: {
        kind: 'roulette',
        labels: options.feltLabels,
      },
    });
    stage.scene.add(table);

    this.wheelRoot.name = 'roulette-wheel-root';
    this.wheelRoot.position.set(WHEEL_CENTER_X, WHEEL_BASE_Y, WHEEL_CENTER_Z);
    stage.scene.add(this.wheelRoot);

    this.buildWoodenBowl(palette);
    this.buildDiamondDeflectors(palette);

    this.rotorGroup.name = 'roulette-rotor';
    this.wheelRoot.add(this.rotorGroup);
    this.buildRotor(palette);

    this.pocketHighlightMesh = this.buildPocketHighlight(palette);
    this.pocketHighlightMesh.visible = false;
    this.rotorGroup.add(this.pocketHighlightMesh);

    this.ballMesh = this.buildBall(palette);
    this.wheelRoot.add(this.ballMesh);
    this.placeBallInPocket(0);

    this.dollyGroup = this.buildDolly(palette);
    this.dollyGroup.visible = false;
    stage.scene.add(this.dollyGroup);

    this.chipsRoot.name = 'roulette-felt-chips';
    stage.scene.add(this.chipsRoot);

    void stage.setCameraFit(ROULETTE_BETTING_FIT, 0);
    this.startIdleLoop();
    stage.requestRender();
  }

  /**
   * Begins an immediate smooth spin while the HTTP spin request is in flight,
   * so clicking "Girar" feels instantaneous.
   */
  startPreSpin(): void {
    if (this.disposed || this.stage.reducedMotion) return;
    this.preSpinning = true;
    this.pocketHighlightMesh.visible = false;
    this.dollyGroup.visible = false;
    void this.stage.setCameraFit(ROULETTE_SPIN_FIT, 550);
    this.stage.requestRender();
  }

  /** Stops the pre-spin glide (for example when the HTTP request returns an error). */
  cancelPreSpin(): void {
    this.preSpinning = false;
    void this.stage.setCameraFit(ROULETTE_BETTING_FIT, 450);
  }

  /**
   * Spins the wheel and launches the ball opposite to the rotor, bouncing across deflectors
   * and pocket frets until it settles dead-center in `winningNumber`.
   * Resolves after the animation finishes (~5.4 s normal, ~0.3 s under reduced motion).
   */
  spin(winningNumber: number): Promise<void> {
    if (this.disposed) return Promise.resolve();

    this.activeSpinAbort?.abort();
    const controller = new AbortController();
    this.activeSpinAbort = controller;

    this.preSpinning = false;
    this.spinning = true;
    this.pocketHighlightMesh.visible = false;
    this.dollyGroup.visible = false;
    this.lastWinningNumber = winningNumber;
    void this.stage.setCameraFit(ROULETTE_SPIN_FIT, 550);

    const reduced = this.stage.reducedMotion;
    const plan = planWheelSpin(winningNumber, {
      rotorStartAngle: this.rotorAngle,
      ballStartAngle: this.ballAngle,
      reducedMotion: reduced,
    });

    if (reduced) {
      const finalSample = sampleWheelSpin(plan, 1);
      this.rotorAngle = finalSample.rotorAngle;
      this.rotorGroup.rotation.y = this.rotorAngle;
      this.placeBallInPocket(winningNumber);
      this.highlightPocket(winningNumber);
      this.stage.requestRender();
      return wait(Math.round(plan.durationSeconds * 1000), {
        reducedMotion: false,
        signal: controller.signal,
      }).then(() => {
        this.spinning = false;
      });
    }

    return new Promise<void>(resolve => {
      let elapsed = 0;
      let finished = false;

      const complete = (): void => {
        if (finished) return;
        finished = true;
        this.spinning = false;
        removeSpinTick();
        controller.signal.removeEventListener('abort', onAbort);
        resolve();
      };

      const onAbort = (): void => complete();
      controller.signal.addEventListener('abort', onAbort, { once: true });

      const removeSpinTick = this.stage.addTickListener(dt => {
        if (this.disposed || controller.signal.aborted) {
          complete();
          return false;
        }
        elapsed += dt;
        const progress = Math.min(1, elapsed / plan.durationSeconds);
        const sample = sampleWheelSpin(plan, progress);

        this.rotorAngle = sample.rotorAngle;
        this.rotorGroup.rotation.y = this.rotorAngle;
        this.ballAngle = sample.ballAngle;

        const r =
          POCKET_BALL_RADIUS + (BALL_TRACK_RADIUS - POCKET_BALL_RADIUS) * sample.ballRadiusFactor;
        const baseY =
          POCKET_FLOOR_HEIGHT +
          (TRACK_HEIGHT - POCKET_FLOOR_HEIGHT) * Math.pow(sample.ballRadiusFactor, 0.85);
        this.ballMesh.position.set(
          Math.sin(sample.ballAngle) * r,
          baseY + BALL_RADIUS + sample.ballBounceHeight,
          Math.cos(sample.ballAngle) * r,
        );

        if (progress >= 1) {
          this.placeBallInPocket(winningNumber);
          this.highlightPocket(winningNumber);
          complete();
          return false;
        }
        return true;
      });
    });
  }

  /**
   * Synchronizes 3D clay chip stacks on the felt layout with the current DOM betting board.
   * Newly added or increased spots drop cleanly onto the felt with a crisp clay-chip settle.
   */
  syncBets(bets: readonly RouletteBetDraft[], animateSpotIds?: ReadonlySet<string>): void {
    if (this.disposed) return;

    const nextKeys = new Set<string>();
    let delayIndex = 0;

    for (const bet of bets) {
      const key = spotId(bet.type, bet.selection);
      nextKeys.add(key);

      const existing = this.chipStacks.get(key);
      if (existing?.amount === bet.amount) continue;

      if (existing) {
        this.chipsRoot.remove(existing.group);
        disposeChipStack(existing.group);
        this.chipStacks.delete(key);
      }

      const pos = feltSpotWorldPosition(bet.type, bet.selection, TABLE_RADIUS_X, TABLE_RADIUS_Z);
      const stack = createChipStack(bet.amount, undefined, {
        palette: this.stage.palette,
        maxPerColumn: 8,
      });
      stack.scale.setScalar(FELT_CHIP_SCALE);
      stack.position.set(pos.x, 0.004, pos.z);
      this.chipsRoot.add(stack);
      this.chipStacks.set(key, { amount: bet.amount, group: stack });

      const shouldDrop = !animateSpotIds || animateSpotIds.has(key);
      if (shouldDrop) {
        void dropChipStack(
          stack,
          { x: pos.x, y: 0.004, z: pos.z },
          {
            stage: this.stage,
            duration: 190,
            dropHeight: 0.2,
            delay: delayIndex * 28,
          },
        );
        delayIndex++;
      }
    }

    for (const [key, entry] of [...this.chipStacks.entries()]) {
      if (!nextKeys.has(key)) {
        this.chipsRoot.remove(entry.group);
        disposeChipStack(entry.group);
        this.chipStacks.delete(key);
      }
    }

    this.stage.requestRender();
  }

  /**
   * Authentic European croupier settlement on the 3D felt:
   * 1. Places the brass/glass dolly marker onto the winning number cell.
   * 2. Sweeps losing chip stacks to the dealer side.
   * 3. Pays each winning bet by placing the payout stack beside it, then slides both to the player.
   */
  async settleBets(winningNumber: number, results: readonly RouletteBetResult[]): Promise<void> {
    if (this.disposed) return;

    void this.stage.setCameraFit(ROULETTE_BETTING_FIT, 550);
    const winPos = feltSpotWorldPosition('STRAIGHT', winningNumber, TABLE_RADIUS_X, TABLE_RADIUS_Z);
    this.dollyGroup.visible = true;
    await dropChipStack(
      this.dollyGroup,
      { x: winPos.x, y: 0.006, z: winPos.z },
      { stage: this.stage, duration: 220, dropHeight: 0.34 },
    );
    if (this.disposed) return;

    const losingStacks: THREE.Group[] = [];
    const winningEntries: { readonly betStack: THREE.Group; readonly netWin: number }[] = [];

    for (const result of results) {
      const key = spotId(result.type, result.selection);
      const entry = this.chipStacks.get(key);
      if (!entry) continue;
      if (result.won) {
        winningEntries.push({
          betStack: entry.group,
          netWin: Math.max(1, result.returned - result.amount),
        });
      } else {
        losingStacks.push(entry.group);
      }
    }

    if (losingStacks.length > 0) {
      await collectChips(losingStacks, DEALER_RAKE_TARGET, {
        stage: this.stage,
        duration: 340,
        staggerMs: 35,
        hideOnComplete: true,
      });
    }
    if (this.disposed) return;

    if (winningEntries.length > 0) {
      await parallel(
        winningEntries.map((item, idx) => async (): Promise<void> => {
          const payoutStack = createChipStack(item.netWin, undefined, {
            palette: this.stage.palette,
            maxPerColumn: 8,
          });
          payoutStack.scale.setScalar(FELT_CHIP_SCALE);
          this.chipsRoot.add(payoutStack);
          this.payoutStacks.push(payoutStack);

          await payWinningChips(item.betStack, payoutStack, PLAYER_PAYOUT_TARGET, {
            stage: this.stage,
            duration: 380,
            beatMs: 160,
            delay: idx * 50,
          });
        }),
      );
    }
  }

  /** Clears settled chips and lifts the croupier dolly when a fresh betting round opens. */
  clearSettledTable(): void {
    if (this.disposed) return;
    this.dollyGroup.visible = false;
    this.pocketHighlightMesh.visible = false;

    for (const entry of this.chipStacks.values()) {
      this.chipsRoot.remove(entry.group);
      disposeChipStack(entry.group);
    }
    this.chipStacks.clear();

    for (const payout of this.payoutStacks) {
      this.chipsRoot.remove(payout);
      disposeChipStack(payout);
    }
    this.payoutStacks.length = 0;

    this.stage.requestRender();
  }

  /** Stops tick listeners, cancels any running spin, and frees temporary scene objects. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.activeSpinAbort?.abort();
    this.activeSpinAbort = null;
    this.stopTick?.();
    this.stopTick = null;
    disposeObject3D(this.chipsRoot);
    this.chipStacks.clear();
    this.payoutStacks.length = 0;
  }

  private startIdleLoop(): void {
    this.stopTick = this.stage.addTickListener(dt => {
      if (this.disposed) return false;
      if (this.spinning || this.stage.reducedMotion) return true;

      const speed = this.preSpinning ? 2.85 : this.idleAngularVelocity;
      this.rotorAngle += speed * dt;
      this.rotorGroup.rotation.y = this.rotorAngle;

      if (this.preSpinning) {
        this.ballAngle -= 6.8 * dt;
        this.ballMesh.position.set(
          Math.sin(this.ballAngle) * BALL_TRACK_RADIUS,
          TRACK_HEIGHT + BALL_RADIUS,
          Math.cos(this.ballAngle) * BALL_TRACK_RADIUS,
        );
      } else if (this.lastWinningNumber !== null) {
        this.placeBallInPocket(this.lastWinningNumber);
      }
      return true;
    });
  }

  private placeBallInPocket(number: number): void {
    const worldAngle = pocketAngle(number) + this.rotorAngle;
    this.ballAngle = worldAngle;
    this.ballMesh.position.set(
      Math.sin(worldAngle) * POCKET_BALL_RADIUS,
      POCKET_FLOOR_HEIGHT + BALL_RADIUS,
      Math.cos(worldAngle) * POCKET_BALL_RADIUS,
    );
  }

  private highlightPocket(number: number): void {
    this.pocketHighlightMesh.rotation.y = pocketAngle(number);
    this.pocketHighlightMesh.visible = true;
  }

  /** Builds the turned mahogany wooden bowl, upper ball track, and sloped apron. */
  private buildWoodenBowl(palette: CasinoPalette): void {
    const profile: THREE.Vector2[] = [
      new THREE.Vector2(0.02, 0.0),
      new THREE.Vector2(BOWL_OUTER_RADIUS, 0.0),
      new THREE.Vector2(BOWL_OUTER_RADIUS + 0.03, 0.07),
      new THREE.Vector2(BOWL_OUTER_RADIUS + 0.02, 0.28),
      new THREE.Vector2(BOWL_OUTER_RADIUS - 0.06, 0.34),
      new THREE.Vector2(BOWL_OUTER_RADIUS - 0.14, 0.32),
      // Upper ball track groove
      new THREE.Vector2(BALL_TRACK_RADIUS + 0.04, 0.27),
      new THREE.Vector2(BALL_TRACK_RADIUS - 0.01, TRACK_HEIGHT),
      // Sloped deflector apron descending toward rotor
      new THREE.Vector2(POCKET_RING_OUTER_RADIUS + 0.02, 0.145),
      new THREE.Vector2(POCKET_RING_OUTER_RADIUS, 0.09),
      new THREE.Vector2(0.02, 0.09),
    ];

    const bowlGeo = new THREE.LatheGeometry(profile, 72);
    const bowlMat = createWoodMaterial(palette, { roughness: 0.28, repeat: 3 });
    const bowlMesh = new THREE.Mesh(bowlGeo, bowlMat);
    bowlMesh.name = 'roulette-wooden-bowl';
    bowlMesh.castShadow = true;
    bowlMesh.receiveShadow = true;
    this.wheelRoot.add(bowlMesh);

    // Polished brass trim ring crowning the wooden rim.
    const rimGeo = new THREE.TorusGeometry(BOWL_OUTER_RADIUS - 0.05, 0.018, 12, 72);
    rimGeo.rotateX(Math.PI / 2);
    const rimMesh = new THREE.Mesh(rimGeo, createMetalMaterial(palette, 'brass'));
    rimMesh.position.y = 0.335;
    this.wheelRoot.add(rimMesh);

    // Subtle brass groove accent lining the ball track lip.
    const lipGeo = new THREE.TorusGeometry(BALL_TRACK_RADIUS + 0.05, 0.011, 10, 72);
    lipGeo.rotateX(Math.PI / 2);
    const lipMesh = new THREE.Mesh(lipGeo, createMetalMaterial(palette, 'brass'));
    lipMesh.position.y = 0.268;
    this.wheelRoot.add(lipMesh);
  }

  /** Places 8 brass diamond deflectors (alternating radial and tangential) on the sloped apron. */
  private buildDiamondDeflectors(palette: CasinoPalette): void {
    const deflectorMat = createMetalMaterial(palette, 'brass');
    const apronRadius = (BALL_TRACK_RADIUS + POCKET_RING_OUTER_RADIUS) * 0.5;
    const apronY = 0.205;

    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const geo = new THREE.OctahedronGeometry(0.048, 0);
      geo.scale(1.65, 0.42, 0.72);
      const mesh = new THREE.Mesh(geo, deflectorMat);
      mesh.position.set(Math.sin(angle) * apronRadius, apronY, Math.cos(angle) * apronRadius);
      // Alternate tangential (horizontal) and radial (vertical) diamond deflectors.
      mesh.rotation.y = angle + (i % 2 === 0 ? 0 : Math.PI / 2);
      mesh.castShadow = true;
      this.wheelRoot.add(mesh);
    }
  }

  /** Builds the 37-pocket rotor, numbered ring, brass frets, inner wood cone, and cross turret. */
  private buildRotor(palette: CasinoPalette): void {
    const brass = createMetalMaterial(palette, 'brass');
    const chrome = createMetalMaterial(palette, 'chrome');

    // Outer colored number & pocket disc with procedural CanvasTexture in exact European order.
    const discGeo = new THREE.RingGeometry(
      POCKET_RING_INNER_RADIUS,
      POCKET_RING_OUTER_RADIUS,
      ROULETTE_POCKET_COUNT * 2,
    );
    discGeo.rotateX(-Math.PI / 2);
    normalizeRadialRingUvs(discGeo, POCKET_RING_OUTER_RADIUS);

    const ringTexture = createNumberRingTexture(palette);
    const discMat = new THREE.MeshStandardMaterial({
      map: ringTexture,
      roughness: 0.42,
      metalness: 0.08,
    });
    const discMesh = new THREE.Mesh(discGeo, discMat);
    discMesh.name = 'roulette-number-ring';
    discMesh.position.y = POCKET_FLOOR_HEIGHT;
    discMesh.receiveShadow = true;
    this.rotorGroup.add(discMesh);

    // 37 raised brass metal frets separating every adjacent pocket.
    const fretLength = POCKET_RING_OUTER_RADIUS - POCKET_RING_INNER_RADIUS - 0.02;
    const fretCenterR = (POCKET_RING_OUTER_RADIUS + POCKET_RING_INNER_RADIUS) / 2;
    const fretGeo = new THREE.BoxGeometry(0.012, 0.036, fretLength);
    for (let i = 0; i < ROULETTE_POCKET_COUNT; i++) {
      const boundaryAngle = (i - 0.5) * ROULETTE_POCKET_ARC;
      const fret = new THREE.Mesh(fretGeo, brass);
      fret.position.set(
        Math.sin(boundaryAngle) * fretCenterR,
        POCKET_FLOOR_HEIGHT + 0.018,
        Math.cos(boundaryAngle) * fretCenterR,
      );
      fret.rotation.y = boundaryAngle;
      fret.castShadow = true;
      this.rotorGroup.add(fret);
    }

    // Inner pocket divider brass ring.
    const innerRingGeo = new THREE.TorusGeometry(POCKET_RING_INNER_RADIUS, 0.014, 10, 64);
    innerRingGeo.rotateX(Math.PI / 2);
    const innerRing = new THREE.Mesh(innerRingGeo, brass);
    innerRing.position.y = POCKET_FLOOR_HEIGHT + 0.014;
    this.rotorGroup.add(innerRing);

    // Gently sloped inner mahogany cone leading up to the turret.
    const coneGeo = new THREE.CylinderGeometry(0.18, POCKET_RING_INNER_RADIUS, 0.14, 48);
    const coneMat = createWoodMaterial(palette, { roughness: 0.3, repeat: 2 });
    const coneMesh = new THREE.Mesh(coneGeo, coneMat);
    coneMesh.position.y = POCKET_FLOOR_HEIGHT + 0.065;
    coneMesh.receiveShadow = true;
    coneMesh.castShadow = true;
    this.rotorGroup.add(coneMesh);

    // Central brass turret pedestal + finial + authentic 4-arm cross handle.
    const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.12, 32), brass);
    turretBase.position.y = POCKET_FLOOR_HEIGHT + 0.18;
    turretBase.castShadow = true;
    this.rotorGroup.add(turretBase);

    const turretNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.095, 0.16, 24), brass);
    turretNeck.position.y = POCKET_FLOOR_HEIGHT + 0.3;
    turretNeck.castShadow = true;
    this.rotorGroup.add(turretNeck);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.065, 24, 16), chrome);
    finial.position.y = POCKET_FLOOR_HEIGHT + 0.41;
    finial.castShadow = true;
    this.rotorGroup.add(finial);

    // 4-arm European turret cross handle with brass knobs at each tip.
    const armY = POCKET_FLOOR_HEIGHT + 0.33;
    const armGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.44, 12);
    const knobGeo = new THREE.SphereGeometry(0.028, 16, 12);

    const armX = new THREE.Mesh(armGeo, brass);
    armX.rotation.z = Math.PI / 2;
    armX.position.y = armY;
    armX.castShadow = true;
    this.rotorGroup.add(armX);

    const armZ = new THREE.Mesh(armGeo, brass);
    armZ.rotation.x = Math.PI / 2;
    armZ.position.y = armY;
    armZ.castShadow = true;
    this.rotorGroup.add(armZ);

    const knobOffsets: readonly [number, number][] = [
      [0.23, 0],
      [-0.23, 0],
      [0, 0.23],
      [0, -0.23],
    ];
    for (const [kx, kz] of knobOffsets) {
      const knob = new THREE.Mesh(knobGeo, chrome);
      knob.position.set(kx, armY, kz);
      knob.castShadow = true;
      this.rotorGroup.add(knob);
    }
  }

  /** Builds a golden glowing wedge highlight positioned over the winning pocket. */
  private buildPocketHighlight(palette: CasinoPalette): THREE.Mesh {
    const shape = new THREE.Shape();
    const halfArc = ROULETTE_POCKET_ARC * 0.46;
    const rIn = POCKET_RING_INNER_RADIUS + 0.015;
    const rOut = POCKET_RING_OUTER_RADIUS - 0.01;

    // Local +Z corresponds to angle 0 (sin(0)=0, cos(0)=1); shape XY rotates -PI/2 around X so +Y -> -Z.
    // Draw centered around -Y in shape space so after rotateX(-PI/2) it sits centered around +Z!
    const center = -Math.PI / 2;
    shape.absarc(0, 0, rOut, center - halfArc, center + halfArc, false);
    shape.absarc(0, 0, rIn, center + halfArc, center - halfArc, true);
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape, 12);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: palette.gold,
      emissive: palette.gold,
      emissiveIntensity: 0.7,
      roughness: 0.25,
      metalness: 0.4,
      transparent: true,
      opacity: 0.55,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = POCKET_FLOOR_HEIGHT + 0.006;
    return mesh;
  }

  /** Builds the glossy ivory European roulette ball. */
  private buildBall(palette: CasinoPalette): THREE.Mesh {
    const geo = new THREE.SphereGeometry(BALL_RADIUS, 24, 18);
    const mat = new THREE.MeshStandardMaterial({
      color: palette.ivory,
      roughness: 0.12,
      metalness: 0.1,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'roulette-ball';
    mesh.castShadow = true;
    return mesh;
  }

  /** Builds the authentic brass-and-acrylic croupier dolly marker placed on winning numbers. */
  private buildDolly(palette: CasinoPalette): THREE.Group {
    const group = new THREE.Group();
    group.name = 'roulette-dolly';
    const brass = createMetalMaterial(palette, 'brass');
    const chrome = createMetalMaterial(palette, 'chrome');

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.045, 24), brass);
    base.position.y = 0.0225;
    base.castShadow = true;
    group.add(base);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.052, 0.16, 20), chrome);
    stem.position.y = 0.12;
    stem.castShadow = true;
    group.add(stem);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.058, 20, 14), brass);
    cap.position.y = 0.22;
    cap.castShadow = true;
    group.add(cap);

    return group;
  }
}

/** Maps a flat XZ RingGeometry cleanly onto `[0, 1] x [0, 1]` UV space centered at `(0.5, 0.5)`. */
function normalizeRadialRingUvs(geo: THREE.BufferGeometry, outerRadius: number): void {
  const pos = geo.attributes['position'];
  const uv = geo.attributes['uv'];
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    // Match Three.js flipY=true: canvas top (py=0) maps to v=1; canvas bottom (py=size) maps to v=0.
    // We paint angle α with px = cx + sin(α)*r, py = cy + cos(α)*r => v = 1 - py/size = 0.5 - z/(2R).
    uv.setXY(i, 0.5 + x / (outerRadius * 2), 0.5 - z / (outerRadius * 2));
  }
  uv.needsUpdate = true;
}

/**
 * Paints the 37 European pockets (green 0, red/black 1–36) in exact clockwise wheel order
 * with crisp white numerals and subtle gold ring dividers.
 */
function createNumberRingTexture(palette: CasinoPalette): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const outerR = size / 2;
    const innerR = (POCKET_RING_INNER_RADIUS / POCKET_RING_OUTER_RADIUS) * outerR;
    const numberBandInnerR = innerR + (outerR - innerR) * 0.42;

    const redHex = `#${palette.danger.getHexString()}`;
    const blackHex = `#${palette.ink.getHexString()}`;
    const greenHex = `#${palette.success.getHexString()}`;
    const ivoryHex = `#${palette.ivory.getHexString()}`;
    const goldHex = `#${palette.gold.getHexString()}`;

    ctx.fillStyle = blackHex;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < ROULETTE_POCKET_COUNT; i++) {
      const num = EUROPEAN_WHEEL_ORDER[i];
      const theta = i * ROULETTE_POCKET_ARC;
      // In canvas coords where px = cx + sin(θ)*r, py = cy + cos(θ)*r:
      // standard canvas arc angle φ satisfies cos(φ) = sin(θ) and sin(φ) = cos(θ) => φ = π/2 - θ.
      const startPhi = Math.PI / 2 - (theta + ROULETTE_POCKET_ARC / 2);
      const endPhi = Math.PI / 2 - (theta - ROULETTE_POCKET_ARC / 2);

      ctx.fillStyle = num === 0 ? greenHex : ROULETTE_RED_NUMBERS.has(num) ? redHex : blackHex;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, startPhi, endPhi, false);
      ctx.arc(cx, cy, innerR, endPhi, startPhi, true);
      ctx.closePath();
      ctx.fill();

      // Subtle darker pocket cushion towards inner side.
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = blackHex;
      ctx.beginPath();
      ctx.arc(cx, cy, numberBandInnerR, startPhi, endPhi, false);
      ctx.arc(cx, cy, innerR, endPhi, startPhi, true);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Crisp pocket number centered on the outer number band.
      const textR = (outerR + numberBandInnerR) * 0.5;
      const tx = cx + Math.sin(theta) * textR;
      const ty = cy + Math.cos(theta) * textR;

      ctx.save();
      ctx.translate(tx, ty);
      // Orient numerals cleanly facing the center of the wheel.
      ctx.rotate(-theta + Math.PI);
      ctx.fillStyle = ivoryHex;
      ctx.font = `700 30px ${palette.fontDisplay}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(num), 0, 0);
      ctx.restore();
    }

    // Gold circular dividers separating number band from pocket cushions.
    ctx.strokeStyle = goldHex;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, numberBandInnerR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR - 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
