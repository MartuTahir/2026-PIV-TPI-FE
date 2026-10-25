import * as THREE from 'three';

/**
 * Canvas-drawn textures of the 3D world (fog, particles, decals). They have no scene state:
 * the world service asks for them and owns the returned textures.
 */
export class WorldTextures {
  private dustTex: THREE.Texture | null = null;

  /** Small canvas-drawn texture (the zombie backdrop is procedural: no extra image assets). */
  canvasTexture(
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D) => void,
    repeat?: [number, number],
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) draw(ctx);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (repeat) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeat[0], repeat[1]);
    }
    return tex;
  }

  confettiTexture(color: string): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = color;
    ctx.fillRect(9, 3, 14, 26);
    return new THREE.CanvasTexture(c);
  }

  fogTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;

    // Multiple lobes that create a fluffy, organic shape (real mist/cloud look)
    const lobes = [
      { x: 128, y: 128, r: 85, a: 0.45 },
      { x: 95, y: 110, r: 65, a: 0.35 },
      { x: 160, y: 115, r: 68, a: 0.38 },
      { x: 115, y: 150, r: 64, a: 0.34 },
      { x: 148, y: 144, r: 62, a: 0.32 },
      { x: 88, y: 140, r: 52, a: 0.28 },
      { x: 168, y: 135, r: 54, a: 0.28 },
      { x: 130, y: 92, r: 58, a: 0.3 },
    ];

    for (const l of lobes) {
      const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
      g.addColorStop(0, `rgba(240, 244, 250, ${l.a})`);
      g.addColorStop(0.4, `rgba(230, 238, 246, ${l.a * 0.7})`);
      g.addColorStop(0.75, `rgba(215, 226, 238, ${l.a * 0.22})`);
      g.addColorStop(1, 'rgba(215, 226, 238, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
      ctx.fill();
    }

    return new THREE.CanvasTexture(c);
  }

  emojiTexture(e: string): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.font = '96px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(e, 64, 70);
    return new THREE.CanvasTexture(c);
  }

  snowTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    g.addColorStop(0, 'rgba(255, 255, 255, 1)');
    g.addColorStop(0.5, 'rgba(255, 255, 255, 0.85)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(32, 32, 30, 0, Math.PI * 2);
    ctx.fill();
    return new THREE.CanvasTexture(c);
  }

  petalTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.translate(32, 32);
    ctx.rotate(-0.5);
    const g = ctx.createLinearGradient(0, -26, 0, 26);
    g.addColorStop(0, 'rgba(255, 226, 238, 1)');
    g.addColorStop(1, 'rgba(244, 143, 177, 1)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    return new THREE.CanvasTexture(c);
  }

  dustTexture(): THREE.Texture {
    if (this.dustTex) return this.dustTex;
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const ctx = c.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 32, 32);
    }
    this.dustTex = new THREE.CanvasTexture(c);
    return this.dustTex;
  }

  sparkTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    g.addColorStop(0, 'rgba(255, 255, 220, 1)');
    g.addColorStop(0.35, 'rgba(255, 170, 30, 0.9)');
    g.addColorStop(0.7, 'rgba(255, 60, 10, 0.4)');
    g.addColorStop(1, 'rgba(255, 40, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(32, 32, 30, 0, Math.PI * 2);
    ctx.fill();
    return new THREE.CanvasTexture(c);
  }

  rippleTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(64, 64, 48, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(200, 235, 255, 0.5)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(64, 64, 28, 0, Math.PI * 2);
    ctx.stroke();
    return new THREE.CanvasTexture(c);
  }

  pirateFoamTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(64, 64, 50, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(64, 64, 32, 0, Math.PI * 2);
    ctx.stroke();
    return new THREE.CanvasTexture(c);
  }

  pirateFootprintTexture(): THREE.Texture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, 'rgba(101, 67, 33, 0.9)');
    g.addColorStop(0.7, 'rgba(101, 67, 33, 0.55)');
    g.addColorStop(1, 'rgba(101, 67, 33, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(32, 32, 28, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    return new THREE.CanvasTexture(c);
  }

  dispose(): void {
    this.dustTex?.dispose();
    this.dustTex = null;
  }
}
