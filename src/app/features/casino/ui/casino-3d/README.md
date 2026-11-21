# Casino 3D Shared Kit (`ui/casino-3d`)

Shared Three.js toolkit for the student game room (`roulette`, `blackjack`, and `truco`).
All colors are read from `@2026-p4-fe/ui` CSS tokens (`--tpi-*`, `--accent-*`, `--category-*`),
all animations honor `prefers-reduced-motion`, the `<canvas>` stays `aria-hidden="true"`,
and WebGL renderers are always released via `releaseRenderer` on destroy.

## Quick start

```html
@if (use2dFallback()) {
<app-my-game-2d-fallback ... />
} @else {
<app-casino-canvas (ready)="onStageReady($event)" (unavailable)="use2dFallback.set(true)" />
}
```

```ts
import {
  CasinoCanvasComponent,
  CasinoStage,
  createCard,
  createChipStack,
  dealTo,
  dropChipStack,
  flip,
  highlight,
  layoutCardFan,
  layoutRoundTable,
  layoutSemicircleTable,
  payWinningChips,
  collectChips,
  pickCard,
  createWoodMaterial,
  createMetalMaterial,
  createFeltMaterial,
} from '../../ui/casino-3d';
```

## Usage examples by game

### 1. Blackjack (semicircle table, French deck, 1–5 seats)

```ts
onStageReady(stage: CasinoStage): void {
  const table = stage.createFeltTable({
    shape: 'semicircle',
    radius: 3.2,
    markings: {
      kind: 'blackjack',
      payoutLine: this.i18n.t('casino.3d.blackjackPayoutThreeToTwo'),
      dealerRuleLine: this.i18n.t('casino.3d.blackjackDealerRuleStand17'),
      insuranceLine: this.i18n.t('casino.3d.blackjackInsurance'),
      seatCount: 5,
    },
  });
  stage.scene.add(table);

  const layout = layoutSemicircleTable(5, { radius: 3.2 });
  const seat1 = layout.seats[0];

  // Place a bet stack with clay-chip click settle
  const betStack = createChipStack(75, undefined, { palette: stage.palette });
  stage.scene.add(betStack);
  void dropChipStack(betStack, seat1.chipAnchor, { stage });

  // Deal clockwise from the shoe (cards cascade at the seat)
  const slots = layoutCardFan(seat1.cardAnchor, seat1.rotationY, 2, {
    spacing: 0.24,
    staggerZ: -0.06,
  });
  const card = createCard('AS', { deck: 'french', palette: stage.palette, faceUp: false });
  stage.scene.add(card);
  void dealTo(card, layout.shoeAnchor, slots[0].position, {
    stage,
    targetRotationY: slots[0].rotationY,
    flip: true,
  });

  // Croupier payout: places winning stack next to bet, then slides both to player
  const payout = createChipStack(112, undefined, { palette: stage.palette });
  stage.scene.add(payout);
  void payWinningChips(betStack, payout, seat1.reserveChipAnchor, { stage });
}
```

### 2. Truco (round table, Spanish 40-card deck, 2 / 4 / 6 seats)

```ts
onStageReady(stage: CasinoStage): void {
  const table = stage.createFeltTable({
    shape: 'round',
    radius: 2.9,
    markings: { kind: 'truco', seatCount: 4 },
  });
  stage.scene.add(table);

  // Rotate table so `mySeat` always sits in front of the camera (+Z)
  const layout = layoutRoundTable(4, { radius: 2.9, viewerSeatNo: mySeat });
  const mine = layout.seats.find(s => s.seatNo === mySeat)!;
  const handPoses = layoutCardFan(mine.cardAnchor, mine.rotationY, 3, {
    spacing: 0.42,
    fanAngle: 0.22,
  });

  // Always pass `deck: 'spanish'` so codes like `3C` render as Copas, not Clubs
  const myCards = myCodes.map((code, i) => {
    const card = createCard(code, { deck: 'spanish', palette: stage.palette });
    card.position.set(handPoses[i].position.x, handPoses[i].position.y, handPoses[i].position.z);
    card.rotation.y = handPoses[i].rotationY;
    highlight(card, isMyTurn);
    stage.scene.add(card);
    return card;
  });

  // Pointer picking for clickable cards (always pair with keyboard buttons in DOM)
  stage.renderer.domElement.addEventListener('pointerdown', event => {
    const hit = pickCard(event, stage.camera, myCards, stage.renderer.domElement);
    if (hit?.cardCode) onPlayCard(hit.cardCode);
  });
}
```

### 3. Roulette (oval table, custom wheel + shared materials & chips)

```ts
onStageReady(stage: CasinoStage): void {
  const table = stage.createFeltTable({
    shape: 'oval',
    radius: 3.6,
    radiusZ: 2.2,
    markings: { kind: 'roulette' },
  });
  stage.scene.add(table);

  // Reuse real-casino materials for the European wheel bowl, brass frets, and turret
  const bowlWood = createWoodMaterial(stage.palette);
  const brass = createMetalMaterial(stage.palette, 'brass');
  const chrome = createMetalMaterial(stage.palette, 'chrome');
  const felt = createFeltMaterial(stage.palette);

  // Drive rotor & ball physics through the stage tick loop (pauses when tab is hidden)
  const stopSpin = stage.addTickListener((dt, elapsed) => {
    rotor.rotation.y += angularVelocity * dt;
    return isSpinning; // return false when settled to go idle
  });
}
```

## Notes for game workers

- **Ambiguous card codes (`2C`–`7C`)**: pass `{ deck: 'french' }` in Blackjack and `{ deck: 'spanish' }` in Truco to `createCard` / `setFace`.
- **Accessibility**: keep all game state, turn indicators, card names, and actions in DOM + `aria-live`. The 3D canvas is strictly decorative (`aria-hidden="true"`).
- **Cleanup**: `CasinoCanvasComponent` calls `stage.dispose()` on destroy (which cancels all `stage.tween(...)` calls, disposes scene objects, and calls `releaseRenderer`). If a scene replaces round objects mid-session, call `disposeCard`, `disposeChipStack`, or `disposeObject3D` on removed meshes.
- **Scale**: `1 world unit = 100 mm` (`CARD_WIDTH = 0.63`, `CARD_HEIGHT = 0.88`, `CHIP_DIAMETER = 0.39`, `CHIP_THICKNESS = 0.033`). Felt top always sits at `y = 0`.

---

## Real-casino fidelity (the user's explicit requirement)

It must look and behave like a real casino table, not like a generic web game. Reference: a European casino.

**Chips**

- Real clay-chip proportions (≈ 39 mm × 3.3 mm, i.e. diameter ≈ 12× thickness), edge spots (6–8 rectangular
  inserts around the rim), an inner ring and the denomination printed in the center inlay.
- Standard denomination colors: 1 white, 5 red, 25 green, 100 black, 500 purple, 1000 orange/yellow. In the canvas,
  take each color from the closest `--tpi-*` token (gold, danger, success, text, ...) and keep the convention; if a
  color has no token, open the ui-kit issue and tag it.
- Amounts are paid with the fewest chips (break down greedily by denomination); stacks are neat and slightly
  jittered (a few px offset and rotation per chip), tall stacks are split into several columns like a croupier does.
- Placing a chip: short drop with a click-like settle (tiny bounce, no rubbery overshoot). Winning: the croupier
  pays by placing the payout stack NEXT to the original bet, then both slide to the player. Losing: chips are swept
  to the dealer side (rake).

**Cards**

- Poker size ratio 63 × 88 mm, rounded corners, thin white border, corner indices (rank + suit) in both corners,
  pips layout for numbers, simple face cards; one consistent back with a border.
- Spanish deck: 40 cards, the 4 suits drawn recognizably (espada, basto, oro, copa), numbers 1–7 and 10–12 with the
  "pinta" cuts in the frame like a real Spanish deck.
- Dealing comes from the shoe (blackjack) or the dealer's hand (truco), card slides flat over the felt with a slight
  arc and a short flip; dealing order is the real one (clockwise, one card per player per pass, dealer last).

**Felt and table**

- Green felt with subtle fabric texture, wooden or leather padded rail, printed markings in gold like a real
  layout: blackjack "BLACKJACK PAGA 3 A 2" (or 6 a 5 from the room), "La banca pide hasta 16 y se planta con 17",
  "SEGURO PAGA 2 A 1", betting circles per seat; roulette layout with the classic grid.
- Warm overhead light, soft shadows, slightly elevated camera like sitting at the table.

**Roulette wheel and ball**

- European single-zero wheel: wooden bowl, ball track on the outer wall, 8 diamond deflectors (alternating
  vertical/horizontal), the rotor with 37 numbered pockets in the real order separated by metal frets, central
  turret with the cross handle. Red/black/green pockets.
- The croupier launches the ball along the track in the opposite direction of the rotor. The ball circles fast,
  loses speed, drops off the track, may hit a diamond, bounces 2–4 times between pockets (each bounce smaller), and
  settles in the server's number while the rotor keeps turning slowly with the ball inside. Then the croupier places
  the "dolly" (marker) on the winning number of the layout, sweeps losing chips and pays winners.
- "Hagan sus apuestas" when the 30 s window opens, "No va más" when it closes (on screen and in the live region).

Under `prefers-reduced-motion`, keep the same final states with instant changes or short fades.
