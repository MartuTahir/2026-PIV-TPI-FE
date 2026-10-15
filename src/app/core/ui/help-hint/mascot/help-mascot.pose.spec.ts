import { ClipRole, MascotMotion, PetType } from './help-mascot.pose';

/** A motion with a fixed random source, so every run is the same. */
function motionOf(
  kind: string,
  type: PetType,
  options: { reduced?: boolean; random?: number } = {},
): MascotMotion {
  return new MascotMotion({
    kind,
    type,
    random: () => options.random ?? 0,
    reducedMotion: () => options.reduced ?? false,
  });
}

/** Enters and lets the entrance finish, so effects are tested from a settled mascot. */
function settled(kind: string, type: PetType, random = 0): MascotMotion {
  const motion = motionOf(kind, type, { random });
  motion.enter(0, { x: 0, y: 0 });
  motion.update(0.7);
  motion.takeClipRequests();
  return motion;
}

describe('MascotMotion', () => {
  describe('entrance and exit', () => {
    it('starts hidden', () => {
      const motion = motionOf('fox', 'ground');

      expect(motion.update(0).visible).toBe(false);
      expect(motion.gone).toBe(false);
    });

    it('grows from nothing to full size and flies in from the button', () => {
      const motion = motionOf('fox', 'ground');
      motion.enter(0, { x: 1, y: -0.5 });

      const start = motion.update(0);
      const middle = motion.update(0.2);
      const end = motion.update(0.7);

      expect(start.visible).toBe(true);
      expect(start.scale).toBeLessThan(0.01);
      expect(middle.scale).toBeGreaterThan(0.1);
      expect(middle.x).toBeGreaterThan(0.1);
      expect(end.scale).toBe(1);
      expect(Math.abs(end.x)).toBeLessThan(0.01);
    });

    it('greets once it has entered', () => {
      const motion = motionOf('fox', 'ground');

      motion.enter(0, { x: 0, y: 0 });

      expect(motion.takeClipRequests()).toEqual([{ role: 'greet', cap: 1.8 }]);
      expect(motion.takeClipRequests()).toEqual([]);
    });

    it('flies back to the button and is gone when it arrives', () => {
      const motion = settled('fox', 'ground');
      motion.leave(1, { x: -1, y: 0.4 });

      const midway = motion.update(1.14);
      const end = motion.update(1.4);

      expect(midway.scale).toBeLessThan(1);
      expect(midway.x).toBeLessThan(0);
      expect(end.visible).toBe(false);
      expect(motion.gone).toBe(true);
    });

    it('is gone at once when it leaves without having entered', () => {
      const motion = motionOf('fox', 'ground');

      motion.leave(0, { x: 0, y: 0 });

      expect(motion.gone).toBe(true);
    });

    it('can come back after leaving', () => {
      const motion = settled('fox', 'ground');
      motion.leave(1, { x: 0, y: 0 });
      motion.update(1.4);

      motion.enter(2, { x: 0, y: 0 });

      expect(motion.gone).toBe(false);
      expect(motion.update(2.7).visible).toBe(true);
    });
  });

  describe('reactions', () => {
    it('hops: rises above where it was resting and asks for the jump clip', () => {
      const withHop = settled('fox', 'ground');
      const without = settled('fox', 'ground');
      withHop.hop(1);

      const hopping = withHop.update(1 + 0.225);
      const resting = without.update(1 + 0.225);

      expect(hopping.y - resting.y).toBeGreaterThan(0.08);
      expect(withHop.takeClipRequests()).toEqual([{ role: 'hop', cap: 0.9 }]);
    });

    it('the bat rises softly: it does not squash or stretch', () => {
      const bat = settled('bat', 'fly');
      const fox = settled('fox', 'ground');
      bat.hop(1);
      fox.hop(1);

      const batPose = bat.update(1.1);
      const foxPose = fox.update(1.1);

      expect(batPose.squashY).toBe(1);
      expect(foxPose.squashY).not.toBe(1);
    });

    it('each pet cheers its own way: the drone does a barrel roll, the bat a backflip', () => {
      const drone = settled('drone', 'fly');
      const bat = settled('bat', 'fly');
      const droneRest = settled('drone', 'fly');
      const batRest = settled('bat', 'fly');
      drone.cheer(1);
      bat.cheer(1);

      const at = 1 + 0.45;
      const rollTurn = drone.update(at).roll - droneRest.update(at).roll;
      const pitchTurn = bat.update(at).pitch - batRest.update(at).pitch;

      expect(rollTurn).toBeGreaterThan(Math.PI * 0.9);
      expect(pitchTurn).toBeGreaterThan(Math.PI * 0.9);
      expect(drone.update(at).spin).toBeGreaterThan(1);
    });

    it('asks for the cheer clip', () => {
      const motion = settled('fox', 'ground');

      motion.cheer(1);

      expect(motion.takeClipRequests()).toEqual([{ role: 'cheer', cap: 1.5 }]);
    });

    it('nods while it talks and stops afterwards', () => {
      const talking = settled('fox', 'ground');
      const quiet = settled('fox', 'ground');
      talking.speak(1, 1);

      const during = talking.update(1.5).pitch - quiet.update(1.5).pitch;
      const after = talking.update(2.5).pitch - quiet.update(2.5).pitch;

      expect(Math.abs(during)).toBeGreaterThan(0.001);
      expect(after).toBe(0);
    });

    it('the owl looks towards the text while it talks', () => {
      const owl = settled('owl', 'fly');

      owl.speak(1, 1);

      expect(owl.update(1.5).look).toBeGreaterThan(0.3);
      expect(owl.update(2.5).look).toBeNull();
    });
  });

  describe('signature gesture', () => {
    it('does its own gesture from time to time when nothing else is going on', () => {
      // The ghost fades in and out; random 0 makes the first gesture come as soon as allowed.
      const ghost = settled('ghost', 'fly');

      const before = ghost.update(0.9).fade;
      ghost.update(6.8); // the gesture was due at 6.7 and starts here
      const during = ghost.update(6.8 + 0.7).fade; // half way through its 1.4 s

      expect(before).toBe(1);
      expect(during).toBeLessThan(0.6);
    });

    it('uses the clip of the model when it has one, and a body gesture when it has not', () => {
      const withClip = settled('fox', 'ground');
      const noClip = settled('fox', 'ground');
      withClip.setClipRoles(new Set<ClipRole>(['idle', 'sig']));
      noClip.setClipRoles(new Set<ClipRole>(['idle']));

      withClip.gesture(1);
      noClip.gesture(1);

      expect(withClip.takeClipRequests()).toEqual([{ role: 'sig', cap: 2.2 }]);
      expect(noClip.takeClipRequests()).toEqual([]);
      // Without a clip the ground pet pecks: its head goes down.
      expect(noClip.update(1.2).pitch).toBeGreaterThan(0.1);
    });

    it('waits for a quiet moment: it does not start in the middle of a hop', () => {
      const motion = settled('ghost', 'fly');
      motion.update(0.8);
      motion.hop(6.9);

      // The gesture was due at ~6.8 but the hop is running: it is postponed.
      const pose = motion.update(7.0);

      expect(pose.fade).toBe(1);
    });
  });

  describe('reduced motion', () => {
    it('shows the mascot still, with no flights, jumps or turns', () => {
      const motion = motionOf('drone', 'fly', { reduced: true });

      motion.enter(0, { x: 5, y: 5 });
      const pose = motion.update(0.1);

      expect(pose.visible).toBe(true);
      expect(pose.scale).toBe(1);
      expect([pose.x, pose.y, pose.yaw, pose.pitch, pose.roll]).toEqual([0, 0, 0, 0, 0]);
      expect(motion.takeClipRequests()).toEqual([]);
    });

    it('ignores hop, cheer and talk', () => {
      const motion = motionOf('drone', 'fly', { reduced: true });
      motion.enter(0, { x: 0, y: 0 });

      motion.hop(1);
      motion.cheer(1);
      motion.speak(1, 2);

      expect(motion.takeClipRequests()).toEqual([]);
      expect(motion.update(1.2).y).toBe(0);
    });

    it('leaves at once', () => {
      const motion = motionOf('drone', 'fly', { reduced: true });
      motion.enter(0, { x: 0, y: 0 });

      motion.leave(1, { x: 3, y: 3 });

      expect(motion.gone).toBe(true);
      expect(motion.update(1).visible).toBe(false);
    });
  });
});
