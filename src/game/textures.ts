import * as THREE from 'three';

function createCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a grayscale height canvas (luminance = height) into a seamless
 * tangent-space normal map in linear NoColorSpace.
 */
function createNormalMapFromHeightCanvas(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const ctx = heightCanvas.getContext('2d')!;
  const src = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    const idx = (wy * w + wx) * 4;
    return (src[idx] * 0.299 + src[idx + 1] * 0.587 + src[idx + 2] * 0.114) / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Sobel 3x3 gradient
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      out[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
}

export function createGrassTextureSet(anisotropy: number): PbrTextureSet {
  const [canvas, ctx] = createCanvas(512);
  ctx.fillStyle = '#539448';
  ctx.fillRect(0, 0, 512, 512);

  const [hCanvas, hCtx] = createCanvas(256);
  hCtx.fillStyle = '#787878';
  hCtx.fillRect(0, 0, 256, 256);

  // Organic meadow patches & soil micro-relief
  for (let i = 0; i < 120; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 8 + Math.random() * 18;
    ctx.fillStyle = Math.random() > 0.45 ? 'rgba(130, 185, 92, 0.16)' : 'rgba(62, 118, 52, 0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    hCtx.fillStyle = Math.random() > 0.5 ? 'rgba(165, 165, 165, 0.25)' : 'rgba(90, 90, 90, 0.25)';
    hCtx.beginPath();
    hCtx.arc(x * 0.5, y * 0.5, r * 0.5, 0, Math.PI * 2);
    hCtx.fill();
  }

  // Meadow grass blades
  for (let i = 0; i < 3600; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const h = 4 + Math.random() * 9;
    const dx = (Math.random() - 0.5) * 3;
    ctx.strokeStyle =
      Math.random() > 0.45 ? 'rgba(126, 192, 92, 0.44)' : 'rgba(48, 102, 44, 0.36)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y - h);
    ctx.stroke();

    hCtx.strokeStyle = 'rgba(220, 220, 220, 0.35)';
    hCtx.lineWidth = 1.1;
    hCtx.beginPath();
    hCtx.moveTo(x * 0.5, y * 0.5);
    hCtx.lineTo((x + dx) * 0.5, (y - h) * 0.5);
    hCtx.stroke();
  }

  return {
    map: finalizeColorTexture(canvas, anisotropy, 28, 28),
    normalMap: createNormalMapFromHeightCanvas(hCanvas, 1.35, anisotropy, 28, 28),
  };
}

export function createCobbleTextureSet(anisotropy: number): PbrTextureSet {
  const [canvas, ctx] = createCanvas(512);
  ctx.fillStyle = '#6e685f';
  ctx.fillRect(0, 0, 512, 512);

  const [hCanvas, hCtx] = createCanvas(512);
  hCtx.fillStyle = '#383838'; // Deep mortar joints
  hCtx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const cols = 8;
  const cellW = 512 / cols;
  const cellH = 512 / rows;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cellW + offset + 3;
      const y = r * cellH + 3;
      const w = cellW - 6;
      const h = cellH - 6;
      const shade = 148 + Math.floor(Math.random() * 34);
      ctx.fillStyle = `rgb(${shade + 8}, ${shade + 2}, ${shade - 8})`;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 8);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Raised bevelled stone height for normal map
      const hShade = 195 + Math.floor(Math.random() * 45);
      hCtx.fillStyle = `rgb(${hShade}, ${hShade}, ${hShade})`;
      hCtx.beginPath();
      hCtx.roundRect(x + 1, y + 1, w - 2, h - 2, 8);
      hCtx.fill();
      hCtx.strokeStyle = 'rgb(120, 120, 120)';
      hCtx.lineWidth = 4;
      hCtx.stroke();
    }
  }

  return {
    map: finalizeColorTexture(canvas, anisotropy, 6, 6),
    normalMap: createNormalMapFromHeightCanvas(hCanvas, 1.8, anisotropy, 6, 6),
  };
}

export function createWoodTextureSet(anisotropy: number, baseHex = '#8d5b34'): PbrTextureSet {
  const [canvas, ctx] = createCanvas(512);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  const [hCanvas, hCtx] = createCanvas(512);
  hCtx.fillStyle = '#b8b8b8';
  hCtx.fillRect(0, 0, 512, 512);

  const planks = 6;
  const plankH = 512 / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * plankH;
    ctx.fillStyle = p % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(0, y, 512, plankH);

    // Wood grain lines
    for (let g = 0; g < 20; g++) {
      const gy = y + Math.random() * plankH;
      const cy1 = gy + (Math.random() - 0.5) * 6;
      const cy2 = gy + (Math.random() - 0.5) * 6;
      ctx.strokeStyle = 'rgba(40, 20, 8, 0.18)';
      ctx.lineWidth = 1 + Math.random() * 1.5;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, cy1, 340, cy2, 512, gy);
      ctx.stroke();

      hCtx.strokeStyle = g % 2 === 0 ? 'rgba(135,135,135,0.45)' : 'rgba(215,215,215,0.35)';
      hCtx.lineWidth = 1.5;
      hCtx.beginPath();
      hCtx.moveTo(0, gy);
      hCtx.bezierCurveTo(170, cy1, 340, cy2, 512, gy);
      hCtx.stroke();
    }

    ctx.fillStyle = 'rgba(25, 12, 4, 0.5)';
    ctx.fillRect(0, y, 512, 3);

    hCtx.fillStyle = '#282828';
    hCtx.fillRect(0, y, 512, 4);
  }

  return {
    map: finalizeColorTexture(canvas, anisotropy, 2, 2),
    normalMap: createNormalMapFromHeightCanvas(hCanvas, 1.5, anisotropy, 2, 2),
  };
}

export function createMarbleTextureSet(anisotropy: number): PbrTextureSet {
  const [canvas, ctx] = createCanvas(512);
  ctx.fillStyle = '#ece9e1';
  ctx.fillRect(0, 0, 512, 512);

  const [hCanvas, hCtx] = createCanvas(512);
  hCtx.fillStyle = '#dcdcdc';
  hCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 24; i++) {
    ctx.strokeStyle = `rgba(170, 162, 150, ${0.14 + Math.random() * 0.14})`;
    ctx.lineWidth = 1 + Math.random() * 3;
    ctx.beginPath();
    let x = Math.random() * 512;
    let y = 0;
    ctx.moveTo(x, y);
    while (y < 512) {
      y += 32;
      x += (Math.random() - 0.5) * 44;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Subtle architectural tile seams
  ctx.strokeStyle = 'rgba(130, 125, 118, 0.25)';
  ctx.lineWidth = 3;
  hCtx.strokeStyle = '#606060';
  hCtx.lineWidth = 4;
  for (const pos of [0, 256]) {
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, 512);
    ctx.moveTo(0, pos);
    ctx.lineTo(512, pos);
    ctx.stroke();

    hCtx.beginPath();
    hCtx.moveTo(pos, 0);
    hCtx.lineTo(pos, 512);
    hCtx.moveTo(0, pos);
    hCtx.lineTo(512, pos);
    hCtx.stroke();
  }

  return {
    map: finalizeColorTexture(canvas, anisotropy, 2, 2),
    normalMap: createNormalMapFromHeightCanvas(hCanvas, 0.9, anisotropy, 2, 2),
  };
}

export function createRoofShingleTextureSet(anisotropy: number, tint = '#8f3a2e'): PbrTextureSet {
  const [canvas, ctx] = createCanvas(512);
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, 512, 512);

  const [hCanvas, hCtx] = createCanvas(512);
  hCtx.fillStyle = '#707070';
  hCtx.fillRect(0, 0, 512, 512);

  const rows = 10;
  const cols = 8;
  const rh = 512 / rows;
  const cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(c * cw + off + 2, r * rh + 2, cw - 4, rh - 4);

      const hGrad = hCtx.createLinearGradient(0, r * rh, 0, (r + 1) * rh);
      hGrad.addColorStop(0, '#787878');
      hGrad.addColorStop(0.85, '#dcdcdc');
      hGrad.addColorStop(1, '#303030');
      hCtx.fillStyle = hGrad;
      hCtx.fillRect(c * cw + off + 2, r * rh + 2, cw - 4, rh - 3);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(0, r * rh, 512, 3);
  }

  return {
    map: finalizeColorTexture(canvas, anisotropy, 3, 3),
    normalMap: createNormalMapFromHeightCanvas(hCanvas, 1.75, anisotropy, 3, 3),
  };
}

/**
 * Generates a seamlessly tileable normal map for ocean surface wavelets.
 */
export function createWaterNormalTexture(anisotropy: number): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const tau = Math.PI * 2;

  const waveHeight = (u: number, v: number): number => {
    const a = u * tau;
    const b = v * tau;
    return (
      Math.sin(a * 2 + b * 1) * 0.35 +
      Math.cos(a * 3 - b * 2) * 0.28 +
      Math.sin(a * 5 + b * 4) * 0.18 +
      Math.cos(a * 7 - b * 6) * 0.1
    );
  };

  const eps = 1 / size;
  const strength = 2.6;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const dX = (waveHeight(u + eps, v) - waveHeight(u - eps, v)) * 0.5;
      const dY = (waveHeight(u, v + eps) - waveHeight(u, v - eps)) * 0.5;

      let nx = -dX * strength * 18;
      let ny = -dY * strength * 18;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createSignTexture(
  title: string,
  subtitle: string,
  accentColor: string,
  anisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2c1e14';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 488, 232);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 102);

  ctx.fillStyle = accentColor;
  ctx.font = '600 22px Plus Jakarta Sans, sans-serif';
  ctx.fillText(subtitle, 256, 162);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createClockFaceTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512);
  ctx.fillStyle = '#faf6ea';
  ctx.beginPath();
  ctx.arc(256, 256, 246, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 16;
  ctx.stroke();

  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 42px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let h = 1; h <= 12; h++) {
    const angle = (h / 12) * Math.PI * 2 - Math.PI / 2;
    const rx = 256 + Math.cos(angle) * 185;
    const ry = 256 + Math.sin(angle) * 185;
    ctx.fillText(String(h), rx, ry);
  }

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(256, 256);
  ctx.lineTo(256, 120);
  ctx.stroke();

  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(256, 256);
  ctx.lineTo(356, 256);
  ctx.stroke();

  ctx.fillStyle = '#b45309';
  ctx.beginPath();
  ctx.arc(256, 256, 16, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createNameplateTexture(
  name: string,
  sub: string,
  accent = '#38bdf8'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 140;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 140);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
  ctx.beginPath();
  ctx.roundRect(24, 16, 464, 108, 20);
  ctx.fill();

  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(name, 256, 62);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 22px Plus Jakarta Sans, sans-serif';
  ctx.fillText(sub, 256, 100);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128);
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
