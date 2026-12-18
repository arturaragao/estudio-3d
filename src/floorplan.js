/**
 * Planta de vários cômodos (funções puras, sem Three.js, testáveis no Node).
 * Convenção: x cresce para o Leste, z cresce para o Sul (Norte = -z), medidas em metros.
 * Cada cômodo é um retângulo {x, z, w, d} (x, z = canto noroeste).
 * Aberturas (porta, janela, vão, porta de vidro) são definidas pelo ponto central (x, z)
 * sobre a linha de uma parede; valem para todos os cômodos que dividem aquela parede.
 */

export const PLAN_SCHEMA = 'estudio-3d/planta-v1';
export const OPENING_KINDS = ['porta', 'janela', 'vao', 'porta-vidro'];
const SIDE_KEYS = ['n', 's', 'w', 'e'];

const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const r3 = (v) => Math.round(v * 1000) / 1000;

/** Arestas do cômodo, com a normal interna (aponta para dentro). */
export function roomEdges(room) {
  const { x, z, w, d } = room;
  return {
    n: { a: { x, z }, b: { x: x + w, z }, axis: 'x', line: z, from: x, to: x + w, normal: { x: 0, z: 1 } },
    s: { a: { x, z: z + d }, b: { x: x + w, z: z + d }, axis: 'x', line: z + d, from: x, to: x + w, normal: { x: 0, z: -1 } },
    w: { a: { x, z }, b: { x, z: z + d }, axis: 'z', line: x, from: z, to: z + d, normal: { x: 1, z: 0 } },
    e: { a: { x: x + w, z }, b: { x: x + w, z: z + d }, axis: 'z', line: x + w, from: z, to: z + d, normal: { x: -1, z: 0 } },
  };
}

export function roomArea(room) {
  return r3(Math.max(0, room.w) * Math.max(0, room.d));
}

export function planArea(plan) {
  return r3((plan.rooms || []).reduce((acc, r) => acc + roomArea(r), 0));
}

export function planBounds(plan) {
  const rooms = plan.rooms || [];
  if (rooms.length === 0) return { minX: -2.5, maxX: 2.5, minY: 0, maxY: plan.height || 2.6, minZ: -2, maxZ: 2 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const r of rooms) {
    minX = Math.min(minX, r.x);
    maxX = Math.max(maxX, r.x + r.w);
    minZ = Math.min(minZ, r.z);
    maxZ = Math.max(maxZ, r.z + r.d);
  }
  return { minX, maxX, minY: 0, maxY: plan.height || 2.6, minZ, maxZ };
}

/**
 * Aberturas que caem sobre um lado do cômodo, em coordenada local (0 = início da aresta).
 * Uma abertura vale para a parede se o centro estiver sobre a linha (tolerância) e dentro da aresta.
 */
export function openingsOnSide(plan, room, side, tol = 0.08) {
  const edge = roomEdges(room)[side];
  const out = [];
  for (const op of plan.openings || []) {
    const along = edge.axis === 'x' ? op.x : op.z;
    const across = edge.axis === 'x' ? op.z : op.x;
    if (Math.abs(across - edge.line) > tol) continue;
    if (along < edge.from - tol || along > edge.to + tol) continue;
    const half = op.width / 2;
    const start = Math.max(0, along - half - edge.from);
    const end = Math.min(edge.to - edge.from, along + half - edge.from);
    if (end - start < 0.02) continue;
    out.push({ start: r3(start), end: r3(end), opening: op });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Subtrai os vãos [start, end] do intervalo [0, len] e devolve os trechos cheios de parede. */
export function wallSpans(len, gaps) {
  const spans = [];
  let cursor = 0;
  const sorted = [...gaps].sort((a, b) => a.start - b.start);
  for (const g of sorted) {
    if (g.start > cursor + 0.005) spans.push({ start: r3(cursor), end: r3(Math.min(g.start, len)) });
    cursor = Math.max(cursor, g.end);
  }
  if (cursor < len - 0.005) spans.push({ start: r3(cursor), end: r3(len) });
  return spans;
}

/**
 * Peças de parede de um lado: trechos cheios + peitoril/verga das aberturas.
 * Cada peça: {start, end, y0, y1} em coordenada local da aresta.
 */
export function wallPieces(plan, room, side) {
  const H = plan.height;
  const len = roomEdges(room)[side].to - roomEdges(room)[side].from;
  const gaps = openingsOnSide(plan, room, side);
  const pieces = wallSpans(len, gaps).map((s) => ({ ...s, y0: 0, y1: H }));
  for (const g of gaps) {
    const op = g.opening;
    const sill = op.kind === 'janela' ? num(op.sill, 1.0) : 0;
    const top = Math.min(H, sill + num(op.height, op.kind === 'janela' ? 1.2 : 2.1));
    if (sill > 0.01) pieces.push({ start: g.start, end: g.end, y0: 0, y1: r3(sill) });
    if (top < H - 0.01) pieces.push({ start: g.start, end: g.end, y0: r3(top), y1: H });
  }
  return pieces;
}

/** Cômodos vizinhos (dividem um trecho de parede com mais de 0,3 m). */
export function adjacentRooms(plan, roomId, tol = 0.05) {
  const rooms = plan.rooms || [];
  const room = rooms.find((r) => r.id === roomId);
  if (!room) return [];
  const mine = roomEdges(room);
  const result = [];
  for (const other of rooms) {
    if (other.id === room.id) continue;
    const theirs = roomEdges(other);
    const pairs = [['n', 's'], ['s', 'n'], ['w', 'e'], ['e', 'w']];
    for (const [a, b] of pairs) {
      if (Math.abs(mine[a].line - theirs[b].line) > tol) continue;
      const overlap = Math.min(mine[a].to, theirs[b].to) - Math.max(mine[a].from, theirs[b].from);
      if (overlap > 0.3) {
        result.push(other.id);
        break;
      }
    }
  }
  return result;
}

/** Cômodos que se sobrepõem (erro de digitação de medida). */
export function findOverlaps(plan, tol = 0.02) {
  const rooms = plan.rooms || [];
  const out = [];
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      const a = rooms[i];
      const b = rooms[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oz = Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z);
      if (ox > tol && oz > tol) out.push([a.id, b.id]);
    }
  }
  return out;
}

/** Ponto livre para um cômodo novo: encosta a leste do conjunto. */
export function suggestNewRoom(plan, w = 3, d = 3) {
  const b = planBounds(plan);
  const hasRooms = (plan.rooms || []).length > 0;
  return { x: r3(hasRooms ? b.maxX : 0), z: r3(hasRooms ? b.minZ : 0), w, d };
}

/** Valida e limpa uma planta vinda de arquivo/localStorage. */
export function sanitizePlan(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Planta inválida.');
  const rooms = Array.isArray(raw.rooms) ? raw.rooms : [];
  if (rooms.length === 0) throw new Error('A planta não tem cômodos.');
  const ids = new Set();
  const clean = {
    schema: PLAN_SCHEMA,
    id: String(raw.id || 'planta'),
    name: String(raw.name || 'Planta'),
    note: String(raw.note || ''),
    height: Math.min(4, Math.max(2.2, num(raw.height, 2.6))),
    wallT: Math.min(0.3, Math.max(0.06, num(raw.wallT, 0.14))),
    spawn: raw.spawn && typeof raw.spawn === 'object' ? { x: num(raw.spawn.x), z: num(raw.spawn.z) } : null,
    rooms: rooms.slice(0, 40).map((r, i) => {
      let id = String(r.id || `c${i + 1}`).replace(/[^a-z0-9-]/gi, '').slice(0, 40) || `c${i + 1}`;
      while (ids.has(id)) id = `${id}-${i}`;
      ids.add(id);
      return {
        id,
        name: String(r.name || `Cômodo ${i + 1}`).slice(0, 40),
        x: r3(num(r.x)),
        z: r3(num(r.z)),
        w: r3(Math.min(30, Math.max(0.6, num(r.w, 3)))),
        d: r3(Math.min(30, Math.max(0.6, num(r.d, 3)))),
        wall: String(r.wall || 'neve'),
        floor: String(r.floor || 'wood-light'),
      };
    }),
    openings: (Array.isArray(raw.openings) ? raw.openings : []).slice(0, 120)
      .filter((o) => OPENING_KINDS.includes(o.kind))
      .map((o, i) => ({
        id: String(o.id || `a${i + 1}`).slice(0, 40),
        kind: o.kind,
        x: r3(num(o.x)),
        z: r3(num(o.z)),
        width: r3(Math.min(8, Math.max(0.3, num(o.width, 0.8)))),
        height: r3(Math.min(3.5, Math.max(0.3, num(o.height, o.kind === 'janela' ? 1.2 : 2.1)))),
        sill: r3(Math.max(0, num(o.sill, o.kind === 'janela' ? 1.0 : 0))),
        hinge: o.hinge === 'end' ? 'end' : 'start',
      })),
    fixtures: (Array.isArray(raw.fixtures) ? raw.fixtures : []).slice(0, 80).map((f, i) => ({
      id: String(f.id || `f${i + 1}`).slice(0, 40),
      kind: String(f.kind || 'bloco'),
      name: String(f.name || 'Bloco fixo').slice(0, 40),
      x: r3(num(f.x)),
      z: r3(num(f.z)),
      w: r3(Math.max(0.05, num(f.w, 0.6))),
      d: r3(Math.max(0.05, num(f.d, 0.6))),
      h: r3(Math.max(0.02, num(f.h, 0.9))),
      y: r3(Math.max(0, num(f.y, 0))),
      color: /^#[0-9a-f]{6}$/i.test(f.color || '') ? f.color : '#c9c2b8',
    })),
  };
  return clean;
}

/** Atualiza as medidas de um cômodo e desloca junto as aberturas que estavam nas paredes leste/sul dele. */
export function resizeRoom(plan, roomId, nextW, nextD) {
  const next = structuredClone(plan);
  const room = next.rooms.find((r) => r.id === roomId);
  if (!room) return next;
  const w = r3(Math.min(30, Math.max(0.6, num(nextW, room.w))));
  const d = r3(Math.min(30, Math.max(0.6, num(nextD, room.d))));
  const dx = w - room.w;
  const dz = d - room.d;
  const edges = roomEdges(room);
  for (const op of next.openings) {
    if (dx && Math.abs(op.x - edges.e.line) < 0.08 && op.z >= edges.e.from - 0.08 && op.z <= edges.e.to + 0.08) op.x = r3(op.x + dx);
    if (dz && Math.abs(op.z - edges.s.line) < 0.08 && op.x >= edges.s.from - 0.08 && op.x <= edges.s.to + 0.08) op.z = r3(op.z + dz);
  }
  room.w = w;
  room.d = d;
  return next;
}

export { SIDE_KEYS };
