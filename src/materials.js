import * as THREE from 'three';
import { SURFACE_MATERIALS, surfaceMaterial } from './surfaces.js?v=0.22.2';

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

/** Textura desenhada uma vez e guardada; `repete` vezes por unidade de UV. */
export function canvasTexture(chave, tamanho, desenhar, repete = 1) {
  if (textureCache.has(chave)) return textureCache.get(chave);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = tamanho;
  desenhar(canvas.getContext('2d'), tamanho);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repete, repete);
  tex.anisotropy = 8;
  tex.userData = { isCached: true };
  textureCache.set(chave, tex);
  return tex;
}

let semente = 7;
const rnd = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
export function veios(g, x, y, w, h, n, alfa) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  for (let i = 0; i < n; i++) {
    const vx = x + rnd() * w, amp = 2 + rnd() * 8, fase = rnd() * 6;
    g.strokeStyle = `rgba(${rnd() > 0.3 ? '70,46,28' : '255,240,215'},${alfa * (0.3 + rnd())})`;
    g.lineWidth = 0.6 + rnd() * 2.2;
    g.beginPath();
    for (let t = 0; t <= 1.001; t += 0.05) g.lineTo(vx + Math.sin(t * 5 + fase) * amp, y + t * h);
    g.stroke();
  }
  g.restore();
}

/** Assoalho: ladrilho de 2,4 m, réguas de 20 cm ao longo de z. A UV do piso precisa estar em metros. */
function getAssoalhoTexture(base) {
  const c = new THREE.Color(base).getHex(THREE.SRGBColorSpace);
  const tom = (k) => `rgb(${[16, 8, 0].map((s) => Math.min(255, Math.round(((c >> s) & 255) * k))).join(',')})`;
  return canvasTexture(`assoalho-${base}`, matchMedia('(max-width: 820px)').matches ? 1024 : 2048, (g, s) => {
    const lw = s / 12, juntas = [];
    for (let i = 0; i < 12; i++) {
      for (let y = -rnd() * s * 0.5; y < s;) {
        const len = s * (0.38 + rnd() * 0.35), k = 0.93 + rnd() * 0.12;
        for (const dy of [0, s, -s]) { g.fillStyle = tom(k); g.fillRect(i * lw, y + dy, lw, Math.min(len, s)); }
        veios(g, i * lw, y, lw, len, 16, 0.1);
        juntas.push([i * lw, y]);
        y += len;
      }
      g.fillStyle = 'rgba(70,45,25,0.35)'; g.fillRect(i * lw, 0, 2, s);
    }
    for (const [x, y] of juntas) g.fillRect(x, (y + s) % s, lw, 2);
  }, 1 / 2.4);
}

/** Azulejo branco 45 x 30 cm: só a junta aparece (UV já em azulejos). */
export const getAzulejoTexture = () => canvasTexture('azulejo', 512, (g, s) => { g.fillStyle = '#f3f3f0'; g.fillRect(0, 0, s, s); g.fillStyle = '#cfcfca'; g.fillRect(0, 0, 5, s); g.fillRect(0, 0, s, 7); });

/** Azulejo de parede na cor pedida (UV em metros). */
const getAzulejoParede = (cor, u, v) => { const t = canvasTexture(`azulejo-${cor}`, 512, (g, s) => { g.fillStyle = cor; g.fillRect(0, 0, s, s); g.fillStyle = 'rgba(70,70,64,.2)'; g.fillRect(0, 0, 4, s); g.fillRect(0, 0, s, 6); }); t.repeat.set(u, v); return t; };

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
    ctx.strokeStyle = baseHex === '#ffffff' ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.08)'; // fio claro não aparece no branco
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

/** Tábuas horizontais (8 por quadro) com a sombra da emenda. */
const getLambriTexture = (base, repeatX, repeatY) => createCanvasTexture(`lambri-${base}`, (g, w, h) => {
  const n = 8, lh = h / n;
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.05)' : i % 3 === 1 ? 'rgba(60,35,10,0.04)' : 'rgba(0,0,0,0)';
    g.fillRect(0, i * lh, w, lh);
    g.fillStyle = 'rgba(50,30,12,0.3)'; g.fillRect(0, i * lh, w, 2);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, i * lh + 2, w, 1.5);
  }
}, repeatX, repeatY);

/** Cerâmica assentada a 45 graus: linhas nas duas diagonais, emendando nas bordas. */
const getDiagonalTexture = (base, repeatX, repeatY) => createCanvasTexture(`diagonal-${base}`, (g, w) => {
  g.fillStyle = base; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 500; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,0.1)' : 'rgba(90,70,40,0.04)'; g.fillRect((i * 73) % w, (i * 137) % w, 2, 2); }
  g.strokeStyle = 'rgba(120,108,90,0.34)'; g.lineWidth = 2; g.beginPath();
  for (const k of [0, w, 2 * w]) { g.moveTo(k, 0); g.lineTo(k - w, w); g.moveTo(k - w, 0); g.lineTo(k, w); }
  g.stroke();
}, repeatX, repeatY);

/** Pedra assentada em fiadas irregulares. */
const getStoneTexture = (base, repeatX, repeatY) => createCanvasTexture(`pedra-${base}`, (g, w, h) => {
  g.fillStyle = '#bdb8ad'; g.fillRect(0, 0, w, h);
  const cor = new THREE.Color(base), fiada = h / 4;
  for (let i = 0; i < 4; i++) {
    for (let x = -(i % 3) * 23, k = i * 3; x < w; k++) {
      const lw = 42 + ((k * 37) % 46), t = 0.82 + ((k * 53) % 40) / 100;
      g.fillStyle = `#${cor.clone().multiplyScalar(t).getHexString()}`;
      for (const dx of [0, w]) { g.beginPath(); g.roundRect(x + 3 + dx, i * fiada + 3, lw - 5, fiada - 5, 9); g.fill(); }
      x += lw;
    }
  }
}, repeatX, repeatY);

/** Acabamento de uma face ou piso ({ m, c }). A textura repete em metros: a UV da malha precisa estar em metros. */
export function createSurfaceMaterial({ m, c }) {
  const [u, v] = (surfaceMaterial(m) || SURFACE_MATERIALS[0]).tile;
  const texturas = { madeira: getWoodTexture, porcelanato: getTileTexture, azulejo: getAzulejoParede, tijolo: getBrickTexture, ripado: getSlatTexture, cimento: getConcreteTexture, lambri: getLambriTexture, diagonal: getDiagonalTexture, pedra: getStoneTexture };
  if (!texturas[m]) return new THREE.MeshStandardMaterial({ color: new THREE.Color(c), roughness: 0.9 });
  const roughness = { porcelanato: 0.35, diagonal: 0.35, azulejo: 0.4, madeira: 0.55, ripado: 0.6, lambri: 0.6 }[m] ?? 0.85;
  const mat = new THREE.MeshStandardMaterial({ map: texturas[m](c, 1 / u, 1 / v), roughness, metalness: 0.03 });
  if (m === 'lambri') { // parede e forro: mesma claridade rebatida da pintura, sem apagar as emendas
    mat.emissive.set(0xffffff);
    mat.emissiveMap = mat.map;
    mat.emissiveIntensity = 0;
    mat.userData.parede = true;
  }
  return mat;
}

export function createFloorMaterial(finish) {
  const color = finish?.color || '#d6c1a5';
  if (finish?.type === 'assoalho') return new THREE.MeshStandardMaterial({ map: getAssoalhoTexture(color), roughness: 0.42, metalness: 0 });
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
