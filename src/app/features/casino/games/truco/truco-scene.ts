import * as THREE from 'three';

import { TrucoSeat, TrucoTable, TrucoTableCard } from '../../data-access/casino-play.models';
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
  RoundTableLayout,
  SeatAnchor,
  collectChips,
  createCard,
  createChip,
  createChipStack,
  createMetalMaterial,
  dealTo,
  disposeCard,
  disposeChipStack,
  disposeObject3D,
  dropChipStack,
  highlight,
  layoutCardFan,
  layoutRoundTable,
  moveTo,
  payWinningChips,
  pickCard,
  tossChips,
} from '../../ui/casino-3d';
import { cardsRemainingForSeat, groupTricks, teamOfSeat } from './truco-logic';

/** Configuration for mounting {@link TrucoSceneController} on a {@link CasinoStage}. */
export interface TrucoSceneOptions {
  readonly seatCount: 2 | 4 | 6;
  readonly stake: number;
  readonly onCardClick: (cardCode: string) => void;
  readonly onCardHoverChange?: (cardCode: string | null) => void;
}

/** Snapshot passed from {@link TrucoGameComponent} whenever the table state updates. */
export interface TrucoSceneSnapshot {
  readonly table: TrucoTable;
  readonly seatCount: 2 | 4 | 6;
  readonly canPlayCard: boolean;
  readonly busy: boolean;
  readonly myTeam: 0 | 1 | null;
}

interface SeatVisual {
  readonly seatNo: number;
  readonly ringMesh: THREE.Mesh;
  readonly ringMat: THREE.MeshStandardMaterial;
  readonly glowMesh: THREE.Mesh;
  readonly glowMat: THREE.MeshBasicMaterial;
  chipStack: THREE.Group | null;
}

const TABLE_RADIUS = 2.9;
const CARD_BASE_Y = CARD_THICKNESS / 2 + 0.008;
const MY_CARD_SCALE = 1.28;
const TRICK_CARD_SCALE = 1.04;
const WINNER_CARD_LIFT = 0.044;
const MY_CARD_PITCH_RAD = 0.28;
const MY_CARD_HOVER_LIFT = 0.16;

/** Bounding-box camera fit so the round Truco table and Spanish cards fill ~90% of the canvas. */
const TRUCO_TABLE_FIT: CameraFitBounds = {
  center: { x: 0, y: 0.08, z: 0.48 },
  halfWidth: 3.22,
  halfDepth: 3.22,
  height: 0.46,
  direction: { x: 0, y: 0.62, z: 0.78 },
  fill: 0.94,
};

/**
 * 3D European casino Truco table scene built on the shared `ui/casino-3d` kit.
 *
 * Manages:
 * - Round baize felt table with polished mahogany rail & leather bumper.
 * - Seats rotated so `mySeat` always sits at the bottom (`+Z`).
 * - Live stake chip stacks filling in during `WAITING` and payout/celebration chips on finish.
 * - Mano marker medallion sliding beside `manoSeat`.
 * - Active-turn golden halo glow around `currentSeat`.
 * - My 3 face-up Spanish cards in an interactive fan (hover lift + click to play).
 * - Other players' remaining face-down cards (`3 - played`).
 * - Played trick cards grouped cleanly in rows by `trick`, winning card slightly raised.
 * - New-hand collect -> shuffle -> clockwise 3-card deal animation.
 */
export class TrucoSceneController {
  private readonly stage: CasinoStage;
  private readonly onCardClick: (cardCode: string) => void;
  private readonly onCardHoverChange?: (cardCode: string | null) => void;

  private readonly tableRoot = new THREE.Group();
  private readonly dynamicRoot = new THREE.Group();
  private readonly celebrationRoot = new THREE.Group();

  private seatCount: 2 | 4 | 6;
  private stake: number;
  private viewerSeatNo = 1;
  private layout: RoundTableLayout;

  private tableMesh: THREE.Group | null = null;
  private seatVisuals = new Map<number, SeatVisual>();
  private manoMarker: THREE.Group | null = null;

  private myHandCards: CardMesh[] = [];
  private myHandBasePoses = new Map<
    CardMesh,
    { readonly x: number; readonly y: number; readonly z: number }
  >();
  private opponentCards = new Map<number, CardMesh[]>();
  private trickCards = new Map<string, CardMesh>();

  private hoveredCardCode: string | null = null;
  private externalHoverCode: string | null = null;
  private canPlayCard = false;
  private busy = false;
  private activeSeatNo: number | null = null;

  private lastTableId: number | null = null;
  private lastHandNo: number | null = null;
  private lastManoSeat: number | null = null;
  private lastOccupiedSeatNos = new Set<number>();
  private settledCelebrationTableId: number | null = null;
  private renderEpoch = 0;

  private readonly stopTick: () => void;
  private disposed = false;

  constructor(stage: CasinoStage, options: TrucoSceneOptions) {
    this.stage = stage;
    this.seatCount = options.seatCount;
    this.stake = options.stake;
    this.onCardClick = options.onCardClick;
    this.onCardHoverChange = options.onCardHoverChange;
    this.layout = layoutRoundTable(this.seatCount, {
      radius: TABLE_RADIUS,
      viewerSeatNo: this.viewerSeatNo,
    });

    this.tableRoot.name = 'truco-table-root';
    this.dynamicRoot.name = 'truco-dynamic-root';
    this.celebrationRoot.name = 'truco-celebration-root';
    this.stage.scene.add(this.tableRoot, this.dynamicRoot, this.celebrationRoot);

    void this.stage.setCameraFit(TRUCO_TABLE_FIT, 0);
    this.rebuildTableGeometry();

    this.stage.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.stage.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.stage.renderer.domElement.addEventListener('pointerleave', this.handlePointerLeave);

    this.stopTick = this.stage.addTickListener((_dt, elapsed) => {
      if (this.disposed) return false;
      if (this.activeSeatNo !== null && !this.stage.reducedMotion) {
        const pulse = 0.55 + Math.sin(elapsed * 4.2) * 0.25;
        const visual = this.seatVisuals.get(this.activeSeatNo);
        if (visual) {
          visual.glowMat.opacity = pulse;
        }
      }
      return true;
    });
  }

  /** Synchronizes the 3D scene with the latest Truco table snapshot. */
  sync(snapshot: TrucoSceneSnapshot): void {
    if (this.disposed) return;

    const { table, seatCount, canPlayCard, busy, myTeam } = snapshot;
    this.canPlayCard = canPlayCard;
    this.busy = busy;

    const desiredViewerSeat = table.mySeat ?? this.viewerSeatNo;
    const layoutChanged = seatCount !== this.seatCount || desiredViewerSeat !== this.viewerSeatNo;

    if (layoutChanged) {
      this.seatCount = seatCount;
      this.viewerSeatNo = desiredViewerSeat;
      this.layout = layoutRoundTable(this.seatCount, {
        radius: TABLE_RADIUS,
        viewerSeatNo: this.viewerSeatNo,
      });
      this.rebuildTableGeometry();
    }

    if (this.lastTableId !== table.tableId) {
      this.lastTableId = table.tableId;
      this.lastHandNo = null;
      this.lastManoSeat = null;
      this.lastOccupiedSeatNos.clear();
      this.settledCelebrationTableId = null;
      this.clearAllCards();
      this.clearCelebration();
    }

    const match = table.match;
    this.activeSeatNo = match && !match.finished ? match.currentSeat : null;
    this.syncSeatsAndStakes(table.seats, table.phase === 'WAITING');

    if (!match) {
      this.hideManoMarker();
      this.clearAllCards();
      this.stage.requestRender();
      return;
    }

    this.syncManoMarker(match.manoSeat);

    const handChanged = this.lastHandNo !== null && this.lastHandNo !== match.handNo;
    const firstHandDeal = this.lastHandNo === null && !match.finished;
    this.lastHandNo = match.handNo;

    if (handChanged) {
      void this.animateNewHand(table);
    } else if (firstHandDeal) {
      void this.animateInitialDeal(table);
    } else {
      this.syncCardsIncremental(table);
    }

    if (
      match.finished &&
      match.winnerTeam !== null &&
      this.settledCelebrationTableId !== table.tableId
    ) {
      this.settledCelebrationTableId = table.tableId;
      void this.animateMatchFinish(match.winnerTeam, myTeam);
    }

    this.updatePointerCursor();
    this.stage.requestRender();
  }

  /** Allows the accessible DOM hand buttons to lift the matching 3D card on focus/hover. */
  setExternalHover(cardCode: string | null): void {
    if (this.externalHoverCode === cardCode) return;
    this.externalHoverCode = cardCode;
    this.applyMyHandHoverState();
    this.stage.requestRender();
  }

  /** Releases all scene meshes, listeners, and tick hooks. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.renderEpoch++;
    this.stopTick();

    const dom = this.stage.renderer.domElement;
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    dom.style.cursor = '';

    this.clearAllCards();
    this.clearCelebration();
    this.clearTableGeometry();
    this.stage.scene.remove(this.tableRoot, this.dynamicRoot, this.celebrationRoot);
  }

  private rebuildTableGeometry(): void {
    this.clearTableGeometry();

    this.tableMesh = this.stage.createFeltTable({
      shape: 'round',
      radius: TABLE_RADIUS,
      markings: { kind: 'truco', seatCount: this.seatCount },
    });
    this.tableRoot.add(this.tableMesh);

    const palette = this.stage.palette;
    const ringGeo = new THREE.RingGeometry(0.24, 0.31, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const glowGeo = new THREE.RingGeometry(0.32, 0.44, 32);
    glowGeo.rotateX(-Math.PI / 2);

    for (const anchor of this.layout.seats) {
      const seatPos = this.seatRingPosition(anchor);
      const ringMat = createMetalMaterial(palette, 'brass');
      const ringMesh = new THREE.Mesh(ringGeo.clone(), ringMat);
      ringMesh.position.set(seatPos.x, 0.005, seatPos.z);

      const glowMat = new THREE.MeshBasicMaterial({
        color: palette.gold,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const glowMesh = new THREE.Mesh(glowGeo.clone(), glowMat);
      glowMesh.position.set(seatPos.x, 0.007, seatPos.z);
      glowMesh.visible = false;

      this.tableRoot.add(ringMesh, glowMesh);
      this.seatVisuals.set(anchor.seatNo, {
        seatNo: anchor.seatNo,
        ringMesh,
        ringMat,
        glowMesh,
        glowMat,
        chipStack: null,
      });
    }
    ringGeo.dispose();
    glowGeo.dispose();

    this.manoMarker = createManoMarker(palette);
    this.manoMarker.visible = false;
    this.tableRoot.add(this.manoMarker);
  }

  private clearTableGeometry(): void {
    for (const visual of this.seatVisuals.values()) {
      if (visual.chipStack) {
        disposeChipStack(visual.chipStack);
        visual.chipStack.removeFromParent();
      }
    }
    this.seatVisuals.clear();
    if (this.tableMesh) {
      disposeObject3D(this.tableMesh);
      this.tableMesh.removeFromParent();
      this.tableMesh = null;
    }
    if (this.manoMarker) {
      disposeObject3D(this.manoMarker);
      this.manoMarker.removeFromParent();
      this.manoMarker = null;
    }
    disposeObject3D(this.tableRoot);
    this.tableRoot.clear();
  }

  private syncSeatsAndStakes(seats: readonly TrucoSeat[], isWaiting: boolean): void {
    const occupiedSet = new Set(seats.map(s => s.seatNo));
    const palette = this.stage.palette;

    for (const anchor of this.layout.seats) {
      const visual = this.seatVisuals.get(anchor.seatNo);
      if (!visual) continue;

      const occupied = occupiedSet.has(anchor.seatNo);
      const isTurn = this.activeSeatNo === anchor.seatNo;
      const team = teamOfSeat(anchor.seatNo);

      visual.ringMat.color.copy(
        occupied ? (team === 0 ? palette.primary : palette.gold) : palette.railLeather,
      );
      visual.ringMat.opacity = occupied ? 1 : 0.45;
      visual.ringMat.transparent = !occupied;

      visual.glowMesh.visible = isTurn;
      visual.glowMat.opacity = isTurn ? 0.8 : 0;

      // Manage stake chip stack per occupied seat (placed cleanly beside the 3-card fan)
      const showChips = occupied && this.stake > 0;
      if (showChips && !visual.chipStack) {
        const chipPos = this.seatStakeChipPosition(anchor);
        const stack = createChipStack(this.stake, undefined, {
          palette,
          maxPerColumn: 8,
        });
        stack.position.set(chipPos.x, 0, chipPos.z);
        this.tableRoot.add(stack);
        visual.chipStack = stack;

        const isNewJoin = !this.lastOccupiedSeatNos.has(anchor.seatNo);
        if (isNewJoin && isWaiting) {
          void dropChipStack(stack, chipPos, { stage: this.stage });
        }
      } else if (!showChips && visual.chipStack && isWaiting) {
        disposeChipStack(visual.chipStack);
        visual.chipStack.removeFromParent();
        visual.chipStack = null;
      }
    }

    this.lastOccupiedSeatNos = occupiedSet;
  }

  private syncManoMarker(manoSeat: number): void {
    if (!this.manoMarker) return;
    const anchor = this.layout.seats.find(s => s.seatNo === manoSeat);
    if (!anchor) {
      this.manoMarker.visible = false;
      return;
    }

    const target = {
      x: anchor.chipAnchor.x,
      y: CHIP_THICKNESS / 2 + 0.004,
      z: anchor.chipAnchor.z,
    };

    if (!this.manoMarker.visible || this.lastManoSeat === null) {
      this.manoMarker.visible = true;
      this.manoMarker.position.set(target.x, target.y, target.z);
    } else if (this.lastManoSeat !== manoSeat) {
      const start = this.manoMarker.position.clone();
      void this.stage.tween({
        from: 0,
        to: 1,
        duration: 340,
        onUpdate: t => {
          this.manoMarker?.position.set(
            start.x + (target.x - start.x) * t,
            target.y + Math.sin(t * Math.PI) * 0.14,
            start.z + (target.z - start.z) * t,
          );
        },
      });
    }
    this.lastManoSeat = manoSeat;
  }

  private hideManoMarker(): void {
    if (this.manoMarker) this.manoMarker.visible = false;
    this.lastManoSeat = null;
  }

  private async animateNewHand(table: TrucoTable): Promise<void> {
    const epoch = ++this.renderEpoch;
    const match = table.match;
    if (!match) return;

    const dealerAnchor = this.layout.seats.find(s => s.seatNo === match.manoSeat);
    const collectTarget = dealerAnchor
      ? {
          x: dealerAnchor.cardAnchor.x * 0.35,
          y: CARD_BASE_Y + 0.02,
          z: dealerAnchor.cardAnchor.z * 0.35,
        }
      : { x: 0, y: CARD_BASE_Y + 0.02, z: 0 };

    // 1. Collect all existing cards to the dealer
    const existing = this.allActiveCards();
    if (existing.length > 0) {
      await Promise.all(
        existing.map((card, idx) =>
          moveTo(card, collectTarget, {
            stage: this.stage,
            duration: 240,
            delay: idx * 18,
            arcHeight: 0.1,
          }),
        ),
      );
      if (this.disposed || epoch !== this.renderEpoch) return;
      this.clearAllCards();
    }

    // 2. Quick shuffle riffle animation at the center/dealer spot
    if (!this.stage.reducedMotion) {
      await this.playShuffleAnimation(collectTarget, epoch);
      if (this.disposed || epoch !== this.renderEpoch) return;
    }

    // 3. Deal 3 cards per player clockwise starting from manoSeat
    await this.animateInitialDeal(table, epoch, collectTarget);
  }

  private async playShuffleAnimation(
    origin: { readonly x: number; readonly y: number; readonly z: number },
    epoch: number,
  ): Promise<void> {
    const palette = this.stage.palette;
    const halves = [
      createCard(null, { deck: 'spanish', palette, faceUp: false }),
      createCard(null, { deck: 'spanish', palette, faceUp: false }),
    ];
    halves[0].position.set(origin.x, origin.y, origin.z);
    halves[1].position.set(origin.x, origin.y + CARD_THICKNESS, origin.z);
    this.dynamicRoot.add(halves[0], halves[1]);

    await this.stage.tween({
      from: 0,
      to: 1,
      duration: 280,
      onUpdate: t => {
        const spread = Math.sin(t * Math.PI) * 0.42;
        halves[0].position.set(
          origin.x - spread,
          origin.y + Math.sin(t * Math.PI) * 0.08,
          origin.z,
        );
        halves[1].position.set(origin.x + spread, origin.y + CARD_THICKNESS, origin.z);
        halves[0].rotation.y = -spread * 0.35;
        halves[1].rotation.y = spread * 0.35;
      },
    });

    for (const card of halves) {
      card.removeFromParent();
      disposeCard(card);
    }
    if (this.disposed || epoch !== this.renderEpoch) return;
    this.stage.requestRender();
  }

  private async animateInitialDeal(
    table: TrucoTable,
    existingEpoch?: number,
    dealOrigin?: { readonly x: number; readonly y: number; readonly z: number },
  ): Promise<void> {
    const epoch = existingEpoch ?? ++this.renderEpoch;
    const match = table.match;
    if (!match) return;

    this.clearAllCards();

    const palette = this.stage.palette;
    const origin = dealOrigin ?? { x: 0, y: CARD_BASE_Y + 0.03, z: 0 };

    // Build clockwise seat order starting at manoSeat
    const dealOrder: SeatAnchor[] = [];
    for (let offset = 0; offset < this.seatCount; offset++) {
      const seatNo = ((match.manoSeat - 1 + offset) % this.seatCount) + 1;
      const anchor = this.layout.seats.find(s => s.seatNo === seatNo);
      if (anchor) dealOrder.push(anchor);
    }

    const dealTasks: Promise<void>[] = [];
    let stepIndex = 0;

    // Precompute hand fans per seat
    const seatFanTargets = new Map<number, ReturnType<typeof layoutCardFan>>();
    for (const anchor of dealOrder) {
      const isMe = anchor.seatNo === table.mySeat;
      const count = isMe
        ? match.myCards.length
        : cardsRemainingForSeat(anchor.seatNo, match.tableCards);
      const poses = layoutCardFan(
        { x: anchor.cardAnchor.x, y: CARD_BASE_Y + (isMe ? 0.16 : 0), z: anchor.cardAnchor.z },
        anchor.rotationY,
        count,
        isMe
          ? { spacing: 0.74, fanAngle: 0.22, elevationStep: 0.01 }
          : { spacing: 0.36, fanAngle: 0.16, elevationStep: 0.005 },
      );
      seatFanTargets.set(anchor.seatNo, poses);
      if (!isMe) this.opponentCards.set(anchor.seatNo, []);
    }

    // Real-casino clockwise dealing: 1 card per player per pass
    for (let pass = 0; pass < 3; pass++) {
      for (const anchor of dealOrder) {
        const poses = seatFanTargets.get(anchor.seatNo) ?? [];
        const pose = poses[pass];
        if (!pose) continue;

        const isMe = anchor.seatNo === table.mySeat;
        const code = isMe ? (match.myCards[pass] ?? null) : null;
        const card = createCard(code, {
          deck: 'spanish',
          palette,
          faceUp: false,
        });
        if (isMe) {
          card.scale.setScalar(MY_CARD_SCALE);
        }
        card.position.set(origin.x, origin.y, origin.z);
        this.dynamicRoot.add(card);

        if (isMe) {
          this.myHandCards.push(card);
          this.myHandBasePoses.set(card, pose.position);
        } else {
          this.opponentCards.get(anchor.seatNo)?.push(card);
        }

        const delay = stepIndex * 65;
        stepIndex++;

        dealTasks.push(
          dealTo(card, origin, pose.position, {
            stage: this.stage,
            duration: 300,
            delay,
            targetRotationY: pose.rotationY,
            flip: isMe,
            arcHeight: 0.16,
          }).then(() => {
            if (isMe && !this.disposed && epoch === this.renderEpoch) {
              card.rotation.x = MY_CARD_PITCH_RAD;
              this.stage.requestRender();
            }
          }),
        );
      }
    }

    // Also render any cards already on the table (e.g. page reload mid-hand)
    this.syncTrickCards(match.tableCards, true);

    await Promise.all(dealTasks);
    if (this.disposed || epoch !== this.renderEpoch) return;
    this.applyMyHandHoverState();
    this.stage.requestRender();
  }

  private syncCardsIncremental(table: TrucoTable): void {
    const match = table.match;
    if (!match) return;

    this.syncMyHand(table);
    this.syncOpponentHands(table);
    this.syncTrickCards(match.tableCards, false);
    this.applyMyHandHoverState();
  }

  private syncMyHand(table: TrucoTable): void {
    const match = table.match;
    if (!match || table.mySeat === null) return;
    const anchor = this.layout.seats.find(s => s.seatNo === table.mySeat);
    if (!anchor) return;

    const wantedCodes = match.myCards;
    const existingByCode = new Map<string, CardMesh>();
    for (const card of this.myHandCards) {
      if (card.cardCode) existingByCode.set(card.cardCode, card);
    }

    const nextHand: CardMesh[] = [];
    const palette = this.stage.palette;

    for (const code of wantedCodes) {
      const reused = existingByCode.get(code);
      if (reused) {
        existingByCode.delete(code);
        nextHand.push(reused);
      } else {
        const created = createCard(code, { deck: 'spanish', palette, faceUp: true });
        created.scale.setScalar(MY_CARD_SCALE);
        created.rotation.x = MY_CARD_PITCH_RAD;
        this.dynamicRoot.add(created);
        nextHand.push(created);
      }
    }

    for (const removed of existingByCode.values()) {
      removed.removeFromParent();
      disposeCard(removed);
    }

    this.myHandCards = nextHand;
    this.myHandBasePoses.clear();

    const poses = layoutCardFan(
      { x: anchor.cardAnchor.x, y: CARD_BASE_Y + 0.16, z: anchor.cardAnchor.z },
      anchor.rotationY,
      nextHand.length,
      { spacing: 0.74, fanAngle: 0.22, elevationStep: 0.01 },
    );

    nextHand.forEach((card, idx) => {
      const pose = poses[idx];
      if (!pose) return;
      this.myHandBasePoses.set(card, pose.position);
      card.position.set(pose.position.x, pose.position.y, pose.position.z);
      card.baseY = pose.position.y;
      card.rotation.x = MY_CARD_PITCH_RAD;
      card.rotation.y = pose.rotationY;
      card.rotation.z = 0;
      card.faceUp = true;
    });
  }

  private syncOpponentHands(table: TrucoTable): void {
    const match = table.match;
    if (!match) return;
    const palette = this.stage.palette;

    for (const anchor of this.layout.seats) {
      if (anchor.seatNo === table.mySeat) continue;
      const wantedCount = cardsRemainingForSeat(anchor.seatNo, match.tableCards);
      const current = this.opponentCards.get(anchor.seatNo) ?? [];

      while (current.length > wantedCount) {
        const popped = current.pop();
        if (popped) {
          popped.removeFromParent();
          disposeCard(popped);
        }
      }
      while (current.length < wantedCount) {
        const created = createCard(null, { deck: 'spanish', palette, faceUp: false });
        this.dynamicRoot.add(created);
        current.push(created);
      }
      this.opponentCards.set(anchor.seatNo, current);

      const poses = layoutCardFan(
        { x: anchor.cardAnchor.x, y: CARD_BASE_Y, z: anchor.cardAnchor.z },
        anchor.rotationY,
        current.length,
        { spacing: 0.34, fanAngle: 0.16, elevationStep: 0.005 },
      );

      current.forEach((card, idx) => {
        const pose = poses[idx];
        if (!pose) return;
        card.position.set(pose.position.x, pose.position.y, pose.position.z);
        card.baseY = pose.position.y;
        card.rotation.x = 0;
        card.rotation.y = pose.rotationY;
        card.rotation.z = Math.PI;
        card.faceUp = false;
      });
    }
  }

  private syncTrickCards(tableCards: readonly TrucoTableCard[], immediate: boolean): void {
    const tricks = groupTricks(tableCards, this.seatCount);
    const palette = this.stage.palette;
    const activeKeys = new Set<string>();

    const rowSpacingZ = CARD_HEIGHT * TRICK_CARD_SCALE + 0.14;
    const colSpacingX = CARD_WIDTH * TRICK_CARD_SCALE + 0.12;
    const trickCount = tricks.length;

    for (let rowIdx = 0; rowIdx < trickCount; rowIdx++) {
      const trick = tricks[rowIdx];
      const z = (rowIdx - (trickCount - 1) / 2) * rowSpacingZ;
      const cardsInRow = trick.cards.length;

      for (let colIdx = 0; colIdx < cardsInRow; colIdx++) {
        const entry = trick.cards[colIdx];
        const key = `${entry.trick}:${entry.seatNo}:${entry.card}`;
        activeKeys.add(key);

        const x = (colIdx - (cardsInRow - 1) / 2) * colSpacingX;
        const baseY = CARD_BASE_Y + rowIdx * 0.006 + colIdx * 0.004;
        const targetPos = {
          x,
          y: baseY + (entry.isWinner ? WINNER_CARD_LIFT : 0),
          z,
        };
        const targetRotY = (colIdx % 2 === 0 ? -1 : 1) * 0.04 + (entry.isWinner ? 0 : 0.02);

        let card = this.trickCards.get(key);
        if (!card) {
          card = createCard(entry.card, {
            deck: 'spanish',
            palette,
            faceUp: immediate,
          });
          card.scale.setScalar(TRICK_CARD_SCALE);
          this.dynamicRoot.add(card);
          this.trickCards.set(key, card);

          const seatAnchor = this.layout.seats.find(s => s.seatNo === entry.seatNo);
          const fromPos = seatAnchor
            ? { x: seatAnchor.cardAnchor.x, y: CARD_BASE_Y + 0.12, z: seatAnchor.cardAnchor.z }
            : { x: 0, y: CARD_BASE_Y + 0.12, z: 0 };

          if (immediate) {
            card.position.set(targetPos.x, targetPos.y, targetPos.z);
            card.baseY = targetPos.y;
            card.rotation.set(0, targetRotY, 0);
            card.faceUp = true;
          } else {
            card.position.set(fromPos.x, fromPos.y, fromPos.z);
            void dealTo(card, fromPos, targetPos, {
              stage: this.stage,
              duration: 320,
              targetRotationY: targetRotY,
              flip: true,
              arcHeight: 0.2,
            });
          }
        } else {
          card.position.set(targetPos.x, targetPos.y, targetPos.z);
          card.baseY = targetPos.y;
          card.rotation.y = targetRotY;
        }

        highlight(card, entry.isWinner);
      }
    }

    for (const [key, card] of this.trickCards.entries()) {
      if (!activeKeys.has(key)) {
        card.removeFromParent();
        disposeCard(card);
        this.trickCards.delete(key);
      }
    }
  }

  private async animateMatchFinish(winnerTeam: number, myTeam: 0 | 1 | null): Promise<void> {
    const palette = this.stage.palette;
    const winningAnchors = this.layout.seats.filter(s => teamOfSeat(s.seatNo) === winnerTeam);
    const losingStacks: THREE.Object3D[] = [];

    for (const visual of this.seatVisuals.values()) {
      if (visual.chipStack && teamOfSeat(visual.seatNo) !== winnerTeam) {
        losingStacks.push(visual.chipStack);
      }
    }

    if (losingStacks.length > 0) {
      await collectChips(losingStacks, this.layout.centerAnchor, {
        stage: this.stage,
        duration: 360,
        hideOnComplete: true,
      });
    }
    if (this.disposed) return;

    // Pay each winning seat next to their stake stack
    const payTasks: Promise<void>[] = [];
    for (const anchor of winningAnchors) {
      const visual = this.seatVisuals.get(anchor.seatNo);
      if (!visual?.chipStack || this.stake <= 0) continue;
      const payoutStack = createChipStack(this.stake, undefined, { palette, maxPerColumn: 8 });
      payoutStack.position.set(0, 0, 0);
      this.celebrationRoot.add(payoutStack);
      payTasks.push(
        payWinningChips(visual.chipStack, payoutStack, this.seatStakeChipPosition(anchor), {
          stage: this.stage,
        }),
      );
    }
    await Promise.all(payTasks);
    if (this.disposed) return;

    // Celebratory confetti-like clay chips tossing onto the felt when the viewer's team wins
    if (myTeam !== null && winnerTeam === myTeam) {
      const denoms = [5, 25, 100, 500, 1000, 25, 5, 100];
      const tossTasks = denoms.map((denom, idx) => {
        const chip = createChip(denom, palette);
        const angle = (idx / denoms.length) * Math.PI * 2;
        const radius = 0.8 + (idx % 3) * 0.45;
        const from = { x: 0, y: 1.5, z: 0 };
        const to = {
          x: Math.cos(angle) * radius,
          y: CHIP_THICKNESS / 2 + 0.01,
          z: Math.sin(angle) * radius,
        };
        this.celebrationRoot.add(chip);
        return tossChips(chip, from, to, {
          stage: this.stage,
          duration: 460,
          delay: idx * 55,
          arcHeight: 0.55,
        });
      });
      await Promise.all(tossTasks);
    }
  }

  private applyMyHandHoverState(): void {
    const activeHover =
      this.canPlayCard && !this.busy ? (this.hoveredCardCode ?? this.externalHoverCode) : null;

    for (const card of this.myHandCards) {
      const base = this.myHandBasePoses.get(card);
      if (!base) continue;
      const isHovered = activeHover !== null && card.cardCode === activeHover;
      highlight(card, isHovered || (this.canPlayCard && !this.busy));
      card.position.set(base.x, base.y + (isHovered ? MY_CARD_HOVER_LIFT : 0), base.z);
    }
  }

  private updatePointerCursor(): void {
    if (this.disposed) return;
    const interactive = this.canPlayCard && !this.busy && this.hoveredCardCode !== null;
    this.stage.renderer.domElement.style.cursor = interactive ? 'pointer' : '';
  }

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (this.disposed || this.myHandCards.length === 0) return;
    const hit = pickCard(
      event,
      this.stage.camera,
      this.myHandCards,
      this.stage.renderer.domElement,
    );
    const nextCode = hit?.cardCode ?? null;
    if (nextCode !== this.hoveredCardCode) {
      this.hoveredCardCode = nextCode;
      this.applyMyHandHoverState();
      this.updatePointerCursor();
      this.onCardHoverChange?.(nextCode);
      this.stage.requestRender();
    }
  };

  private readonly handlePointerLeave = (): void => {
    if (this.hoveredCardCode === null) return;
    this.hoveredCardCode = null;
    this.applyMyHandHoverState();
    this.updatePointerCursor();
    this.onCardHoverChange?.(null);
    this.stage.requestRender();
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (this.disposed || !this.canPlayCard || this.busy || this.myHandCards.length === 0) return;
    const hit = pickCard(
      event,
      this.stage.camera,
      this.myHandCards,
      this.stage.renderer.domElement,
    );
    if (hit?.cardCode) {
      this.onCardClick(hit.cardCode);
    }
  };

  private allActiveCards(): CardMesh[] {
    const list: CardMesh[] = [...this.myHandCards];
    for (const cards of this.opponentCards.values()) list.push(...cards);
    for (const card of this.trickCards.values()) list.push(card);
    return list;
  }

  private clearAllCards(): void {
    for (const card of this.allActiveCards()) {
      card.removeFromParent();
      disposeCard(card);
    }
    this.myHandCards = [];
    this.myHandBasePoses.clear();
    this.opponentCards.clear();
    this.trickCards.clear();
    this.hoveredCardCode = null;
  }

  private clearCelebration(): void {
    disposeObject3D(this.celebrationRoot);
    this.celebrationRoot.clear();
  }

  private seatRingPosition(anchor: SeatAnchor): { readonly x: number; readonly z: number } {
    return {
      x: Math.sin(anchor.angle) * (TABLE_RADIUS * 0.87),
      z: Math.cos(anchor.angle) * (TABLE_RADIUS * 0.87),
    };
  }

  /** Positions a seat's stake chip stack cleanly outside its 3-card fan along the rail. */
  private seatStakeChipPosition(anchor: SeatAnchor): {
    readonly x: number;
    readonly y: number;
    readonly z: number;
  } {
    const angle = anchor.angle + 0.56;
    const radius = TABLE_RADIUS * 0.78;
    return {
      x: Math.sin(angle) * radius,
      y: 0,
      z: Math.cos(angle) * radius,
    };
  }
}

/** Builds a polished European brass-and-ivory dealer/mano marker puck ("MANO"). */
function createManoMarker(palette: CasinoPalette): THREE.Group {
  const group = new THREE.Group();
  group.name = 'truco-mano-marker';

  const radius = CHIP_DIAMETER * 0.56;
  const height = CHIP_THICKNESS * 1.4;
  const geo = new THREE.CylinderGeometry(radius, radius, height, 32);

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const ivory = `#${palette.ivory.getHexString()}`;
    const gold = `#${palette.gold.getHexString()}`;
    const ink = `#${palette.ink.getHexString()}`;
    ctx.fillStyle = ivory;
    ctx.beginPath();
    ctx.arc(64, 64, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = gold;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(64, 64, 54, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.font = `700 26px ${palette.fontDisplay}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MANO', 64, 66);
  }
  const faceTex = new THREE.CanvasTexture(canvas);
  faceTex.colorSpace = THREE.SRGBColorSpace;

  const rimMat = createMetalMaterial(palette, 'brass');
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.38,
    metalness: 0.12,
  });

  const mesh = new THREE.Mesh(geo, [rimMat, faceMat, faceMat]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return group;
}
