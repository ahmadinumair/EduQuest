import { REGIONS } from '../data/knowledgeData';
import type { RegionId } from '../types/game';

export interface ColliderCircle {
  x: number;
  z: number;
  radius: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function dist2D(x1: number, z1: number, x2: number, z2: number): number {
  return Math.hypot(x1 - x2, z1 - z2);
}

// Analytical continuous heightmap for Knowledge Island
export function groundHeightAt(x: number, z: number): number {
  // Island footprint: slightly oval elongated North-South
  const nx = x / 94;
  const nz = (z + 18) / 106;
  const radial = Math.hypot(nx, nz);

  // Base island dome & gentle coastal falloff into sea (sea level = 0)
  let baseHeight = 4.2 * (1 - smoothstep(0.68, 1.05, radial));
  if (radial > 1.08) {
    baseHeight -= (radial - 1.08) * 10;
  }

  // Gentle organic rolling hills
  const hills =
    Math.sin(x * 0.055) * Math.cos(z * 0.055) * 0.9 +
    Math.sin(x * 0.12 + 1.3) * Math.sin(z * 0.1 - 0.7) * 0.35;

  let h = baseHeight + hills * (1 - smoothstep(0.7, 1.0, radial));

  // Elevated northern summit for Puncak Kebijaksanaan (0, -88)
  const dSummit = dist2D(x, z, 0, -88);
  const summitBoost = 9.5 * (1 - smoothstep(10, 34, dSummit));
  h += summitBoost;

  // Flatten plazas smoothly so buildings, pedestals & NPCs rest flush with zero floating
  const plazas: { x: number; z: number; inner: number; outer: number; targetH: number }[] = [
    { x: 0, z: 42, inner: 8, outer: 18, targetH: 2.2 }, // Landing beach & pier entrance
    { x: 0, z: 10, inner: 14, outer: 24, targetH: 3.8 }, // Alun-Alun Pengetahuan
    { x: -48, z: 0, inner: 16, outer: 26, targetH: 4.0 }, // Hutan Pengetahuan
    { x: 48, z: 0, inner: 16, outer: 26, targetH: 4.0 }, // Kota Matematika
    { x: -32, z: -55, inner: 15, outer: 25, targetH: 4.4 }, // Desa Bahasa
    { x: 32, z: -55, inner: 15, outer: 25, targetH: 4.4 }, // Museum Sejarah
    { x: 0, z: -88, inner: 10, outer: 18, targetH: 13.2 }, // Puncak Kebijaksanaan
  ];

  for (const p of plazas) {
    const d = dist2D(x, z, p.x, p.z);
    if (d < p.outer) {
      const blend = 1 - smoothstep(p.inner, p.outer, d);
      h = h * (1 - blend) + p.targetH * blend;
    }
  }

  return h;
}

// Distance to segment helper for road/path coloring
function distToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const c1 = wx * vx + wz * vz;
  if (c1 <= 0) return Math.hypot(px - ax, pz - az);
  const c2 = vx * vx + vz * vz;
  if (c2 <= c1) return Math.hypot(px - bx, pz - bz);
  const b = c1 / c2;
  return Math.hypot(px - (ax + b * vx), pz - (az + b * vz));
}

export const ISLAND_PATHS: [number, number, number, number][] = [
  [0, 44, 0, 10], // Pier to Alun-Alun
  [0, 10, -48, 0], // Alun-Alun to Hutan
  [0, 10, 48, 0], // Alun-Alun to Kota Matematika
  [0, 10, -32, -55], // Alun-Alun to Desa Bahasa
  [0, 10, 32, -55], // Alun-Alun to Museum Sejarah
  [-32, -55, 0, -88], // Desa Bahasa to Summit
  [32, -55, 0, -88], // Museum Sejarah to Summit
];

export function pathFactorAt(x: number, z: number): number {
  let minD = 999;
  for (const [ax, az, bx, bz] of ISLAND_PATHS) {
    const d = distToSegment(x, z, ax, az, bx, bz);
    if (d < minD) minD = d;
  }
  return 1 - smoothstep(1.8, 4.2, minD);
}

export function getRegionAt(x: number, z: number): RegionId {
  let bestId: RegionId = 'alun_alun';
  let bestDist = Infinity;
  for (const r of REGIONS) {
    const d = dist2D(x, z, r.center.x, r.center.z);
    if (d < r.radius && d < bestDist) {
      bestDist = d;
      bestId = r.id;
    }
  }
  return bestId;
}

export function resolveObstacleCollisions(
  x: number,
  z: number,
  playerRadius: number,
  colliders: ColliderCircle[],
  unlockedRegions: Set<RegionId>
): { x: number; z: number; blockedRegionName: string | null } {
  let nx = x;
  let nz = z;
  let blockedRegionName: string | null = null;

  // Keep player on walkable island / pier bounds
  const h = groundHeightAt(nx, nz);
  const onPier = Math.abs(nx) < 3.4 && nz >= 38 && nz <= 62;
  if (!onPier && h < 0.75) {
    // Push back toward island center (0, 0)
    const angle = Math.atan2(nz, nx);
    let step = 0;
    while (groundHeightAt(nx, nz) < 0.8 && step < 12) {
      nx -= Math.cos(angle) * 0.5;
      nz -= Math.sin(angle) * 0.5;
      step++;
    }
  }

  // Static circle colliders (buildings, trees, pedestals)
  for (const c of colliders) {
    const dx = nx - c.x;
    const dz = nz - c.z;
    const dist = Math.hypot(dx, dz);
    const minDist = c.radius + playerRadius;
    if (dist < minDist) {
      const push = minDist - dist;
      const angle = dist > 0.0001 ? Math.atan2(dz, dx) : 0;
      nx += Math.cos(angle) * push;
      nz += Math.sin(angle) * push;
    }
  }

  // Locked region perimeter barrier (prevents entering locked region until KP earned)
  for (const reg of REGIONS) {
    if (unlockedRegions.has(reg.id)) continue;
    const dx = nx - reg.center.x;
    const dz = nz - reg.center.z;
    const dist = Math.hypot(dx, dz);
    const barrierR = reg.radius - 2;
    if (dist < barrierR) {
      const angle = dist > 0.0001 ? Math.atan2(dz, dx) : 0;
      nx = reg.center.x + Math.cos(angle) * (barrierR + 0.25);
      nz = reg.center.z + Math.sin(angle) * (barrierR + 0.25);
      blockedRegionName = `${reg.name} (Butuh ${reg.requiredKp} KP)`;
    }
  }

  return { x: nx, z: nz, blockedRegionName };
}
