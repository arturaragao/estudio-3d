import * as THREE from 'three';
import { SURFACE_MATERIALS, surfaceMaterial } from './surfaces.js?v=0.14.1';

const textureCache = new Map();

function createCanvasTexture(key, drawFn, repeatX = 1, repeatY = 1) {
  const cacheKey = `${key}:${repeatX}:${repeatY}`;
  if (textureCache.has(cacheKey)) return textureCache.get(cacheKey);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.userData = { isCached: true };
  textureCache.set(cacheKey, tex);
  return tex;
}

export function getWoodTexture(baseHex = '#d6c1a5', repeatX = 3, repeatY = 3) {
  return createCanvasTexture(`wood-${baseHex}`, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);

    // Tábuas horizontais sutis
    const planks = 4;
    const plankH = h / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * plankH;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(0, y, w, plankH);

      // Veios longitudinais
      ctx.strokeStyle = 'rgba(70,45,20,0.08)';
      ctx.lineWidth = 1;
      for (let g = 0; g < 10; g++) {
        const gy = y + ((g + 0.5) / 10) * plankH;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(w * 0.3, gy + 2, w * 0.7, gy - 2, w, gy);
        ctx.stroke();
      }

      // Junta da tábua
      ctx.strokeStyle = 'rgba(50,30,10,0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }, repeatX, repeatY);
}

export function getTileTexture(baseHex = '#e6e1d8', repeatX = 4, repeatY = 4) {
  return createCanvasTexture(`tile-${baseHex}`, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);

    // Leve granulação mineral
    for (let i = 0; i < 600; i++) {
      const x = (i * 73) % w;
      const y = (i * 137) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.03)';
      ctx.fillRect(x, y, 2, 2);
    }

    // Rejunte fino
    ctx.strokeStyle = 'rgba(120,115,108,0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);
  }, repeatX, repeatY);
}

export function getConcreteTexture(baseHex = '#c7c9cc', repeatX = 2, repeatY = 2) {
  return createCanvasTexture(`concrete-${baseHex}`, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = (i * 53) % w;
      const y = (i * 97) % h;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(x, y, 4, 4);
    }
  }, repeatX, repeatY);
}

export function getFabricTexture(baseHex = '#8fa6bc', repeatX = 4, repeatY = 4) {
  return createCanvasTexture(`fabric-${baseHex}`, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    for (let i = 0; i < w; i += 4) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(w, i);
      ctx.stroke();
    }
  }, repeatX, repeatY);
}

export function getBrickTexture(baseHex, repeatX = 1, repeatY = 1) {
  return createCanvasTexture(`brick-${baseHex}`, (ctx, w, h) => {
    ctx.fillStyle = '#d8d2c6'; // argamassa
    ctx.fillRect(0, 0, w, h);
    const rows = 4;
    const bh = h / rows;
    const bw = w / 2;
    for (let i = 0; i < rows; i++) {
      for (let j = -1; j < 2; j++) {
        const x = j * bw + (i % 2 ? bw / 2 : 0);
        ctx.fillStyle = baseHex;
        ctx.fillRect(x + 3, i * bh + 3, bw - 6, bh - 6);
        ctx.fillStyle = (i + (j + 2) % 2) % 2 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.09)';
        ctx.fillRect(x + 3, i * bh + 3, bw - 6, bh - 6);
      }
    }
  }, repeatX, repeatY);
}

export function getSlatTexture(baseHex, repeatX = 1, repeatY = 1) {
  return createCanvasTexture(`slat-${baseHex}`, (ctx, w, h) => {
    const n = 4;
    const sw = w / n;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = baseHex;
      ctx.fillRect(i * sw, 0, sw, h);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(i * sw, 0, sw * 0.12, h);
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; // vão entre as ripas
      ctx.fillRect(i * sw + sw * 0.74, 0, sw * 0.26, h);
    }
  }, repeatX, repeatY);
}

/** Acabamento de uma face ou piso ({ m, c }). A textura repete em metros: a UV da malha precisa estar em metros. */
export function createSurfaceMaterial({ m, c }) {
  const [u, v] = (surfaceMaterial(m) || SURFACE_MATERIALS[0]).tile;
  const texturas = { madeira: getWoodTexture, porcelanato: getTileTexture, tijolo: getBrickTexture, ripado: getSlatTexture, cimento: getConcreteTexture };
  if (!texturas[m]) return new THREE.MeshStandardMaterial({ color: new THREE.Color(c), roughness: 0.9 });
  const roughness = { porcelanato: 0.35, madeira: 0.55, ripado: 0.6 }[m] ?? 0.85;
  return new THREE.MeshStandardMaterial({ map: texturas[m](c, 1 / u, 1 / v), roughness, metalness: 0.03 });
}

export function createFloorMaterial(finish) {
  const color = finish?.color || '#d6c1a5';
  if (finish?.type === 'tile') {
    return new THREE.MeshStandardMaterial({
      map: getTileTexture(color, 5, 4),
      roughness: 0.35,
      metalness: 0.04,
    });
  }
  if (finish?.type === 'concrete') {
    return new THREE.MeshStandardMaterial({
      map: getConcreteTexture(color, 3, 3),
      roughness: 0.65,
      metalness: 0.04,
    });
  }
  return new THREE.MeshStandardMaterial({
    map: getWoodTexture(color, 4, 3),
    roughness: 0.55,
    metalness: 0.03,
  });
}

export function disposeCachedTextures() {
  for (const tex of textureCache.values()) {
    tex.dispose();
  }
  textureCache.clear();
}
