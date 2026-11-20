import * as THREE from 'three';

import { BlackjackSettledRound, BlackjackTable } from '../../data-access/casino-play.models';
import {
  CARD_HEIGHT,
  CARD_THICKNESS,
  CARD_WIDTH,
  CHIP_DIAMETER,
  CHIP_THICKNESS,
  CameraFitBounds,
  CardMesh,
  CasinoPalette,
  CasinoStage,
  SeatAnchor,
  SemicircleTableLayout,
  Vec3,
  collectChips,
  createCard,
  createChip,
  createChipStack,
  createMetalMaterial,
  createWoodMaterial,
  dealTo,
  disposeCard,
  disposeChipStack,
  disposeObject3D,
  dropChipStack,
  flip,
  highlight,
  layoutCardFan,
  layoutSemicircleTable,
  moveTo,
  parallel,
  payWinningChips,
  sequence,
} from '../../ui/casino-3d';
import { activeHandIndexOf } from './blackjack-table.state';

/** Felt table radius in world units (1 unit = 100 mm). */
export const BLACKJACK_TABLE_RADIUS = 3.2;

/** Recommended elevated player-view camera for the semicircular European blackjack table. */
export const BLACKJACK_CAMERA_POSITION: Vec3 = { x: 0, y: 4.5, z: 5.5 };
export const BLACKJACK_CAMERA_TARGET: Vec3 = { x: 0, y: 0.08, z: 0.92 };

/** Scale applied to French playing cards on the 3D blackjack table for crisp rank/suit readability. */
const BLACKJACK_CARD_SCALE = 1.24;

/** Bounding-box camera fit so the semicircular table fills ~90% of desktop and mobile canvases. */
const BLACKJACK_TABLE_FIT: CameraFitBounds = {
  center: { x: 0, y: 0.06, z: 1.18 },
  halfWidth: 3.55,
  halfDepth: 2.55,
  height: 0.42,
  direction: { x: 0, y: 0.58, z: 0.81 },
  fill: 0.94,
};

/** Translated felt lines printed onto the European blackjack baize. */
export interface BlackjackTableMarkingsCopy {
  readonly payoutLine: string;
  readonly dealerRuleLine: string;
  readonly insuranceLine?: string;
}

/** Pure pose for a single card within a player's hand (including split offset & double rotation). */
export interface BlackjackCardPose {
  readonly position: Vec3;
  readonly rotationY: number;
}

interface TrackedChipStack {
  readonly group: THREE.Group;
  readonly amount: number;
}

interface TrackedSeatGlow {
  readonly seatNo: number;
  readonly ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  readonly selfRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
}

/**
 * Computes the local horizontal anchor for one hand of a seat (centered for a single hand,
 * side-by-side left/right for split hands). Pure function suitable for unit testing.
 */
export function handAnchorForSeat(
  seat: SeatAnchor,
  handIndex: number,
  handCount: number,
): { readonly cardAnchor: Vec3; readonly chipAnchor: Vec3 } {
  if (handCount <= 1) {
    return { cardAnchor: seat.cardAnchor, chipAnchor: seat.chipAnchor };
  }
  const offset = (handIndex - (handCount - 1) / 2) * 0.64;
  const cos = Math.cos(seat.rotationY);
  const sin = Math.sin(seat.rotationY);
  const shift = (anchor: Vec3): Vec3 => ({
    x: anchor.x + offset * cos,
    y: anchor.y,
    z: anchor.z - offset * sin,
  });
  return {
    cardAnchor: shift(seat.cardAnchor),
    chipAnchor: shift(seat.chipAnchor),
  };
}

/**
 * Computes card slot poses for a player's blackjack hand (diagonal upward cascade from the seat,
 * with the 3rd card rotated 90 degrees sideways when `doubled` is true, just like a real casino).
 */
export function computeHandCardPoses(
  seat: SeatAnchor,
  handIndex: number,
  handCount: number,
  cardCount: number,
  doubled: boolean,
): readonly BlackjackCardPose[] {
  const { cardAnchor } = handAnchorForSeat(seat, handIndex, handCount);
  const basePoses = layoutCardFan(cardAnchor, seat.rotationY, cardCount, {
    spacing: handCount > 1 ? 0.22 : 0.28,
    staggerZ: -0.09,
    elevationStep: CARD_THICKNESS + 0.004,
  });

  return basePoses.map((pose, idx) => {
    const isDoubleCard = doubled && idx === 2;
    return {
      position: {
        x: pose.position.x,
        y: CARD_THICKNESS / 2 + 0.002 + pose.elevation,
        z: pose.position.z,
      },
      rotationY: isDoubleCard ? pose.rotationY + Math.PI / 2 : pose.rotationY,
    };
  });
}

/** Computes card slot poses for the dealer's hand along the top edge (`-Z`). */
export function computeDealerCardPoses(
  layout: SemicircleTableLayout,
  cardCount: number,
): readonly BlackjackCardPose[] {
  const basePoses = layoutCardFan(layout.dealerCardAnchor, 0, cardCount, {
    spacing: CARD_WIDTH * 1.14,
    staggerZ: 0,
    elevationStep: CARD_THICKNESS + 0.003,
  });
  return basePoses.map(pose => ({
    position: {
      x: pose.position.x,
      y: CARD_THICKNESS / 2 + 0.002 + pose.elevation,
      z: pose.position.z,
    },
    rotationY: 0,
  }));
}

/** Builds a realistic European casino card shoe positioned at `layout.shoeAnchor`. */
export function createCardShoe(palette: CasinoPalette, anchor: Vec3): THREE.Group {
  const shoe = new THREE.Group();
  shoe.name = 'blackjack-card-shoe';

  const woodMat = createWoodMaterial(palette, { roughness: 0.28 });
  const brassMat = createMetalMaterial(palette, 'brass');
  const darkMat = createMetalMaterial(palette, 'darkMetal');

  // Main angled dealing box
  const bodyGeo = new THREE.BoxGeometry(0.76, 0.34, 0.44);
  const body = new THREE.Mesh(bodyGeo, woodMat);
  body.position.set(0, 0.17, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  shoe.add(body);

  // Brass dealing lip at front edge facing the center of the table
  const lipGeo = new THREE.BoxGeometry(0.08, 0.26, 0.46);
  const lip = new THREE.Mesh(lipGeo, brassMat);
  lip.position.set(-0.39, 0.14, 0);
  lip.rotation.z = 0.22;
  lip.castShadow = true;
  shoe.add(lip);

  // Heavy roller backing plate
  const rollerGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.38, 16);
  rollerGeo.rotateX(Math.PI / 2);
  const roller = new THREE.Mesh(rollerGeo, darkMat);
  roller.position.set(0.24, 0.22, 0);
  shoe.add(roller);

  // Visible stack of waiting card backs peeking out of the dealing slot
  const deckGeo = new THREE.BoxGeometry(0.04, 0.24, 0.36);
  const deckMat = new THREE.MeshStandardMaterial({
    color: palette.ivory,
    roughness: 0.55,
    metalness: 0.04,
  });
  const deckPeek = new THREE.Mesh(deckGeo, deckMat);
  deckPeek.position.set(-0.36, 0.15, 0);
  deckPeek.rotation.z = 0.22;
  shoe.add(deckPeek);

  shoe.position.set(anchor.x, anchor.y, anchor.z);
  shoe.rotation.y = 0.32;
  return shoe;
}

/** Builds a smoked-acrylic & brass discard tray positioned at `layout.discardAnchor`. */
export function createDiscardTray(palette: CasinoPalette, anchor: Vec3): THREE.Group {
  const tray = new THREE.Group();
  tray.name = 'blackjack-discard-tray';

  const brassMat = createMetalMaterial(palette, 'brass');
  const wallMat = new THREE.MeshStandardMaterial({
    color: palette.ink,
    roughness: 0.2,
    metalness: 0.1,
    transparent: true,
    opacity: 0.48,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.03, 0.72), brassMat);
  base.position.y = 0.015;
  base.receiveShadow = true;
  tray.add(base);

  const wallGeo = new THREE.BoxGeometry(0.03, 0.28, 0.7);
  const leftWall = new THREE.Mesh(wallGeo, wallMat);
  leftWall.position.set(-0.255, 0.16, 0);
  const rightWall = new THREE.Mesh(wallGeo, wallMat);
  rightWall.position.set(0.255, 0.16, 0);
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.28, 0.03), wallMat);
  backWall.position.set(0, 0.16, -0.34);
  tray.add(leftWall, rightWall, backWall);

  tray.position.set(anchor.x, anchor.y, anchor.z);
  tray.rotation.y = -0.22;
  return tray;
}

/** Builds the dealer's wooden chip rack populated with neat columns of house chips. */
export function createDealerChipRack(palette: CasinoPalette, anchor: Vec3): THREE.Group {
  const rack = new THREE.Group();
  rack.name = 'blackjack-dealer-chip-rack';

  const woodMat = createWoodMaterial(palette, { roughness: 0.32 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.09, 0.42), woodMat);
  base.position.set(0, 0.045, 0);
  base.castShadow = true;
  base.receiveShadow = true;
  rack.add(base);

  const denoms = [1, 5, 25, 100];
  const colSpacing = 0.4;
  for (let c = 0; c < denoms.length; c++) {
    const x = (c - (denoms.length - 1) / 2) * colSpacing;
    for (let r = 0; r < 4; r++) {
      const chip = createChip(denoms[c], palette);
      chip.rotation.x = Math.PI / 2;
      chip.position.set(x, 0.14, -0.1 + r * (CHIP_THICKNESS + 0.005));
      rack.add(chip);
    }
  }

  rack.position.set(anchor.x, anchor.y, anchor.z);
  return rack;
}

/**
 * 3D European casino blackjack table controller layered over `CasinoStage`.
 *
 * Syncs live `BlackjackTable` snapshots into realistic card dealing from the shoe, clay chip
 * stacks, split/double layouts, active-seat glow rings, and settlement choreography (dealer hole
 * card flip, extra dealer draws, croupier payouts and losing-chip rake).
 */
export class BlackjackTableScene {
  readonly layout: SemicircleTableLayout;

  private readonly stage: CasinoStage;
  private readonly root = new THREE.Group();
  private readonly dynamicRoot = new THREE.Group();
  private readonly seatGlows = new Map<number, TrackedSeatGlow>();

  private dealerCardMeshes: CardMesh[] = [];
  private dealerHoleMesh: CardMesh | null = null;
  private readonly handCardMeshes = new Map<string, CardMesh[]>();
  private readonly chipStacks = new Map<string, TrackedChipStack>();
  private readonly payoutStacks: THREE.Group[] = [];

  private activeTurnSeatNo: number | null = null;
  private mySeatNo: number | null = null;
  private settlementAbort: AbortController | null = null;
  private settlingRoundId: number | null = null;
  private removeTickListener: (() => void) | null = null;
  private disposed = false;

  constructor(stage: CasinoStage, seatCount: number, markings: BlackjackTableMarkingsCopy) {
    this.stage = stage;
    const clampedSeats = Math.max(1, Math.min(5, Math.floor(seatCount)));
    this.layout = layoutSemicircleTable(clampedSeats, { radius: BLACKJACK_TABLE_RADIUS });

    this.root.name = 'blackjack-scene-root';
    this.dynamicRoot.name = 'blackjack-dynamic-objects';

    const feltTable = stage.createFeltTable({
      shape: 'semicircle',
      radius: BLACKJACK_TABLE_RADIUS,
      markings: {
        kind: 'blackjack',
        payoutLine: markings.payoutLine,
        dealerRuleLine: markings.dealerRuleLine,
        insuranceLine: markings.insuranceLine,
        seatCount: clampedSeats,
      },
    });
    this.root.add(feltTable);

    // Real-casino table hardware: dealing shoe, discard tray, and dealer chip rack
    this.root.add(
      createCardShoe(stage.palette, this.layout.shoeAnchor),
      createDiscardTray(stage.palette, this.layout.discardAnchor),
      createDealerChipRack(stage.palette, this.layout.dealerChipAnchor),
    );

    // Seat glow rings aligned to every betting circle
    this.buildSeatGlowRings();

    this.root.add(this.dynamicRoot);
    stage.scene.add(this.root);

    void stage.setCameraFit(BLACKJACK_TABLE_FIT, 0);

    // Subtle breathing glow on the active seat ring (stops automatically under reducedMotion)
    this.removeTickListener = stage.addTickListener((_dt, elapsed) => {
      if (this.disposed) return false;
      const activeSeat = this.activeTurnSeatNo;
      if (activeSeat === null) return true;
      const glow = this.seatGlows.get(activeSeat);
      if (!glow) return true;
      if (stage.reducedMotion) {
        glow.ring.material.opacity = 0.88;
      } else {
        glow.ring.material.opacity = 0.55 + 0.35 * (0.5 + 0.5 * Math.sin(elapsed * 4.2));
      }
      return true;
    });

    stage.requestRender();
  }

  /** Syncs the 3D scene to the latest non-settling `BlackjackTable` snapshot. */
  syncTable(table: BlackjackTable, mySeatNo: number | null): void {
    if (this.disposed) return;

    this.mySeatNo = mySeatNo;
    this.activeTurnSeatNo = table.phase === 'PLAYING' ? (table.round?.currentSeat ?? null) : null;
    this.updateSeatGlows();

    // If a settlement animation is playing and we're still in WAITING with no new bets, let it finish
    if (
      this.settlingRoundId !== null &&
      table.phase === 'WAITING' &&
      (table.round?.seats.length ?? 0) === 0
    ) {
      this.stage.requestRender();
      return;
    }

    // Starting a brand-new betting phase or playing phase cancels any previous settlement display
    if (table.phase === 'BETTING' || table.phase === 'PLAYING') {
      if (this.settlingRoundId !== null) {
        this.cancelSettlementAndClearRound();
      }
    }

    if (table.phase === 'WAITING' && (table.round?.seats.length ?? 0) === 0) {
      if (this.settlingRoundId === null) {
        this.clearDynamicRoundObjects();
      }
      this.stage.requestRender();
      return;
    }

    const round = table.round;
    if (!round) {
      this.stage.requestRender();
      return;
    }

    if (table.phase === 'BETTING') {
      // Clear any leftover cards from an earlier settled hand once bets begin for the next round
      this.clearAllCards();
      this.syncBettingChips(round.seats);
      this.stage.requestRender();
      return;
    }

    // PLAYING phase: deal/sync cards and chips for every participating seat + dealer
    this.syncPlayingRound(round.dealerCards, round.seats, this.activeTurnSeatNo);
    this.stage.requestRender();
  }

  /**
   * Plays the full European casino settlement sequence when a new `lastRound` arrives:
   * 1. Deals any final player cards (e.g. bust/double hit that ended the round).
   * 2. Flips the dealer's face-down hole card.
   * 3. Deals the dealer's extra draw cards one by one from the shoe.
   * 4. Resolves chips per hand (croupier pays beside winning bets then slides both to player;
   *    sweeps losing bets to the dealer rack; returns pushes to player).
   */
  async playSettlement(settled: BlackjackSettledRound, mySeatNo: number | null): Promise<void> {
    if (this.disposed) return;

    this.cancelSettlement();
    this.settlingRoundId = settled.roundId;
    this.mySeatNo = mySeatNo;
    this.activeTurnSeatNo = null;
    this.updateSeatGlows();

    const controller = new AbortController();
    this.settlementAbort = controller;
    const signal = controller.signal;

    // Step 1: Ensure every settled seat's final cards and bet stacks are on the table
    const missingPlayerDeals: (() => Promise<void>)[] = [];
    for (const sSeat of settled.seats) {
      const anchor = this.seatAnchor(sSeat.seatNo);
      if (!anchor) continue;
      for (let hIdx = 0; hIdx < sSeat.hands.length; hIdx++) {
        const hand = sSeat.hands[hIdx];
        const key = handKey(sSeat.seatNo, hIdx);
        const existing = this.handCardMeshes.get(key) ?? [];
        const doubled = existing.length <= 2 && hand.cards.length === 3 && hand.bet > 0;
        const poses = computeHandCardPoses(
          anchor,
          hIdx,
          sSeat.hands.length,
          hand.cards.length,
          doubled && existing.length > 0 && hand.cards.length === 3,
        );
        for (let cIdx = existing.length; cIdx < hand.cards.length; cIdx++) {
          const code = hand.cards[cIdx];
          const pose = poses[cIdx];
          const card = createCard(code, {
            deck: 'french',
            palette: this.stage.palette,
            faceUp: false,
          });
          card.scale.setScalar(BLACKJACK_CARD_SCALE);
          card.position.set(
            this.layout.shoeAnchor.x,
            this.layout.shoeAnchor.y + CARD_THICKNESS,
            this.layout.shoeAnchor.z,
          );
          this.dynamicRoot.add(card);
          existing.push(card);
          this.handCardMeshes.set(key, existing);
          missingPlayerDeals.push(() =>
            dealTo(card, this.layout.shoeAnchor, pose.position, {
              stage: this.stage,
              targetRotationY: pose.rotationY,
              flip: true,
              duration: 280,
              signal,
            }),
          );
        }
        // Remove active highlight from settled player cards
        for (const card of existing) highlight(card, false);

        // Ensure a bet stack exists for this hand so payout/rake has a visual stack to animate
        const { chipAnchor } = handAnchorForSeat(anchor, hIdx, sSeat.hands.length);
        this.ensureChipStack(key, hand.bet, chipAnchor, false);
      }

      if (sSeat.insurance > 0) {
        this.ensureChipStack(
          insuranceKey(sSeat.seatNo),
          sSeat.insurance,
          this.insuranceAnchorFor(anchor),
          false,
        );
      }
    }

    if (missingPlayerDeals.length > 0) {
      await sequence(missingPlayerDeals, signal);
      if (signal.aborted || this.disposed) return;
    }

    // Step 2: Reveal dealer cards (ensure up card exists, flip hole card, deal extra draws)
    const dealerPoses = computeDealerCardPoses(this.layout, settled.dealerCards.length);

    // Reposition existing dealer cards cleanly for the final card count
    if (this.dealerCardMeshes.length === 0 && settled.dealerCards.length > 0) {
      const upCard = createCard(settled.dealerCards[0], {
        deck: 'french',
        palette: this.stage.palette,
        faceUp: true,
      });
      upCard.scale.setScalar(BLACKJACK_CARD_SCALE);
      upCard.position.set(
        dealerPoses[0].position.x,
        dealerPoses[0].position.y,
        dealerPoses[0].position.z,
      );
      this.dynamicRoot.add(upCard);
      this.dealerCardMeshes.push(upCard);
    } else if (this.dealerCardMeshes.length > 0 && dealerPoses.length > 0) {
      void moveTo(this.dealerCardMeshes[0], dealerPoses[0].position, {
        stage: this.stage,
        duration: 180,
        arcHeight: 0.02,
        signal,
      });
    }

    if (settled.dealerCards.length >= 2) {
      const holeCode = settled.dealerCards[1];
      const holePose = dealerPoses[1];
      let holeCard = this.dealerHoleMesh;
      if (!holeCard) {
        holeCard = createCard(null, {
          deck: 'french',
          palette: this.stage.palette,
          faceUp: false,
        });
        holeCard.scale.setScalar(BLACKJACK_CARD_SCALE);
        holeCard.position.set(holePose.position.x, holePose.position.y, holePose.position.z);
        this.dynamicRoot.add(holeCard);
      } else {
        this.dealerHoleMesh = null;
        await moveTo(holeCard, holePose.position, {
          stage: this.stage,
          duration: 160,
          arcHeight: 0.02,
          signal,
        });
        if (signal.aborted || this.disposed) return;
      }
      this.dealerCardMeshes.push(holeCard);

      await flip(holeCard, {
        stage: this.stage,
        faceUp: true,
        code: holeCode,
        deck: 'french',
        duration: 300,
        signal,
      });
      if (signal.aborted || this.disposed) return;
    }

    // Step 3: Deal dealer's extra cards (index 2+) one by one from the shoe
    for (let idx = 2; idx < settled.dealerCards.length; idx++) {
      const code = settled.dealerCards[idx];
      const pose = dealerPoses[idx];
      const card = createCard(code, {
        deck: 'french',
        palette: this.stage.palette,
        faceUp: false,
      });
      card.scale.setScalar(BLACKJACK_CARD_SCALE);
      card.position.set(
        this.layout.shoeAnchor.x,
        this.layout.shoeAnchor.y + CARD_THICKNESS,
        this.layout.shoeAnchor.z,
      );
      this.dynamicRoot.add(card);
      this.dealerCardMeshes.push(card);

      await dealTo(card, this.layout.shoeAnchor, pose.position, {
        stage: this.stage,
        targetRotationY: pose.rotationY,
        flip: true,
        duration: 320,
        delay: 110,
        signal,
      });
      if (signal.aborted || this.disposed) return;
    }

    // Step 4: Pay winners beside original bets & sweep losing stacks to dealer rack
    const chipAnimations: (() => Promise<void>)[] = [];
    const losingStacks: THREE.Group[] = [];

    for (const sSeat of settled.seats) {
      const anchor = this.seatAnchor(sSeat.seatNo);
      if (!anchor) continue;

      for (let hIdx = 0; hIdx < sSeat.hands.length; hIdx++) {
        const hand = sSeat.hands[hIdx];
        const key = handKey(sSeat.seatNo, hIdx);
        const tracked = this.chipStacks.get(key);
        if (!tracked) continue;

        if (hand.outcome === 'WIN' || hand.outcome === 'BLACKJACK') {
          const profit = Math.max(1, hand.return - hand.bet);
          const payoutStack = createChipStack(profit, undefined, {
            palette: this.stage.palette,
          });
          payoutStack.position.set(
            tracked.group.position.x + CHIP_DIAMETER * 1.15,
            tracked.group.position.y,
            tracked.group.position.z,
          );
          this.dynamicRoot.add(payoutStack);
          this.payoutStacks.push(payoutStack);
          chipAnimations.push(() =>
            payWinningChips(tracked.group, payoutStack, anchor.reserveChipAnchor, {
              stage: this.stage,
              duration: 400,
              beatMs: 220,
              signal,
            }),
          );
        } else if (hand.outcome === 'PUSH' || (sSeat.voided && hand.bet > 0)) {
          chipAnimations.push(() =>
            collectChips(tracked.group, anchor.reserveChipAnchor, {
              stage: this.stage,
              duration: 360,
              signal,
            }),
          );
        } else {
          losingStacks.push(tracked.group);
        }
      }

      const insTracked = this.chipStacks.get(insuranceKey(sSeat.seatNo));
      if (insTracked) {
        if (sSeat.insuranceReturn > 0) {
          const insProfit = Math.max(1, sSeat.insuranceReturn - sSeat.insurance);
          const insPayout = createChipStack(insProfit, undefined, {
            palette: this.stage.palette,
          });
          this.dynamicRoot.add(insPayout);
          this.payoutStacks.push(insPayout);
          chipAnimations.push(() =>
            payWinningChips(insTracked.group, insPayout, anchor.reserveChipAnchor, {
              stage: this.stage,
              duration: 380,
              beatMs: 180,
              signal,
            }),
          );
        } else {
          losingStacks.push(insTracked.group);
        }
      }
    }

    if (losingStacks.length > 0) {
      chipAnimations.push(() =>
        collectChips(losingStacks, this.layout.dealerChipAnchor, {
          stage: this.stage,
          duration: 380,
          hideOnComplete: true,
          signal,
        }),
      );
    }

    if (chipAnimations.length > 0) {
      await parallel(chipAnimations);
    }
    this.stage.requestRender();
  }

  /** Disposes all owned dynamic meshes and unregisters stage listeners. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelSettlement();
    this.removeTickListener?.();
    this.removeTickListener = null;
    this.clearDynamicRoundObjects();
    disposeObject3D(this.root);
    this.stage.scene.remove(this.root);
  }

  private buildSeatGlowRings(): void {
    const innerR = 0.255;
    const outerR = 0.315;
    for (const seat of this.layout.seats) {
      const turnGeo = new THREE.RingGeometry(innerR, outerR, 40);
      turnGeo.rotateX(-Math.PI / 2);
      const turnMat = new THREE.MeshBasicMaterial({
        color: this.stage.palette.gold,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(turnGeo, turnMat);
      ring.name = `seat-turn-glow-${seat.seatNo}`;
      ring.position.set(seat.chipAnchor.x, 0.005, seat.chipAnchor.z);
      ring.visible = false;

      const selfGeo = new THREE.RingGeometry(outerR + 0.015, outerR + 0.045, 40);
      selfGeo.rotateX(-Math.PI / 2);
      const selfMat = new THREE.MeshBasicMaterial({
        color: this.stage.palette.primary,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      });
      const selfRing = new THREE.Mesh(selfGeo, selfMat);
      selfRing.name = `seat-self-ring-${seat.seatNo}`;
      selfRing.position.set(seat.chipAnchor.x, 0.004, seat.chipAnchor.z);
      selfRing.visible = false;

      this.root.add(ring, selfRing);
      this.seatGlows.set(seat.seatNo, { seatNo: seat.seatNo, ring, selfRing });
    }
  }

  private updateSeatGlows(): void {
    for (const [seatNo, glow] of this.seatGlows) {
      glow.ring.visible = this.activeTurnSeatNo === seatNo;
      glow.selfRing.visible = this.mySeatNo === seatNo;
    }
  }

  private syncBettingChips(seats: readonly { seatNo: number; bet: number }[]): void {
    const activeKeys = new Set<string>();
    for (const seat of seats) {
      const anchor = this.seatAnchor(seat.seatNo);
      if (!anchor || seat.bet <= 0) continue;
      const key = handKey(seat.seatNo, 0);
      activeKeys.add(key);
      this.ensureChipStack(key, seat.bet, anchor.chipAnchor, true);
    }
    this.removeUnusedChipStacks(activeKeys);
  }

  private syncPlayingRound(
    dealerCards: readonly string[],
    seats: readonly {
      seatNo: number;
      insurance: number;
      hands: readonly { cards: readonly string[]; bet: number; doubled: boolean; done: boolean }[];
    }[],
    activeTurnSeatNo: number | null,
  ): void {
    const isInitialDeal = this.dealerCardMeshes.length === 0 && this.handCardMeshes.size === 0;
    const activeChipKeys = new Set<string>();
    const activeHandKeys = new Set<string>();

    // 1. Sync chip stacks (bets, doubled bets, split bets, insurance)
    for (const seat of seats) {
      const anchor = this.seatAnchor(seat.seatNo);
      if (!anchor) continue;
      for (let hIdx = 0; hIdx < seat.hands.length; hIdx++) {
        const hand = seat.hands[hIdx];
        const key = handKey(seat.seatNo, hIdx);
        activeChipKeys.add(key);
        activeHandKeys.add(key);
        const { chipAnchor } = handAnchorForSeat(anchor, hIdx, seat.hands.length);
        this.ensureChipStack(key, hand.bet, chipAnchor, true);
      }
      if (seat.insurance > 0) {
        const insKey = insuranceKey(seat.seatNo);
        activeChipKeys.add(insKey);
        this.ensureChipStack(insKey, seat.insurance, this.insuranceAnchorFor(anchor), true);
      }
    }
    this.removeUnusedChipStacks(activeChipKeys);

    // 2. Clean up removed hand card groups (e.g. if table state changed)
    for (const [key, meshes] of [...this.handCardMeshes.entries()]) {
      if (!activeHandKeys.has(key)) {
        for (const mesh of meshes) {
          this.dynamicRoot.remove(mesh);
          disposeCard(mesh);
        }
        this.handCardMeshes.delete(key);
      }
    }

    // 3. Deal cards: authentic clockwise pass order on initial deal, incremental hits thereafter
    let dealStep = 0;
    const stepDelayMs = 115;

    if (isInitialDeal) {
      const maxInitialCards = Math.max(2, ...seats.flatMap(s => s.hands.map(h => h.cards.length)));
      for (let pass = 0; pass < maxInitialCards; pass++) {
        for (const seat of seats) {
          const anchor = this.seatAnchor(seat.seatNo);
          if (!anchor) continue;
          for (let hIdx = 0; hIdx < seat.hands.length; hIdx++) {
            const hand = seat.hands[hIdx];
            if (pass >= hand.cards.length) continue;
            const key = handKey(seat.seatNo, hIdx);
            const poses = computeHandCardPoses(
              anchor,
              hIdx,
              seat.hands.length,
              hand.cards.length,
              hand.doubled,
            );
            this.spawnAndDealCard(key, hand.cards[pass], poses[pass], dealStep * stepDelayMs, true);
            dealStep++;
          }
        }
        // Dealer receives after all players on pass 0 (up card) and pass 1 (face-down hole card)
        const dealerPoses = computeDealerCardPoses(this.layout, Math.max(2, dealerCards.length));
        if (pass < dealerCards.length) {
          this.spawnAndDealDealerCard(
            dealerCards[pass],
            dealerPoses[pass],
            dealStep * stepDelayMs,
            true,
          );
          dealStep++;
        } else if (pass === 1 && !this.dealerHoleMesh && dealerCards.length > 0) {
          this.spawnAndDealDealerHoleCard(dealerPoses[1], dealStep * stepDelayMs);
          dealStep++;
        }
      }
    } else {
      // Incremental updates (HIT, DOUBLE, SPLIT)
      for (const seat of seats) {
        const anchor = this.seatAnchor(seat.seatNo);
        if (!anchor) continue;
        const activeIdx =
          seat.seatNo === activeTurnSeatNo ? activeHandIndexOf(seat.hands as never) : -1;

        for (let hIdx = 0; hIdx < seat.hands.length; hIdx++) {
          const hand = seat.hands[hIdx];
          const key = handKey(seat.seatNo, hIdx);
          const poses = computeHandCardPoses(
            anchor,
            hIdx,
            seat.hands.length,
            hand.cards.length,
            hand.doubled,
          );
          const existing = this.handCardMeshes.get(key) ?? [];

          // Detect split or code mismatch: rebuild that hand's existing cards cleanly in place
          const codesMatch =
            existing.length <= hand.cards.length &&
            existing.every((mesh, idx) => mesh.cardCode === hand.cards[idx]);

          if (!codesMatch) {
            for (const mesh of existing) {
              this.dynamicRoot.remove(mesh);
              disposeCard(mesh);
            }
            this.handCardMeshes.set(key, []);
          }

          const currentMeshes = this.handCardMeshes.get(key) ?? [];
          // Slide existing cards smoothly to updated poses (e.g. split left/right separation)
          for (let cIdx = 0; cIdx < currentMeshes.length; cIdx++) {
            const mesh = currentMeshes[cIdx];
            const pose = poses[cIdx];
            if (distanceSq(mesh.position, pose.position) > 0.0004) {
              void moveTo(mesh, pose.position, {
                stage: this.stage,
                targetRotationY: pose.rotationY,
                duration: 220,
                arcHeight: 0.05,
              });
            }
          }

          // Deal any newly added cards from the shoe
          for (let cIdx = currentMeshes.length; cIdx < hand.cards.length; cIdx++) {
            this.spawnAndDealCard(key, hand.cards[cIdx], poses[cIdx], dealStep * stepDelayMs, true);
            dealStep++;
          }

          // Highlight the active hand's cards subtly on the current turn seat
          const updated = this.handCardMeshes.get(key) ?? [];
          const isHandActive = seat.seatNo === activeTurnSeatNo && hIdx === activeIdx;
          for (let cIdx = 0; cIdx < updated.length; cIdx++) {
            highlight(updated[cIdx], isHandActive && cIdx === updated.length - 1);
          }
        }
      }

      // Ensure dealer up-card and hole card are present
      const dealerPoses = computeDealerCardPoses(this.layout, Math.max(2, dealerCards.length));
      for (let idx = this.dealerCardMeshes.length; idx < dealerCards.length; idx++) {
        this.spawnAndDealDealerCard(
          dealerCards[idx],
          dealerPoses[idx],
          dealStep * stepDelayMs,
          true,
        );
        dealStep++;
      }
      if (!this.dealerHoleMesh && dealerCards.length > 0) {
        this.spawnAndDealDealerHoleCard(dealerPoses[1], dealStep * stepDelayMs);
      }
    }

    // Apply initial highlight on active turn seat after initial deal
    if (isInitialDeal && activeTurnSeatNo !== null) {
      const turnSeat = seats.find(s => s.seatNo === activeTurnSeatNo);
      if (turnSeat) {
        const activeIdx = activeHandIndexOf(turnSeat.hands as never);
        const cards =
          this.handCardMeshes.get(handKey(activeTurnSeatNo, Math.max(0, activeIdx))) ?? [];
        if (cards.length > 0) highlight(cards[cards.length - 1], true);
      }
    }
  }

  private spawnAndDealCard(
    key: string,
    code: string,
    pose: BlackjackCardPose,
    delayMs: number,
    flipFaceUp: boolean,
  ): void {
    const card = createCard(code, {
      deck: 'french',
      palette: this.stage.palette,
      faceUp: !flipFaceUp,
    });
    card.scale.setScalar(BLACKJACK_CARD_SCALE);
    card.position.set(
      this.layout.shoeAnchor.x,
      this.layout.shoeAnchor.y + CARD_THICKNESS,
      this.layout.shoeAnchor.z,
    );
    this.dynamicRoot.add(card);
    const list = this.handCardMeshes.get(key) ?? [];
    list.push(card);
    this.handCardMeshes.set(key, list);

    void dealTo(card, this.layout.shoeAnchor, pose.position, {
      stage: this.stage,
      targetRotationY: pose.rotationY,
      flip: flipFaceUp,
      duration: 330,
      delay: delayMs,
    });
  }

  private spawnAndDealDealerCard(
    code: string,
    pose: BlackjackCardPose,
    delayMs: number,
    flipFaceUp: boolean,
  ): void {
    const card = createCard(code, {
      deck: 'french',
      palette: this.stage.palette,
      faceUp: !flipFaceUp,
    });
    card.scale.setScalar(BLACKJACK_CARD_SCALE);
    card.position.set(
      this.layout.shoeAnchor.x,
      this.layout.shoeAnchor.y + CARD_THICKNESS,
      this.layout.shoeAnchor.z,
    );
    this.dynamicRoot.add(card);
    this.dealerCardMeshes.push(card);

    void dealTo(card, this.layout.shoeAnchor, pose.position, {
      stage: this.stage,
      targetRotationY: pose.rotationY,
      flip: flipFaceUp,
      duration: 330,
      delay: delayMs,
    });
  }

  private spawnAndDealDealerHoleCard(pose: BlackjackCardPose, delayMs: number): void {
    const hole = createCard(null, {
      deck: 'french',
      palette: this.stage.palette,
      faceUp: false,
    });
    hole.scale.setScalar(BLACKJACK_CARD_SCALE);
    hole.position.set(
      this.layout.shoeAnchor.x,
      this.layout.shoeAnchor.y + CARD_THICKNESS,
      this.layout.shoeAnchor.z,
    );
    this.dynamicRoot.add(hole);
    this.dealerHoleMesh = hole;

    void dealTo(hole, this.layout.shoeAnchor, pose.position, {
      stage: this.stage,
      targetRotationY: pose.rotationY,
      flip: false,
      duration: 330,
      delay: delayMs,
    });
  }

  private ensureChipStack(key: string, amount: number, anchor: Vec3, animateDrop: boolean): void {
    if (amount <= 0) return;
    const existing = this.chipStacks.get(key);
    if (existing?.amount === amount) {
      if (distanceSq(existing.group.position, anchor) > 0.0004) {
        existing.group.position.set(anchor.x, anchor.y, anchor.z);
      }
      return;
    }
    if (existing) {
      this.dynamicRoot.remove(existing.group);
      disposeChipStack(existing.group);
      this.chipStacks.delete(key);
    }

    const group = createChipStack(amount, undefined, { palette: this.stage.palette });
    group.position.set(anchor.x, anchor.y, anchor.z);
    this.dynamicRoot.add(group);
    this.chipStacks.set(key, { group, amount });

    if (animateDrop) {
      void dropChipStack(group, anchor, { stage: this.stage });
    }
  }

  private removeUnusedChipStacks(activeKeys: ReadonlySet<string>): void {
    for (const [key, tracked] of [...this.chipStacks.entries()]) {
      if (!activeKeys.has(key)) {
        this.dynamicRoot.remove(tracked.group);
        disposeChipStack(tracked.group);
        this.chipStacks.delete(key);
      }
    }
  }

  private seatAnchor(seatNo: number): SeatAnchor | undefined {
    return this.layout.seats.find(seat => seat.seatNo === seatNo);
  }

  private insuranceAnchorFor(seat: SeatAnchor): Vec3 {
    const r = BLACKJACK_TABLE_RADIUS * 0.425;
    return {
      x: Math.sin(seat.angle) * r,
      y: seat.chipAnchor.y,
      z: Math.cos(seat.angle) * r,
    };
  }

  private cancelSettlement(): void {
    if (this.settlementAbort) {
      this.settlementAbort.abort();
      this.settlementAbort = null;
    }
  }

  private cancelSettlementAndClearRound(): void {
    this.cancelSettlement();
    this.settlingRoundId = null;
    this.clearDynamicRoundObjects();
  }

  private clearAllCards(): void {
    for (const card of this.dealerCardMeshes) {
      this.dynamicRoot.remove(card);
      disposeCard(card);
    }
    this.dealerCardMeshes = [];

    if (this.dealerHoleMesh) {
      this.dynamicRoot.remove(this.dealerHoleMesh);
      disposeCard(this.dealerHoleMesh);
      this.dealerHoleMesh = null;
    }

    for (const cards of this.handCardMeshes.values()) {
      for (const card of cards) {
        this.dynamicRoot.remove(card);
        disposeCard(card);
      }
    }
    this.handCardMeshes.clear();
  }

  private clearDynamicRoundObjects(): void {
    this.clearAllCards();

    for (const tracked of this.chipStacks.values()) {
      this.dynamicRoot.remove(tracked.group);
      disposeChipStack(tracked.group);
    }
    this.chipStacks.clear();

    for (const stack of this.payoutStacks) {
      this.dynamicRoot.remove(stack);
      disposeChipStack(stack);
    }
    this.payoutStacks.length = 0;
  }
}

function handKey(seatNo: number, handIndex: number): string {
  return `seat:${seatNo}:hand:${handIndex}`;
}

function insuranceKey(seatNo: number): string {
  return `seat:${seatNo}:insurance`;
}

function distanceSq(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return dx * dx + dy * dy + dz * dz;
}

export { CARD_HEIGHT };
