import * as THREE from 'three';

interface TrailPoint {
  x: number;
  z: number;
}

/** A ground companion walks the player's actual trail, including turns onto stairs. */
export class GroundPetFollower {
  private pet: THREE.Group | null = null;
  private previousPlayer: TrailPoint | null = null;
  private trail: TrailPoint[] = [];
  private remaining = 0;

  constructor(
    private readonly distance: number,
    private readonly walkingSpeed: number,
    private readonly heightAt: (x: number, z: number) => number,
    private readonly canStand: (x: number, z: number) => boolean,
  ) {}

  reset(): void {
    this.pet = null;
    this.previousPlayer = null;
    this.trail = [];
    this.remaining = 0;
  }

  update(pet: THREE.Group, player: THREE.Group, delta: number): boolean {
    const x = player.position.x,
      z = player.position.z;
    const last = this.previousPlayer;
    const moved = last ? Math.hypot(x - last.x, z - last.z) : 0;
    const dt = Math.max(0, Math.min(delta, 0.1));
    // A long leash never triggers relocation: only an actual discontinuity in the player's path.
    if (
      pet !== this.pet ||
      !last ||
      moved > Math.max(this.distance * 2, this.walkingSpeed * dt * 2)
    ) {
      this.spawn(pet, player);
      return false;
    }
    if (moved > 1e-6) {
      this.trail.push({ x, z });
      this.remaining += moved;
      this.previousPlayer = { x, z };
    }

    const playerSpeed = dt > 0 ? moved / dt : 0;
    const excess = Math.max(0, this.remaining - this.distance);
    let budget = Math.min(excess, (Math.max(this.walkingSpeed, playerSpeed) + excess * 2) * dt);
    const beforeX = pet.position.x,
      beforeZ = pet.position.z;
    while (budget > 1e-6 && this.trail.length) {
      const next = this.trail[0];
      const dx = next.x - pet.position.x,
        dz = next.z - pet.position.z;
      const length = Math.hypot(dx, dz);
      if (length < 1e-6) {
        this.trail.shift();
        continue;
      }
      const step = Math.min(budget, length);
      pet.position.x += (dx / length) * step;
      pet.position.z += (dz / length) * step;
      this.remaining = Math.max(0, this.remaining - step);
      budget -= step;
      if (step >= length - 1e-6) this.trail.shift();
    }
    pet.position.y = this.heightAt(pet.position.x, pet.position.z);
    const dx = pet.position.x - beforeX,
      dz = pet.position.z - beforeZ;
    const walking = Math.hypot(dx, dz) > 1e-5;
    if (walking) {
      const yaw = Math.atan2(dx, dz);
      const turn = Math.atan2(Math.sin(yaw - pet.rotation.y), Math.cos(yaw - pet.rotation.y));
      pet.rotation.y += turn * (1 - Math.exp(-8 * dt));
    }
    pet.rotation.x = 0;
    pet.rotation.z = 0;
    return walking;
  }

  private spawn(pet: THREE.Group, player: THREE.Group): void {
    this.reset();
    this.pet = pet;
    const x = player.position.x,
      z = player.position.z;
    const height = this.heightAt(x, z);
    pet.position.set(x, height, z);
    // Spawn on the same landing, checking the short connecting segment as well as its endpoint.
    for (let i = 0; i < 12; i++) {
      const angle = player.rotation.y + Math.PI + (i * Math.PI) / 6;
      const px = x + Math.sin(angle) * this.distance;
      const pz = z + Math.cos(angle) * this.distance;
      let safe = true;
      for (let sample = 1; sample <= 6; sample++) {
        const sx = x + ((px - x) * sample) / 6,
          sz = z + ((pz - z) * sample) / 6;
        if (!this.canStand(sx, sz) || Math.abs(this.heightAt(sx, sz) - height) > 0.05) {
          safe = false;
          break;
        }
      }
      if (safe) {
        pet.position.set(px, height, pz);
        break;
      }
    }
    this.previousPlayer = { x, z };
    this.trail = [{ x, z }];
    this.remaining = Math.hypot(pet.position.x - x, pet.position.z - z);
  }
}
