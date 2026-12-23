/**
 * Acabamento por face de parede e por piso (funções puras, testáveis no Node).
 * Na planta: room.faces = { n|s|w|e: { m, c } } e room.floorSkin = { m, c }.
 * Sem esses campos vale a cor/piso de sempre (room.wall e room.floor).
 */

/** `tile` = tamanho real, em metros, de um quadro da textura (largura, altura). */
export const SURFACE_MATERIALS = [
  { id: 'pintura', name: 'Pintura', tile: [1, 1], colors: ['#f6f4ef', '#dce6ee', '#ebe2d5', '#dce6dd', '#d9d0c4', '#ecd9d6', '#e2dcec', '#34425e'] },
  { id: 'madeira', name: 'Madeira', tile: [1.2, 0.8], colors: ['#d6c1a5', '#e8dcc8', '#b8926a', '#9c7858', '#6e4f37'] },
  { id: 'porcelanato', name: 'Porcelanato', tile: [0.9, 0.9], colors: ['#e6e1d8', '#f2f1ee', '#cfccc6', '#a9a49c', '#6f6d69'] },
  { id: 'azulejo', name: 'Azulejo', tile: [0.45, 0.3], colors: ['#f3f3f0', '#e6eaec', '#e9e2d6', '#dbe4dd', '#c9d3dc'] },
  { id: 'tijolo', name: 'Tijolo', tile: [0.48, 0.32], colors: ['#b5633f', '#c98a64', '#8f4a31', '#d9d3c8', '#6b6560'] },
  { id: 'ripado', name: 'Ripado', tile: [0.24, 1], colors: ['#b8926a', '#d9c6ad', '#8b6a4a', '#5b4636', '#3f4246'] },
  { id: 'cimento', name: 'Cimento', tile: [1.5, 1.5], colors: ['#c7c9cc', '#d8d4cc', '#a8abaf', '#85888c'] },
  { id: 'lambri', name: 'Lambri (tábuas)', tile: [1.2, 0.96], colors: ['#ece2c6', '#f2efe6', '#a9713f', '#6b3420', '#4a2a1e'] },
  { id: 'diagonal', name: 'Piso em diagonal', tile: [0.64, 0.64], colors: ['#dccdb4', '#e6e1d8', '#c9b79c'] },
  { id: 'pedra', name: 'Pedra', tile: [1, 0.6], colors: ['#8f918f', '#a59b8c', '#6f6d69'] },
];

export const surfaceMaterial = (id) => SURFACE_MATERIALS.find((s) => s.id === id) || null;

export function cleanSurface(s) {
  if (!s || typeof s !== 'object' || !surfaceMaterial(s.m) || !/^#[0-9a-f]{6}$/i.test(s.c || '')) return null;
  return { m: s.m, c: String(s.c).toLowerCase() };
}

/** Forro do cômodo: acabamento e, se `sobe` > 0, telhado de duas águas com a cumeeira ao longo de `eixo`. */
function cleanCeiling(s) {
  const base = cleanSurface(s);
  if (!base) return null;
  const sobe = Math.min(2, Math.max(0, Number(s.sobe) || 0));
  return sobe ? { ...base, sobe, eixo: s.eixo === 'x' ? 'x' : 'z' } : base;
}

/** Campos de acabamento de um cômodo já limpos (vazio quando não há). */
export function surfaceFields(room) {
  const faces = {};
  for (const side of ['n', 's', 'w', 'e']) {
    const s = cleanSurface(room?.faces?.[side]);
    if (s) faces[side] = s;
  }
  const floorSkin = cleanSurface(room?.floorSkin);
  const forro = cleanCeiling(room?.forro);
  return { ...(Object.keys(faces).length ? { faces } : {}), ...(floorSkin ? { floorSkin } : {}), ...(forro ? { forro } : {}) };
}

/** Troca o acabamento de uma face (side 'n'|'s'|'w'|'e') ou do piso (side 'piso'). `null` volta ao original. */
export function setSurface(plan, roomId, side, surface) {
  const next = structuredClone(plan);
  const room = next.rooms.find((r) => r.id === roomId);
  if (!room) return next;
  const s = cleanSurface(surface);
  if (side === 'piso') {
    if (s) room.floorSkin = s;
    else delete room.floorSkin;
  } else if (['n', 's', 'w', 'e'].includes(side)) {
    const faces = { ...room.faces };
    if (s) faces[side] = s;
    else delete faces[side];
    if (Object.keys(faces).length) room.faces = faces;
    else delete room.faces;
  }
  return next;
}
