/**
 * Funções geométricas puras, ergonomia, estimativa de reforma, cálculo solar,
 * terraplanagem e serialização para o Estúdio 3D.
 * Todas as medidas são em metros, sistema Y-up (padrão Three.js / glTF / SPZ).
 */

export const CITIES = {
  blumenau: { name: 'Blumenau (Casa)', lat: -26.9194, lon: -49.0661 },
  itajai: { name: 'Itajaí (Sítio)', lat: -26.9078, lon: -48.6619 },
};

export const REFORM_STATUS = {
  keep: { label: 'Manter', color: '#7da1b8', badge: 'ok' },
  demolish: { label: 'Demolir', color: '#c4727e', badge: 'bad' },
  build: { label: 'Novo', color: '#6b9d86', badge: 'warn' },
};

export const WALL_FINISHES = [
  { id: 'neve', name: 'Branco Neve', color: '#f6f4ef' },
  { id: 'ice', name: 'Branco Gelo', color: '#f3f4f6' },
  { id: 'nevoa', name: 'Névoa Suave', color: '#dce6ee' },
  { id: 'areia', name: 'Areia Quente', color: '#ebe2d5' },
  { id: 'salvia', name: 'Sálvia Claro', color: '#dce6dd' },
  { id: 'pedra', name: 'Pedra Clara', color: '#e2e0dc' },
  { id: 'fendi', name: 'Fendi Claro', color: '#d9d0c4' },
  { id: 'rosado', name: 'Rosa Algodão', color: '#ecd9d6' },
  { id: 'lavanda', name: 'Lavanda Sonho', color: '#e2dcec' },
  { id: 'marinho', name: 'Azul Marinho', color: '#34425e' },
];

export const FLOOR_FINISHES = [
  { id: 'wood-light', name: 'Madeira Clara', type: 'wood', color: '#d6c1a5' },
  { id: 'wood-walnut', name: 'Nogueira', type: 'wood', color: '#9c7858' },
  { id: 'porcelain', name: 'Porcelanato Areia', type: 'tile', color: '#e6e1d8' },
  { id: 'concrete', name: 'Cimento Queimado', type: 'concrete', color: '#c7c9cc' },
];

/** Móveis fiéis feitos no Claude 3D Builds; `tint` é a cor (sem #) da parte que muda com a cor do móvel. */
export const REAL_MODELS = {
  'sofa-capa': { file: 'assets/moveis/sofa-capa.glb', fallback: 'sofa-3', tint: 'aebccd' },
  'rack-nicho': { file: 'assets/moveis/rack-sala.glb', fallback: 'rack', tint: 'efeeeb' },
  'mesa-toalha': { file: 'assets/moveis/mesa-toalha.glb', fallback: 'mesa-centro', tint: 'ece6da' },
  'cadeira-concha': { file: 'assets/moveis/cadeira-concha.glb', fallback: 'cadeira', tint: 'e4decf' },
};

export const FURNITURE_CATALOG = [
  { id: 'sofa-capa', kind: 'sofa-capa', name: 'Sofá com capa e manta', width: 2.2, depth: 0.95, height: 0.9, color: '#aebccd' },
  { id: 'rack-nicho', kind: 'rack-nicho', name: 'Rack branco com nicho', width: 2.0, depth: 0.4, height: 0.4, color: '#efeeeb' },
  { id: 'mesa-toalha', kind: 'mesa-toalha', name: 'Mesa com toalha', width: 1.47, depth: 0.87, height: 0.76, color: '#ece6da' },
  { id: 'cadeira-concha', kind: 'cadeira-concha', name: 'Cadeira concha', width: 0.55, depth: 0.56, height: 0.79, color: '#e4decf' },
  { id: 'sofa-3', kind: 'sofa-3', name: 'Sofá 3 lugares', width: 2.1, depth: 0.9, height: 0.85, color: '#8fa6bc' },
  { id: 'poltrona', kind: 'poltrona', name: 'Poltrona', width: 0.85, depth: 0.85, height: 0.82, color: '#9ab4a0' },
  { id: 'mesa-6', kind: 'mesa-6', name: 'Mesa 6 lugares', width: 1.8, depth: 1.6, height: 0.76, color: '#c4aa8c' },
  { id: 'cama-casal', kind: 'cama-casal', name: 'Cama Casal', width: 1.58, depth: 1.98, height: 0.55, color: '#b5a8c4' },
  { id: 'escrivaninha', kind: 'escrivaninha', name: 'Escrivaninha', width: 1.4, depth: 0.65, height: 0.75, color: '#c8b69d' },
  { id: 'armario', kind: 'armario', name: 'Armário', width: 1.6, depth: 0.6, height: 2.2, color: '#d8dce0' },
  { id: 'mesa-centro', kind: 'mesa-centro', name: 'Mesa de centro', width: 1.1, depth: 0.6, height: 0.38, color: '#bfa68a' },
  { id: 'luminaria', kind: 'luminaria', name: 'Luminária piso', width: 0.4, depth: 0.4, height: 1.65, color: '#e6dfd3' },
  { id: 'tv', kind: 'tv', name: 'TV de parede', width: 1.25, depth: 0.06, height: 0.72, color: '#7f8c9a' },
  { id: 'painel-tv', kind: 'painel-tv', name: 'Painel de TV', width: 1.8, depth: 0.25, height: 1.4, color: '#ccb8a0' },
  { id: 'rack', kind: 'rack', name: 'Rack TV', width: 1.6, depth: 0.42, height: 0.52, color: '#cbb9a6' },
  { id: 'cadeira', kind: 'cadeira', name: 'Cadeira', width: 0.46, depth: 0.5, height: 0.84, color: '#9ab0bf' },
  { id: 'banqueta', kind: 'banqueta', name: 'Banqueta alta', width: 0.4, depth: 0.4, height: 0.74, color: '#c9a9a6' },
  { id: 'cama-solteiro', kind: 'cama-solteiro', name: 'Cama Solteiro', width: 0.9, depth: 1.9, height: 0.5, color: '#a8b8c8' },
  { id: 'criado', kind: 'criado', name: 'Criado-mudo', width: 0.48, depth: 0.4, height: 0.52, color: '#d4c6b5' },
  { id: 'guarda-roupa', kind: 'guarda-roupa', name: 'Guarda-roupa', width: 1.8, depth: 0.58, height: 2.2, color: '#cfd5dc' },
  { id: 'comoda', kind: 'comoda', name: 'Cômoda', width: 0.9, depth: 0.46, height: 0.92, color: '#d8ccd4' },
  { id: 'estante', kind: 'estante', name: 'Estante', width: 0.9, depth: 0.35, height: 1.85, color: '#c7b8a3' },
  { id: 'carrinho', kind: 'carrinho', name: 'Carrinho bar', width: 0.75, depth: 0.42, height: 0.82, color: '#d8c5b4' },
  { id: 'planta', kind: 'planta', name: 'Planta', width: 0.4, depth: 0.4, height: 1.1, color: '#c8a992' },
  { id: 'arvore-natal', kind: 'arvore-natal', name: 'Árvore de Natal', width: 0.9, depth: 0.9, height: 1.8, color: '#ecd174' },
  { id: 'quadro', kind: 'quadro', name: 'Quadro', width: 0.6, depth: 0.03, height: 0.45, color: '#b8a99a' },
  { id: 'espelho', kind: 'espelho', name: 'Espelho', width: 0.6, depth: 0.04, height: 1.2, color: '#c9c4bc' },
  { id: 'tapete', kind: 'tapete', name: 'Tapete', width: 2.0, depth: 1.4, height: 0.01, color: '#d5cdc0' },
  { id: 'cortina', kind: 'cortina', name: 'Cortina', width: 1.6, depth: 0.12, height: 2.5, color: '#e6dfd5' },
  { id: 'ventilador', kind: 'ventilador', name: 'Ventilador', width: 0.42, depth: 0.38, height: 1.25, color: '#cbd3db' },
];

export function snapValue(v, step = 0.1) {
  if (!step || step <= 0) return v;
  return Math.round(v / step) * step;
}

export function snapAngleRad(rad, degStep = 15) {
  const stepRad = (degStep * Math.PI) / 180;
  return Math.round(rad / stepRad) * stepRad;
}

export function distance3D(a, b) {
  if (!a || !b) return 0;
  return Math.hypot(
    Number(b.x) - Number(a.x),
    Number(b.y) - Number(a.y),
    Number(b.z) - Number(a.z)
  );
}

export function polygonArea3D(points) {
  if (!Array.isArray(points) || points.length < 3) return 0;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const curr = points[i];
    const next = points[(i + 1) % n];
    nx += (curr.y - next.y) * (curr.z + next.z);
    ny += (curr.z - next.z) * (curr.x + next.x);
    nz += (curr.x - next.x) * (curr.y + next.y);
  }
  return 0.5 * Math.hypot(nx, ny, nz);
}

export function getOrientedFootprintBox(item) {
  const w = Number(item.width) || 0.5;
  const d = Number(item.depth) || 0.5;
  const h = Number(item.height) || 0.5;
  const rot = Number(item.rotY) || 0;
  const cos = Math.abs(Math.cos(rot));
  const sin = Math.abs(Math.sin(rot));
  const effW = w * cos + d * sin;
  const effD = w * sin + d * cos;
  const x = Number(item.x) || 0;
  const y = Number(item.y) || 0;
  const z = Number(item.z) || 0;
  return {
    minX: x - effW / 2,
    maxX: x + effW / 2,
    minY: y,
    maxY: y + h,
    minZ: z - effD / 2,
    maxZ: z + effD / 2,
    effW,
    effD,
  };
}

export function clampFurnitureToRoom(item, roomBounds) {
  if (!roomBounds) return { ...item };
  const box = getOrientedFootprintBox(item);
  const halfW = box.effW / 2;
  const halfD = box.effD / 2;

  const minCenterX = roomBounds.minX + halfW;
  const maxCenterX = roomBounds.maxX - halfW;
  const minCenterZ = roomBounds.minZ + halfD;
  const maxCenterZ = roomBounds.maxZ - halfD;

  const clampedX =
    minCenterX <= maxCenterX
      ? Math.min(Math.max(item.x, minCenterX), maxCenterX)
      : (roomBounds.minX + roomBounds.maxX) / 2;
  const clampedZ =
    minCenterZ <= maxCenterZ
      ? Math.min(Math.max(item.z, minCenterZ), maxCenterZ)
      : (roomBounds.minZ + roomBounds.maxZ) / 2;

  return { ...item, x: clampedX, z: clampedZ };
}

/** Cadeira encaixada sob a mesa de jantar é uso normal, não batida (vale só com o centro dela fora do tampo). */
export function isTuckedChair(a, b) {
  const chair = [a, b].find((f) => /^cadeira/.test(f.kind || ''));
  const table = [a, b].find((f) => /^mesa-(6|toalha)$/.test(f.kind || ''));
  if (!chair || !table) return false;
  const t = getOrientedFootprintBox(table);
  return chair.x < t.minX || chair.x > t.maxX || chair.z < t.minZ || chair.z > t.maxZ;
}

export function checkCollision(boxA, boxB, margin = 0.005) {
  if (!boxA || !boxB) return false;
  return (
    boxA.minX < boxB.maxX - margin &&
    boxA.maxX > boxB.minX + margin &&
    boxA.minY < boxB.maxY - margin &&
    boxA.maxY > boxB.minY + margin &&
    boxA.minZ < boxB.maxZ - margin &&
    boxA.maxZ > boxB.minZ + margin
  );
}

/**
 * Distância horizontal mínima entre duas caixas AABB no plano XZ (0 se sobrepostas).
 */
function horizontalGap(boxA, boxB) {
  const dx = Math.max(0, boxA.minX - boxB.maxX, boxB.minX - boxA.maxX);
  const dz = Math.max(0, boxA.minZ - boxB.maxZ, boxB.minZ - boxA.maxZ);
  return Math.hypot(dx, dz);
}

/**
 * Checagens automáticas de ergonomia (estilo Floorcery):
 * - Colisões entre móveis
 * - Móvel invadindo o arco de abertura da porta
 * - Passagem estreita (< 0,60 m) entre móveis próximos
 */
export function runErgonomicsChecks(furnitureItems = [], roomBounds = null, doorSwing = null) {
  const findings = [];
  const active = furnitureItems.filter((f) => f.status !== 'demolish');
  const boxes = active.map((f) => ({ item: f, box: getOrientedFootprintBox(f) }));

  // 1. Colisões e passagens estreitas
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (isTuckedChair(a.item, b.item)) continue;
      if (checkCollision(a.box, b.box)) {
        findings.push({
          severity: 'bad',
          title: `Sobreposição: ${a.item.name} e ${b.item.name}`,
          detail: 'Os dois móveis estão ocupando o mesmo espaço.',
          itemId: a.item.id,
        });
      } else {
        const gap = horizontalGap(a.box, b.box);
        if (gap > 0.02 && gap < 0.6) {
          findings.push({
            severity: 'warn',
            title: `Passagem estreita (${(gap * 100).toFixed(0)} cm)`,
            detail: `Entre ${a.item.name} e ${b.item.name}. Recomendado mínimo de 60 cm.`,
            itemId: a.item.id,
          });
        }
      }
    }

    // 2. Arco da porta
    if (doorSwing) {
      const b = boxes[i].box;
      const closestX = Math.max(b.minX, Math.min(doorSwing.x, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(doorSwing.z, b.maxZ));
      const dist = Math.hypot(closestX - doorSwing.x, closestZ - doorSwing.z);
      if (dist < doorSwing.radius) {
        findings.push({
          severity: 'bad',
          title: `Porta bloqueada por ${boxes[i].item.name}`,
          detail: `Invade a área de abertura da porta (${doorSwing.radius.toFixed(2)} m).`,
          itemId: boxes[i].item.id,
        });
      }
    }

    // 3. Limite do cômodo
    if (roomBounds) {
      const b = boxes[i].box;
      if (
        b.minX < roomBounds.minX - 0.01 ||
        b.maxX > roomBounds.maxX + 0.01 ||
        b.minZ < roomBounds.minZ - 0.01 ||
        b.maxZ > roomBounds.maxZ + 0.01
      ) {
        findings.push({
          severity: 'bad',
          title: `${boxes[i].item.name} fora da parede`,
          detail: 'Ajuste a posição para caber no cômodo.',
          itemId: boxes[i].item.id,
        });
      }
    }
  }

  return findings;
}

/**
 * Estimador automático de materiais e resumo de reforma para o cômodo.
 */
export function computeRenovationEstimate(roomMeta = {}, furnitureItems = []) {
  const width = Number(roomMeta.width) || 5.2;
  const depth = Number(roomMeta.depth) || 4.1;
  const height = Number(roomMeta.height) || 2.7;

  const floorAreaM2 = width * depth;
  const perimeterM = 2 * (width + depth);
  // Desconta porta padrão (1.68 m²) e janela padrão (2.34 m²)
  const openingsM2 = 1.68 + 2.34;
  const wallAreaM2 = Math.max(0, perimeterM * height - openingsM2);

  // Piso: +10% de perda, caixas de 2,0 m²
  const floorBoxes = Math.ceil((floorAreaM2 * 1.1) / 2.0);
  // Tinta: 2 demãos, rendimento 10 m²/L
  const paintLiters = Math.ceil((wallAreaM2 * 2) / 10);

  const counts = { keep: 0, demolish: 0, build: 0 };
  for (const f of furnitureItems) {
    if (f.status === 'keep') counts.keep++;
    else if (f.status === 'demolish') counts.demolish++;
    else counts.build++;
  }

  return {
    floorAreaM2: Number(floorAreaM2.toFixed(2)),
    perimeterM: Number(perimeterM.toFixed(2)),
    wallAreaM2: Number(wallAreaM2.toFixed(2)),
    floorBoxes,
    paintLiters,
    counts,
  };
}

/**
 * Modelo de terreno de exemplo para o Sítio (60 × 60 m, encosta suave ~6 m de desnível).
 */
export function sampleTerrainHeight(x, z) {
  const slope = 0.08 * x + 0.05 * z;
  const undulation = 0.9 * Math.sin(x * 0.11) * Math.cos(z * 0.09) + 0.45 * Math.cos((x + z) * 0.07);
  return 3.2 + slope + undulation;
}

/**
 * Calcula volumes de corte, aterro e saldo em m³ para um platô retangular sobre o terreno.
 */
export function computeCutFillVolume(plateau, heightFn = sampleTerrainHeight, step = 1.0) {
  const px = Number(plateau?.x) || 0;
  const pz = Number(plateau?.z) || 0;
  const w = Math.max(2, Number(plateau?.w) || 12);
  const d = Math.max(2, Number(plateau?.d) || 10);
  const elev = Number(plateau?.elevation ?? 3.5);

  let cutM3 = 0;
  let fillM3 = 0;
  let samples = 0;
  let minH = Infinity;
  let maxH = -Infinity;
  const cellArea = step * step;

  for (let dx = -w / 2 + step / 2; dx < w / 2; dx += step) {
    for (let dz = -d / 2 + step / 2; dz < d / 2; dz += step) {
      const h = heightFn(px + dx, pz + dz);
      minH = Math.min(minH, h);
      maxH = Math.max(maxH, h);
      const diff = h - elev;
      if (diff > 0) cutM3 += diff * cellArea;
      else fillM3 += -diff * cellArea;
      samples++;
    }
  }

  const netM3 = cutM3 - fillM3;
  const totalMoved = cutM3 + fillM3;
  const trucks12m3 = Math.ceil(Math.max(cutM3, fillM3) / 12);
  const span = Math.max(w, d);
  const avgSlopePct = samples > 0 ? ((maxH - minH) / span) * 100 : 0;

  return {
    cutM3: Number(cutM3.toFixed(1)),
    fillM3: Number(fillM3.toFixed(1)),
    netM3: Number(netM3.toFixed(1)),
    totalMoved: Number(totalMoved.toFixed(1)),
    trucks12m3,
    avgSlopePct: Number(avgSlopePct.toFixed(1)),
  };
}

export function computeSunPosition(lat, lon, month, hour) {
  const rad = Math.PI / 180;
  const m = Math.min(12, Math.max(1, Number(month) || 6));
  const h = Math.min(24, Math.max(0, Number(hour) || 12));
  const dayOfYear = Math.round((m - 1) * 30.4 + 15);
  const decl = 23.45 * Math.sin(rad * (360 / 365) * (dayOfYear - 81));
  const lstm = -45;
  const solarTime = h + (lon - lstm) / 15;
  const hourAngle = 15 * (solarTime - 12);

  const latR = lat * rad;
  const declR = decl * rad;
  const haR = hourAngle * rad;

  const sinElev =
    Math.sin(latR) * Math.sin(declR) +
    Math.cos(latR) * Math.cos(declR) * Math.cos(haR);
  const elevR = Math.asin(Math.min(1, Math.max(-1, sinElev)));
  const elevDeg = elevR / rad;

  const cosAz =
    (Math.sin(declR) - Math.sin(latR) * sinElev) /
    (Math.cos(latR) * Math.cos(elevR) + 1e-6);
  let azDeg = Math.acos(Math.min(1, Math.max(-1, cosAz))) / rad;
  if (hourAngle > 0) azDeg = 360 - azDeg;

  const azR = azDeg * rad;
  const cosEl = Math.cos(elevR);
  const x = cosEl * Math.sin(azR);
  const y = Math.sin(elevR);
  const z = -cosEl * Math.cos(azR);

  return {
    elevationDeg: Number(elevDeg.toFixed(1)),
    azimuthDeg: Number(azDeg.toFixed(1)),
    isDaylight: elevDeg > 1,
    direction: { x, y, z },
  };
}

export function serializeProject(state) {
  const payload = {
    schema: 'estudio-3d/v1',
    version: '0.10.1',
    savedAt: new Date().toISOString(),
    sceneName: String(state.sceneName || 'Sala Exemplo'),
    city: state.city === 'itajai' ? 'itajai' : 'blumenau',
    sunMonth: Number(state.sunMonth) || 6,
    sunHour: Number(state.sunHour) || 10,
    wallFinish: String(state.wallFinish || 'nevoa'),
    floorFinish: String(state.floorFinish || 'wood-light'),
    measurements: Array.isArray(state.measurements) ? state.measurements : [],
    clipBoxes: Array.isArray(state.clipBoxes) ? state.clipBoxes : [],
    furniture: Array.isArray(state.furniture) ? state.furniture : [],
    bookmarks: Array.isArray(state.bookmarks) ? state.bookmarks : [],
    plateau: state.plateau || { x: 0, z: 0, w: 12, d: 10, elevation: 3.5 },
    plan: state.plan && typeof state.plan === 'object' ? state.plan : null,
    splat: state.splat && typeof state.splat === 'object' ? state.splat : null,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseProject(raw) {
  let data;
  try {
    data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    throw new Error('Arquivo JSON inválido.');
  }
  if (!data || typeof data !== 'object' || data.schema !== 'estudio-3d/v1') {
    throw new Error('Formato não reconhecido (esperado estudio-3d/v1).');
  }
  return {
    sceneName: String(data.sceneName || 'Projeto'),
    city: data.city === 'itajai' ? 'itajai' : 'blumenau',
    sunMonth: Math.min(12, Math.max(1, Number(data.sunMonth) || 6)),
    sunHour: Math.min(20, Math.max(5, Number(data.sunHour) || 10)),
    wallFinish: String(data.wallFinish || 'nevoa'),
    floorFinish: String(data.floorFinish || 'wood-light'),
    measurements: Array.isArray(data.measurements) ? data.measurements : [],
    clipBoxes: Array.isArray(data.clipBoxes) ? data.clipBoxes : [],
    furniture: Array.isArray(data.furniture) ? data.furniture : [],
    bookmarks: Array.isArray(data.bookmarks) ? data.bookmarks : [],
    plateau: data.plateau && typeof data.plateau === 'object'
      ? {
          x: Number(data.plateau.x) || 0,
          z: Number(data.plateau.z) || 0,
          w: Math.max(2, Number(data.plateau.w) || 12),
          d: Math.max(2, Number(data.plateau.d) || 10),
          elevation: Number(data.plateau.elevation ?? 3.5),
        }
      : { x: 0, z: 0, w: 12, d: 10, elevation: 3.5 },
    plan: data.plan && typeof data.plan === 'object' ? data.plan : null,
    splat: data.splat && typeof data.splat === 'object' ? data.splat : null,
  };
}
