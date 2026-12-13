/**
 * Funções geométricas puras, cálculo solar e serialização de projeto para o Estúdio 3D.
 * Todas as medidas são em metros, sistema Y-up (padrão Three.js / glTF / SPZ).
 */

export const CITIES = {
  blumenau: { name: 'Blumenau (Casa)', lat: -26.9194, lon: -49.0661 },
  itajai: { name: 'Itajaí (Sítio)', lat: -26.9078, lon: -48.6619 },
};

export const REFORM_STATUS = {
  keep: { label: 'Manter', color: '#7da1b8', badge: 'ok' },
  demolish: { label: 'Demolir', color: '#c4727e', badge: 'bad' },
  build: { label: 'Construir', color: '#6b9d86', badge: 'warn' },
};

export const FURNITURE_CATALOG = [
  { id: 'sofa-3', name: 'Sofá 3 lugares', width: 2.1, depth: 0.9, height: 0.85, color: '#9ab0c4' },
  { id: 'poltrona', name: 'Poltrona', width: 0.85, depth: 0.85, height: 0.82, color: '#a8b8a0' },
  { id: 'mesa-6', name: 'Mesa 6 lugares', width: 1.8, depth: 0.9, height: 0.76, color: '#c9b49a' },
  { id: 'cama-casal', name: 'Cama Casal', width: 1.58, depth: 1.98, height: 0.55, color: '#b5a8c4' },
  { id: 'escrivaninha', name: 'Escrivaninha', width: 1.4, depth: 0.65, height: 0.75, color: '#c4b8a5' },
  { id: 'armario', name: 'Armário', width: 1.6, depth: 0.6, height: 2.2, color: '#9faab5' },
];

/**
 * Distância euclidiana 3D em metros entre dois pontos { x, y, z }.
 */
export function distance3D(a, b) {
  if (!a || !b) return 0;
  const dx = Number(b.x) - Number(a.x);
  const dy = Number(b.y) - Number(a.y);
  const dz = Number(b.z) - Number(a.z);
  return Math.hypot(dx, dy, dz);
}

/**
 * Área de um polígono 3D em m² usando o método de Newell (funciona em piso, parede ou plano inclinado).
 */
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

/**
 * Calcula AABB no plano horizontal + altura a partir de centro (x, y, z), dimensões e rotação Y (radianos).
 */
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

/**
 * Mantém o centro do móvel dentro dos limites do cômodo (roomBounds: { minX, maxX, minZ, maxZ }).
 */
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

/**
 * Verifica sobreposição AABB entre duas caixas (tolerância de 5 mm para evitar falso positivo em encosto).
 */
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
 * Calcula posição solar aproximada (elevação, azimute e vetor unitário Y-up onde -Z é Norte, +X é Leste).
 * month: 1..12, hour: 0..24 (hora local solar aproximada para BRT UTC-3).
 */
export function computeSunPosition(lat, lon, month, hour) {
  const rad = Math.PI / 180;
  const m = Math.min(12, Math.max(1, Number(month) || 6));
  const h = Math.min(24, Math.max(0, Number(hour) || 12));
  // Dia do ano aproximado (meio do mês)
  const dayOfYear = Math.round((m - 1) * 30.4 + 15);
  // Declinação solar (Cooper)
  const decl = 23.45 * Math.sin(rad * (360 / 365) * (dayOfYear - 81));
  // Correção simples de longitude em relação ao fuso BRT (-45°)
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
  // Y-up: +Y cima, -Z Norte, +X Leste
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

/**
 * Serializa o estado do Estúdio 3D em JSON seguro para localStorage / arquivo local.
 */
export function serializeProject(state) {
  const payload = {
    schema: 'estudio-3d/v1',
    savedAt: new Date().toISOString(),
    sceneName: String(state.sceneName || 'Sala Exemplo'),
    city: state.city === 'itajai' ? 'itajai' : 'blumenau',
    sunMonth: Number(state.sunMonth) || 6,
    sunHour: Number(state.sunHour) || 10,
    measurements: Array.isArray(state.measurements) ? state.measurements : [],
    clipBoxes: Array.isArray(state.clipBoxes) ? state.clipBoxes : [],
    furniture: Array.isArray(state.furniture) ? state.furniture : [],
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Valida e interpreta um JSON de projeto salvo. Lança erro claro se inválido.
 */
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
    measurements: Array.isArray(data.measurements) ? data.measurements : [],
    clipBoxes: Array.isArray(data.clipBoxes) ? data.clipBoxes : [],
    furniture: Array.isArray(data.furniture) ? data.furniture : [],
  };
}
