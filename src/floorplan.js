/**
 * Planta de vários cômodos (funções puras, sem Three.js, testáveis no Node).
 * Convenção: x cresce para o Leste, z cresce para o Sul (Norte = -z), medidas em metros.
 * Cada cômodo é um retângulo {x, z, w, d} (x, z = canto noroeste).
 * Aberturas (porta, janela, vão, porta de vidro) são definidas pelo ponto central (x, z)
 * sobre a linha de uma parede; valem para todos os cômodos que dividem aquela parede.
 */

import { surfaceFields } from './surfaces.js?v=0.22.1';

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

/** Andar de um cômodo/abertura/peça: 0 = térreo (padrão), 1 = superior. */
export const andarDe = (o) => (Number(o?.andar) === 1 ? 1 : 0);

/** Altura do piso de um andar: o superior fica em cima do pé-direito + laje. */
export function floorY(plan, andar) {
  return andar === 1 ? r3(num(plan.height, 2.6) + num(plan.laje, 0.12)) : 0;
}

/**
 * Separa a planta em uma planta por andar (só os cômodos, aberturas, luzes e peças daquele andar),
 * com a altura do piso. Planta térrea devolve um item só.
 */
export function splitFloors(plan) {
  const andares = [...new Set((plan.rooms || []).map(andarDe))].sort();
  return andares.map((andar) => {
    const so = (list) => (list || []).filter((o) => andarDe(o) === andar);
    return {
      andar,
      y: floorY(plan, andar),
      plan: { ...plan, rooms: so(plan.rooms), openings: so(plan.openings), lights: so(plan.lights), fixtures: so(plan.fixtures) },
    };
  });
}

/**
 * Escada reta simples ocupando o retângulo do cômodo: degraus de ~18 cm de espelho e até 28 cm de piso,
 * subindo pelo lado mais comprido, do norte/oeste para o sul/leste. Cada degrau é um bloco cheio até o chão.
 */
export function stairSteps(room, rise, riser = 0.18, tread = 0.28) {
  const n = Math.max(1, Math.ceil(rise / riser));
  const h = rise / n;
  const alongX = room.w >= room.d;
  const len = alongX ? room.w : room.d;
  const t = Math.min(tread, len / n);
  const inset = 0.07;
  const width = Math.max(0.4, (alongX ? room.d : room.w) - 2 * inset);
  const steps = [];
  for (let i = 0; i < n; i++) {
    steps.push(alongX
      ? { x: r3(room.x + i * t), z: r3(room.z + inset), w: r3(t), d: r3(width), y: 0, h: r3((i + 1) * h) }
      : { x: r3(room.x + inset), z: r3(room.z + i * t), w: r3(width), d: r3(t), y: 0, h: r3((i + 1) * h) });
  }
  return steps;
}

/** Degraus da escada do cômodo: os explícitos (room.degraus) ou os retos. Num grupo com degraus explícitos, só eles. */
export function degrausDe(plan, room, rise = plan.height + (plan.laje ?? 0.12)) {
  if (room.degraus) return room.degraus.map((d) => ({ ...d, y: 0 }));
  if (room.grupo && (plan.rooms || []).some((o) => o.degraus && o.grupo === room.grupo && andarDe(o) === andarDe(room))) return [];
  return stairSteps(room, rise);
}

export function roomArea(room) {
  return r3(Math.max(0, room.w) * Math.max(0, room.d));
}

export function planArea(plan) {
  return r3((plan.rooms || []).reduce((acc, r) => acc + roomArea(r), 0));
}

/** Ponto mais alto de um telhado de quatro águas (a altura é a menor entre as águas presentes). */
function cumeDeQuatroAguas({ w, d, aguas }) {
  const par = (a, b, vao) => {
    if (a && b) {
      const i = a.inclinacao + b.inclinacao;
      const s = i ? Math.min(vao, Math.max(0, (b.base - a.base + b.inclinacao * vao) / i)) : 0;
      return Math.min(a.base + a.inclinacao * s, b.base + b.inclinacao * (vao - s));
    }
    const u = a || b;
    return u ? u.base + u.inclinacao * vao : Infinity;
  };
  return Math.min(par(aguas.w, aguas.e, w), par(aguas.n, aguas.s, d));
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
  const top = rooms.some((r) => andarDe(r) === 1) ? floorY(plan, 1) : 0;
  const cumes = (plan.telhados || []).map((t) => (t.tipo === 'quatro-aguas' ? cumeDeQuatroAguas(t)
    : t.base + (t.tipo === 'uma-agua' ? 0 : (t.inclinacao * (t.eixo === 'z' ? t.w : t.d)) / 2)));
  return { minX, maxX, minY: 0, maxY: Math.max(top + (plan.height || 2.6), ...cumes), minZ, maxZ };
}

/**
 * Aberturas que caem sobre um lado do cômodo, em coordenada local (0 = início da aresta).
 * Uma abertura vale para a parede se o centro estiver sobre a linha (tolerância) e dentro da aresta.
 */
export function openingsOnSide(plan, room, side, tol = 0.08) {
  const edge = roomEdges(room)[side];
  const out = [];
  for (const op of plan.openings || []) {
    if (andarDe(op) !== andarDe(room)) continue;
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
 * Trechos de um lado sem parede: vizinho do mesmo `grupo` e andar e, com fachada, a mureta de um cômodo
 * externo encostada na casa. Coordenada local da aresta, com o cômodo vizinho.
 */
export function vaosSemParede(plan, room, side) {
  const e = roomEdges(room)[side];
  const oposto = { n: 's', s: 'n', w: 'e', e: 'w' }[side];
  const out = [];
  for (const o of plan.rooms || []) {
    if (o === room || o.id === room.id || andarDe(o) !== andarDe(room)) continue;
    const grupo = room.grupo && o.grupo === room.grupo;
    if (!grupo && !(plan.fachada && room.externo && !o.externo)) continue;
    const v = roomEdges(o)[oposto];
    if (Math.abs(v.line - e.line) > 0.05) continue;
    const start = Math.max(0, v.from - e.from);
    const end = Math.min(e.to - e.from, v.to - e.from);
    if (end - start > 0.02) out.push({ start: r3(start), end: r3(end), vizinho: o });
  }
  return out;
}

/**
 * Peças de parede de um lado: trechos cheios + peitoril/verga das aberturas.
 * Cada peça: {start, end, y0, y1} em coordenada local da aresta.
 */
export function wallPieces(plan, room, side) {
  if (room.externo && room.mureta === false) return [];
  const H = plan.height;
  const len = roomEdges(room)[side].to - roomEdges(room)[side].from;
  // Janela toda acima de H (empena de teto alto) não abre a parede de baixo: o furo é só no trecho alto da casca.
  const gaps = openingsOnSide(plan, room, side)
    .filter(({ opening: o }) => !(room.teto === 'telhado' && o.kind === 'janela' && num(o.sill, 1.0) >= H - 0.01));
  const abertos = vaosSemParede(plan, room, side);
  const pieces = wallSpans(len, [...gaps, ...abertos]).map((s) => ({ ...s, y0: 0, y1: H }));
  for (const g of gaps) {
    const op = g.opening;
    if (abertos.some((v) => (g.start + g.end) / 2 > v.start && (g.start + g.end) / 2 < v.end)) continue;
    const sill = op.kind === 'janela' ? num(op.sill, 1.0) : op.kind === 'vao' ? num(op.sill, 0) : 0; // vão pode ter peitoril
    const top = Math.min(H, sill + num(op.height, op.kind === 'janela' ? 1.2 : 2.1));
    // Com teto de telhado a janela pode ficar acima do pé-direito: o peitoril para em H.
    if (sill > 0.01) pieces.push({ start: g.start, end: g.end, y0: 0, y1: r3(room.teto === 'telhado' ? Math.min(sill, H) : sill) });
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
    if (other.id === room.id || andarDe(other) !== andarDe(room)) continue;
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
      if (andarDe(a) !== andarDe(b)) continue;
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

const andarSe = (o) => (andarDe(o) ? { andar: 1 } : {});

const entre = (v, min, max, padrao) => r3(Math.min(max, Math.max(min, num(v, padrao))));
const hex = (v) => /^#[0-9a-f]{6}$/i.test(v || '');
const cleanDegrau = (d) => ({ x: r3(num(d?.x)), z: r3(num(d?.z)), w: entre(d?.w, 0.05, 10, 0.27), d: entre(d?.d, 0.05, 10, 1), h: entre(d?.h, 0.02, 8, 0.18) });

/** Telhado de quatro águas: cada lado com água tem a sua base e inclinação; sem água, empena (com frontão opcional). */
function cleanQuatroAguas(t, i) {
  const lados = SIDE_KEYS.filter((k) => t.aguas[k] && typeof t.aguas[k] === 'object');
  return {
    id: String(t.id || `t${i + 1}`).slice(0, 40),
    nome: String(t.nome || `Telhado ${i + 1}`).slice(0, 40),
    x: r3(num(t.x)),
    z: r3(num(t.z)),
    w: entre(t.w, 0.5, 40, 4),
    d: entre(t.d, 0.5, 40, 4),
    beiral: Object.fromEntries(SIDE_KEYS.map((k) => [k, entre(t.beiral?.[k], 0, 2, 0)])),
    material: t.material === 'metal' ? 'metal' : 'shingle',
    tipo: 'quatro-aguas',
    aguas: Object.fromEntries(lados.map((k) => [k, { base: entre(t.aguas[k].base, 0, 20, 2.8), inclinacao: entre(t.aguas[k].inclinacao, 0, 3, 0.4) }])),
    frontao: Object.fromEntries(SIDE_KEYS.map((k) => [k, !lados.includes(k) && ['madeira', 'aberto'].includes(t.frontao?.[k]) ? t.frontao[k] : null])),
  };
}

/** Telhados, claraboias, fachada e esquadria: só entram na planta quando vierem nela. */
function cleanCasca(raw) {
  const out = {};
  const temAgua = (t) => SIDE_KEYS.some((k) => t.aguas?.[k] && typeof t.aguas[k] === 'object');
  const telhados = (Array.isArray(raw.telhados) ? raw.telhados : []).slice(0, 12).filter((t) => t && typeof t === 'object' && (t.tipo !== 'quatro-aguas' || temAgua(t))).map((t, i) => (t.tipo === 'quatro-aguas' ? cleanQuatroAguas(t, i) : {
    id: String(t.id || `t${i + 1}`).slice(0, 40),
    nome: String(t.nome || `Telhado ${i + 1}`).slice(0, 40),
    x: r3(num(t.x)),
    z: r3(num(t.z)),
    w: entre(t.w, 0.5, 40, 4),
    d: entre(t.d, 0.5, 40, 4),
    eixo: t.eixo === 'z' ? 'z' : 'x',
    base: entre(t.base, 0, 20, 2.8),
    inclinacao: entre(t.inclinacao, 0, 3, 0.4),
    beiral: Object.fromEntries(SIDE_KEYS.map((k) => [k, entre(t.beiral?.[k], 0, 2, 0)])),
    material: t.material === 'metal' ? 'metal' : 'shingle',
    tipo: t.tipo === 'uma-agua' ? 'uma-agua' : 'duas-aguas',
    ...(t.tipo === 'uma-agua' ? { cai: SIDE_KEYS.includes(t.cai) ? t.cai : 's' } : {}),
    frontao: Object.fromEntries(['inicio', 'fim'].map((k) => [k, ['madeira', 'aberto'].includes(t.frontao?.[k]) ? t.frontao[k] : null])),
  }));
  if (telhados.length) out.telhados = telhados;
  const claraboias = (Array.isArray(raw.claraboias) ? raw.claraboias : []).slice(0, 24)
    .filter((c) => c && SIDE_KEYS.includes(c.lado) && telhados.some((t) => t.id === String(c.telhado) && (!t.aguas || t.aguas[c.lado])))
    .map((c) => ({ telhado: String(c.telhado), lado: c.lado, pos: r3(num(c.pos)), altura: entre(c.altura, 0, 10, 1), largura: entre(c.largura, 0.2, 3, 0.8), comprimento: entre(c.comprimento, 0.2, 4, 1.2) }));
  if (claraboias.length) out.claraboias = claraboias;
  const pele = (p) => (p && hex(p.c) && /^[a-z-]{1,20}$/.test(p.m || '') ? { m: p.m, c: p.c.toLowerCase() } : null);
  const base = pele(raw.fachada?.base);
  const parede = pele(raw.fachada?.parede);
  if (base || parede) {
    out.fachada = { ...(base ? { base: { ...base, altura: entre(raw.fachada.base.altura, 0, 3, 1) } } : {}), ...(parede ? { parede } : {}) };
  }
  if (hex(raw.esquadria)) out.esquadria = raw.esquadria.toLowerCase();
  return out;
}

/** Limpa um cômodo; ids guarda os já usados (não repete). */
export function cleanRoom(r, i, ids = new Set()) {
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
    ...(r.externo ? { externo: true } : {}),
    ...andarSe(r),
    ...(r.escada ? { escada: true } : {}),
    ...surfaceFields(r),
    ...(r.teto === 'telhado' ? { teto: 'telhado' } : {}),
    ...(r.grupo ? { grupo: String(r.grupo).slice(0, 40) } : {}),
    ...(Array.isArray(r.degraus) && r.degraus.length ? { degraus: r.degraus.slice(0, 40).map(cleanDegrau) } : {}),
    ...(r.mureta === false ? { mureta: false } : {}),
    ...(r.guarda === 'metal' ? { guarda: 'metal' } : {}),
  };
}

/**
 * Onde o Passeio começa: { eye, look }. Vale o ponto da planta se cair dentro de um cômodo;
 * senão parte de dentro do maior cômodo (de preferência coberto), olhando pelo lado comprido.
 */
export function walkStart(rooms, spawn = null) {
  const dentro = (r) => spawn && spawn.x > r.x + 0.1 && spawn.x < r.x + r.w - 0.1 && spawn.z > r.z + 0.1 && spawn.z < r.z + r.d - 0.1;
  if (rooms.some(dentro)) return { eye: { x: spawn.x, z: spawn.z }, look: spawn.olhar || { x: spawn.x, z: r3(spawn.z - 1.3) } };
  const cobertos = rooms.filter((r) => !r.externo && !r.escada);
  const maior = (cobertos.length ? cobertos : rooms).reduce((a, r) => (!a || r.w * r.d > a.w * a.d ? r : a), null);
  if (!maior) return null;
  const cx = r3(maior.x + maior.w / 2);
  const cz = r3(maior.z + maior.d / 2);
  const passo = Math.min(1.3, Math.max(0.3, Math.max(maior.w, maior.d) - 0.6)) / 2;
  return maior.w > maior.d
    ? { eye: { x: r3(cx + passo), z: cz }, look: { x: r3(cx - passo), z: cz } }
    : { eye: { x: cx, z: r3(cz + passo) }, look: { x: cx, z: r3(cz - passo) } };
}

const ALTERA_CAMPOS = ['name', 'x', 'z', 'w', 'd', 'wall', 'floor', 'andar', 'externo', 'escada'];

/** Cenários de ampliação: o que cada um adiciona, remove e altera sobre a planta atual. */
export function sanitizeScenarios(list, baseIds = new Set()) {
  if (!Array.isArray(list)) return [];
  const vistos = new Set();
  return list.slice(0, 12).filter((c) => c && typeof c === 'object').map((c, i) => {
    let id = String(c.id || `cenario-${i + 1}`).replace(/[^a-z0-9-]/gi, '').slice(0, 40) || `cenario-${i + 1}`;
    while (vistos.has(id)) id = `${id}-${i}`;
    vistos.add(id);
    const ids = new Set(baseIds);
    const adiciona = (Array.isArray(c.adiciona) ? c.adiciona : []).slice(0, 30).map((r, j) => cleanRoom(r, j, ids));
    const remove = (Array.isArray(c.remove) ? c.remove : []).slice(0, 40).map((x) => String(x).slice(0, 40));
    const altera = (Array.isArray(c.altera) ? c.altera : []).slice(0, 40)
      .filter((a) => a && typeof a === 'object' && a.id)
      .map((a) => {
        const out = { id: String(a.id).slice(0, 40) };
        for (const k of ALTERA_CAMPOS) if (k in a) out[k] = ['name', 'wall', 'floor'].includes(k) ? String(a[k]).slice(0, 40) : ['externo', 'escada'].includes(k) ? Boolean(a[k]) : k === 'andar' ? andarDe(a) : r3(num(a[k]));
        return out;
      });
    return {
      id,
      nome: String(c.nome || `Cenário ${i + 1}`).slice(0, 60),
      descricao: String(c.descricao || '').slice(0, 400),
      adiciona,
      remove,
      altera,
    };
  });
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
    laje: r3(Math.min(0.4, Math.max(0.06, num(raw.laje, 0.12)))),
    wallT: Math.min(0.3, Math.max(0.06, num(raw.wallT, 0.14))),
    spawn: raw.spawn && typeof raw.spawn === 'object' ? { x: num(raw.spawn.x), z: num(raw.spawn.z), ...(raw.spawn.olhar ? { olhar: { x: num(raw.spawn.olhar.x), z: num(raw.spawn.olhar.z) } } : {}) } : null,
    rooms: rooms.slice(0, 40).map((r, i) => cleanRoom(r, i, ids)),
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
        into: o.into ? String(o.into).slice(0, 40) : null,
        ...(o.fechada ? { fechada: true } : {}),
        ...(['start', 'end'].includes(o.aberta) ? { aberta: o.aberta } : {}), // porta de vidro: lado que fica livre
        ...(/^#[0-9a-f]{6}$/i.test(o.cor || '') ? { cor: o.cor } : {}), // cor da moldura ou da folha
        ...(Array.isArray(o.grade) ? { grade: [0, 1].map((i) => Math.min(8, Math.max(1, Math.round(num(o.grade[i], 1))))) } : {}), // vidro em quadrinhos [colunas, linhas]
        ...andarSe(o),
      })),
    lights: (Array.isArray(raw.lights) ? raw.lights : []).slice(0, 30)
      .filter((l) => ['plafon', 'pendente', 'trilho'].includes(l.kind))
      .map((l) => ({
        kind: l.kind,
        x: r3(num(l.x)),
        z: r3(num(l.z)),
        len: r3(Math.min(6, Math.max(0.5, num(l.len, 2)))),
        axis: l.axis === 'z' ? 'z' : 'x',
        drop: r3(Math.min(1.5, Math.max(0.2, num(l.drop, 0.85)))),
        ...(num(l.spots) > 0 ? { spots: Math.min(12, Math.round(num(l.spots))) } : {}),
        ...(l.mira ? { mira: { x: r3(num(l.mira.x)), z: r3(num(l.mira.z)) } } : {}),
        ...(l.canopla ? { canopla: { x: r3(num(l.canopla.x)), z: r3(num(l.canopla.z)) } } : {}),
        room: l.room ? String(l.room).slice(0, 40) : null,
        ...andarSe(l),
      })),
    fixtures: (Array.isArray(raw.fixtures) ? raw.fixtures : []).slice(0, 80).map((f, i) => ({
      id: String(f.id || `f${i + 1}`).slice(0, 40),
      kind: String(f.kind || 'bloco'),
      name: String(f.name || 'Bloco fixo').slice(0, 40),
      x: r3(num(f.x)),
      z: r3(num(f.z)),
      w: r3(Math.max(0.005, num(f.w, 0.6))),
      d: r3(Math.max(0.005, num(f.d, 0.6))),
      h: r3(Math.max(0.02, num(f.h, 0.9))),
      y: r3(Math.max(0, num(f.y, 0))),
      color: /^#[0-9a-f]{6}$/i.test(f.color || '') ? f.color : '#c9c2b8',
      ...andarSe(f),
      ...(f.kind === 'pilar-madeira' && f.soco === false ? { soco: false } : {}),
    })),
    ...cleanCasca(raw),
  };
  if (num(raw.rev) > 0) clean.rev = num(raw.rev); // revisão do preset já aplicada
  if (['moveis', 'planta'].includes(raw.salaPendente)) clean.salaPendente = raw.salaPendente; // sala nova oferecida, ainda não aceita
  if (raw.foco) clean.foco = { x: r3(num(raw.foco.x)), z: r3(num(raw.foco.z)) }; // centro da vista inicial
  if (num(raw.giroSol)) clean.giroSol = ((num(raw.giroSol) % 360) + 360) % 360;
  const cenarios = sanitizeScenarios(raw.cenarios, ids);
  if (cenarios.length) clean.cenarios = cenarios;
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

/** Aberturas que caem em alguma parede do cômodo, com o lado. */
export function openingsOfRoom(plan, roomId) {
  const room = (plan.rooms || []).find((r) => r.id === roomId);
  if (!room) return [];
  const out = [];
  for (const side of SIDE_KEYS) {
    for (const g of openingsOnSide(plan, room, side)) out.push({ side, opening: g.opening });
  }
  return out;
}

function onOtherRoomEdge(plan, roomId, op, tol = 0.08) {
  const dono = (plan.rooms || []).find((r) => r.id === roomId);
  return (plan.rooms || []).some((r) => r.id !== roomId && andarDe(r) === andarDe(dono) && SIDE_KEYS.some((side) => {
    const e = roomEdges(r)[side];
    const along = e.axis === 'x' ? op.x : op.z;
    const across = e.axis === 'x' ? op.z : op.x;
    return Math.abs(across - e.line) <= tol && along >= e.from - tol && along <= e.to + tol;
  }));
}

/**
 * Troca o retângulo de um cômodo (mover ou redimensionar).
 * Aberturas só desse cômodo acompanham a parede; peças fixas de dentro acompanham o movimento.
 */
export function setRoomRect(plan, roomId, rect) {
  const next = structuredClone(plan);
  const room = next.rooms.find((r) => r.id === roomId);
  if (!room) return next;
  const old = { ...room };
  const nr = {
    x: r3(num(rect.x, old.x)),
    z: r3(num(rect.z, old.z)),
    w: r3(Math.min(30, Math.max(0.6, num(rect.w, old.w)))),
    d: r3(Math.min(30, Math.max(0.6, num(rect.d, old.d)))),
  };
  const oe = roomEdges(old);
  const ne = roomEdges({ ...old, ...nr });
  const moved = nr.w === old.w && nr.d === old.d;
  for (const op of next.openings) {
    if (andarDe(op) !== andarDe(old) || onOtherRoomEdge(plan, roomId, op)) continue;
    for (const side of SIDE_KEYS) {
      const e = oe[side];
      const along = e.axis === 'x' ? op.x : op.z;
      const across = e.axis === 'x' ? op.z : op.x;
      if (Math.abs(across - e.line) > 0.08 || along < e.from - 0.08 || along > e.to + 0.08) continue;
      const n2 = ne[side];
      const t = (along - e.from) / Math.max(0.01, e.to - e.from);
      const half = op.width / 2;
      const nextAlong = moved
        ? along + (n2.from - e.from)
        : Math.min(n2.to - half, Math.max(n2.from + half, n2.from + t * (n2.to - n2.from)));
      if (e.axis === 'x') {
        op.z = r3(n2.line);
        op.x = r3(nextAlong);
      } else {
        op.x = r3(n2.line);
        op.z = r3(nextAlong);
      }
      break;
    }
  }
  if (moved) {
    const dx = nr.x - old.x;
    const dz = nr.z - old.z;
    for (const l of next.lights || []) {
      if (andarDe(l) === andarDe(old) && l.x > old.x && l.x < old.x + old.w && l.z > old.z && l.z < old.z + old.d) {
        l.x = r3(l.x + dx);
        l.z = r3(l.z + dz);
      }
    }
    for (const f of next.fixtures || []) {
      const cx = f.x + f.w / 2;
      const cz = f.z + f.d / 2;
      if (andarDe(f) === andarDe(old) && cx > old.x && cx < old.x + old.w && cz > old.z && cz < old.z + old.d) {
        f.x = r3(f.x + dx);
        f.z = r3(f.z + dz);
      }
    }
  }
  if (moved && room.degraus) room.degraus = room.degraus.map((d) => ({ ...d, x: r3(d.x + nr.x - old.x), z: r3(d.z + nr.z - old.z) }));
  Object.assign(room, nr);
  return next;
}

/** Arredonda para 5 cm e encosta nas paredes dos outros cômodos que estiverem a menos de 12 cm. */
export function snapRect(plan, roomId, rect, step = 0.05, tol = 0.12) {
  const xs = [];
  const zs = [];
  const dono = (plan.rooms || []).find((r) => r.id === roomId);
  for (const r of plan.rooms || []) {
    if (r.id === roomId || andarDe(r) !== andarDe(dono)) continue;
    xs.push(r.x, r.x + r.w);
    zs.push(r.z, r.z + r.d);
  }
  const near = (v, list) => {
    let best = null;
    for (const c of list) if (Math.abs(c - v) <= tol && (best === null || Math.abs(c - v) < Math.abs(best - v))) best = c;
    return best;
  };
  const q = (v) => Math.round(v / step) * step;
  let { x, z, w, d } = rect;
  let x2 = x + w;
  let z2 = z + d;
  const sx = near(x, xs);
  const sx2 = near(x2, xs);
  const sz = near(z, zs);
  const sz2 = near(z2, zs);
  if (rect.mode === 'move') {
    if (sx !== null) x = sx;
    else if (sx2 !== null) x = sx2 - w;
    else x = q(x);
    if (sz !== null) z = sz;
    else if (sz2 !== null) z = sz2 - d;
    else z = q(z);
    return { x: r3(x), z: r3(z), w: r3(w), d: r3(d) };
  }
  x = sx ?? q(x);
  x2 = sx2 ?? q(x2);
  z = sz ?? q(z);
  z2 = sz2 ?? q(z2);
  return { x: r3(x), z: r3(z), w: r3(Math.max(0.6, x2 - x)), d: r3(Math.max(0.6, z2 - z)) };
}

/** Põe uma abertura no meio (ou na posição pedida) de um lado do cômodo. */
export function addOpening(plan, roomId, side, kind, width = 0.8, pos = null) {
  const next = structuredClone(plan);
  const room = next.rooms.find((r) => r.id === roomId);
  if (!room || !OPENING_KINDS.includes(kind) || !SIDE_KEYS.includes(side)) return next;
  const e = roomEdges(room)[side];
  const len = e.to - e.from;
  const wv = Math.min(len - 0.1, Math.max(0.3, num(width, 0.8)));
  const p = pos === null || pos === '' ? len / 2 : Math.min(len - wv / 2, Math.max(wv / 2, num(pos, len / 2)));
  const along = r3(e.from + p);
  let n = next.openings.length + 1;
  while (next.openings.some((o) => o.id === `ab-${n}`)) n++;
  next.openings.push({
    id: `ab-${n}`,
    kind,
    x: e.axis === 'x' ? along : r3(e.line),
    z: e.axis === 'x' ? r3(e.line) : along,
    width: r3(wv),
    height: kind === 'janela' ? 1.2 : kind === 'vao' ? next.height : kind === 'porta-vidro' ? 2.3 : 2.1,
    sill: kind === 'janela' ? 1.0 : 0,
    hinge: 'start',
    into: kind === 'porta' ? roomId : null,
    ...(andarDe(room) ? { andar: 1 } : {}),
  });
  return next;
}

export function removeOpening(plan, openingId) {
  const next = structuredClone(plan);
  next.openings = next.openings.filter((o) => o.id !== openingId);
  return next;
}

export { SIDE_KEYS };
