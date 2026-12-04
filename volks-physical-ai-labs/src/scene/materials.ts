import { CanvasTexture, MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three';
import { Rng } from '../sim/rng';

/** Procedural wood grain — no image assets, so the app works fully offline. */
export function woodTexture(base: string, grain: string, seed: number, repeat: [number, number] = [1, 1]) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d')!;
  const rng = new Rng(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 420; i++) {
    const y = rng.next() * c.height;
    const amp = 2 + rng.next() * 7;
    const freq = 0.003 + rng.next() * 0.006;
    const ph = rng.next() * 10;
    g.strokeStyle = grain;
    g.globalAlpha = 0.04 + rng.next() * 0.16;
    g.lineWidth = 0.5 + rng.next() * 2.2;
    g.beginPath();
    for (let x = 0; x <= c.width; x += 16) {
      const yy = y + Math.sin(x * freq + ph) * amp;
      if (x === 0) g.moveTo(x, yy);
      else g.lineTo(x, yy);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
}

let cache: ReturnType<typeof build> | null = null;

function build() {
  return {
    table: new MeshStandardMaterial({ map: woodTexture('#6b4a2f', '#2a1708', 3, [2, 1.4]), roughness: 0.58, metalness: 0 }),
    oak: new MeshStandardMaterial({ map: woodTexture('#b98a55', '#6b4420', 7), roughness: 0.5 }),
    bowl: new MeshStandardMaterial({ map: woodTexture('#a8743f', '#5a3415', 12, [2, 1]), roughness: 0.42 }),
    block: new MeshStandardMaterial({ map: woodTexture('#d2ab78', '#8a6032', 21, [0.4, 0.4]), roughness: 0.6 }),
    ceramic: new MeshPhysicalMaterial({ color: '#1d6a5b', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12 }),
    apple: new MeshPhysicalMaterial({ color: '#8cb332', roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
    stem: new MeshStandardMaterial({ color: '#4a3320', roughness: 0.8 }),
    can: new MeshStandardMaterial({ color: '#c9ccd1', roughness: 0.28, metalness: 0.92 }),
    canBand: new MeshStandardMaterial({ color: '#b8442f', roughness: 0.45, metalness: 0.35 }),
    shell: new MeshPhysicalMaterial({ color: '#e8e6e1', roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.25 }),
    joint: new MeshStandardMaterial({ color: '#16181b', roughness: 0.48, metalness: 0.35 }),
    steel: new MeshStandardMaterial({ color: '#8d9299', roughness: 0.3, metalness: 0.9 }),
    rubber: new MeshStandardMaterial({ color: '#0e0f11', roughness: 0.85 }),
    ghost: new MeshStandardMaterial({ color: '#7fe6d0', transparent: true, opacity: 0.26, roughness: 0.6, depthWrite: false }),
  };
}

export function mats() {
  if (!cache) cache = build();
  return cache;
}
