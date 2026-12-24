import { SIDE_KEYS, andarDe, openingsOnSide, roomEdges, wallPieces } from './floorplan.js?v=0.22.2';
import { WALL_LIFT } from './geometry.js?v=0.22.2';

/**
 * Encaixe da casa mobiliada (casa.json) dentro do modelo do terreno: o que cada um desenha e onde se anda.
 * O pacote traz em `casa` só dados: deFora (cômodos cuja parede externa é a do pacote), sem (móveis e peças que o
 * pacote já tem), vaos (medida do vão vista por fora), desloca (ajuste de móvel, em metros), paineis
 * (forração de dentro onde a parede é do pacote), sobe (teto que cabe
 * embaixo do telhado), paredes e redondos
 * (colisão que o interior substitui) e saida. Funções puras.
 */
const cobre = (r, x, z, f = 0) => x > r.x - f && x < r.x + r.w + f && z > r.z - f && z < r.z + r.d + f;

/** A planta como ela entra no terreno: sem as áreas externas (são do pacote) e com passagem livre nas portas. */
export function plantaDentro(plan, casa) {
  const sem = new Set(casa.sem);
  return {
    ...plan,
    telhados: undefined, claraboias: undefined, fachada: undefined, // por cima e por fora vale o pacote
    rooms: plan.rooms.filter((r) => !r.externo).map((r) => (r.forro?.sobe > casa.sobe?.[r.id] ? { ...r, forro: { ...r.forro, sobe: casa.sobe[r.id] } } : r)),
    openings: plan.openings.map((o) => ({
      ...o, ...casa.vaos?.[o.id], ...(o.kind === 'porta' && { fechada: false }), ...(o.kind === 'porta-vidro' && !o.aberta && { aberta: 'end' }),
    })),
    fixtures: (plan.fixtures || []).filter((f) => !sem.has(f.id)),
  };
}

/** Móveis da planta, menos os que o pacote já tem; `desloca` afasta uns centímetros o que furaria a parede de fora. */
export const moveisDentro = (lista, casa) => (lista || []).filter((f) => !casa.sem?.includes(f.id)).map((f) => {
  const [dx, dz] = casa.desloca?.[f.id] || [0, 0];
  return dx || dz ? { ...f, x: f.x + dx, z: f.z + dz } : f;
});

export const naCasa = (planta, x, z) => planta.rooms.some((r) => cobre(r, x, z));

/** Lados (`comodo-lado`) que dão para fora nos cômodos em que vale a parede do pacote. */
export function ladosDeFora(planta, casa) {
  const fora = new Set();
  for (const r of planta.rooms.filter((x) => casa.deFora?.includes(x.id))) {
    for (const side of SIDE_KEYS) {
      const e = roomEdges(r)[side];
      const vizinho = [0.1, 0.3, 0.5, 0.7, 0.9].some((t) => {
        const s = e.from + (e.to - e.from) * t;
        const [x, z] = e.axis === 'x' ? [s, e.line - e.normal.z * 0.1] : [e.line - e.normal.x * 0.1, s];
        return planta.rooms.some((o) => o !== r && andarDe(o) === andarDe(r) && cobre(o, x, z));
      });
      if (!vizinho) fora.add(`${r.id}-${side}`);
    }
  }
  return fora;
}

/** Quem anda tem 48 cm de largura: a ombreira cede isto (m) de cada lado para uma porta estreita não travar o passo. */
const OMBREIRA = 0.1;

/** Linhas de parede do térreo, abertas nas portas; a metade fechada da porta de correr também segura. */
export function paredesDentro(planta, casa) {
  const fora = ladosDeFora(planta, casa);
  const linhas = new Map();
  for (const r of planta.rooms.filter((x) => andarDe(x) === 0)) {
    for (const side of SIDE_KEYS) {
      if (fora.has(`${r.id}-${side}`)) continue;
      const e = roomEdges(r)[side];
      const por = (a, b) => {
        const l = (e.axis === 'x' ? [e.from + a, e.line, e.from + b, e.line] : [e.line, e.from + a, e.line, e.from + b]).map((v) => +v.toFixed(3));
        linhas.set(l.join(), l);
      };
      const vaos = openingsOnSide(planta, r, side);
      const folga = (v) => (vaos.some((q) => /^(porta|vao)$/.test(q.opening.kind) && (Math.abs(q.start - v) < 0.01 || Math.abs(q.end - v) < 0.01)) ? OMBREIRA : 0);
      for (const p of wallPieces(planta, r, side)) {
        if (p.y0 >= 1.2 || p.y1 <= 0.3) continue;
        const [a, b] = [p.start + folga(p.start), p.end - folga(p.end)];
        if (b > a) por(a, b);
      }
      for (const { start, end, opening: o } of vaos) {
        if (o.kind !== 'porta-vidro') continue;
        const meio = (start + end) / 2;
        if (o.aberta === 'start') por(meio - 0.09, end);
        else por(start, meio + 0.09);
      }
    }
  }
  return [...linhas.values()];
}

/** Contorno no chão dos móveis que barram a passagem. A folga deixa passar rente: maior nos baixos, que não tapam a vista. */
export function moveisNoChao(lista) {
  const out = [];
  for (const f of lista) {
    const base = Number(f.elevation ?? WALL_LIFT[f.kind] ?? 0);
    if (base > 1.2 || base + f.height < 0.3 || Math.min(f.width, f.depth) < 0.15) continue;
    const folga = base + f.height > 1.4 ? 0.14 : 0.22;
    const [w, d] = [f.width, f.depth].map((v) => Math.max(0.02, v / 2 - folga));
    const c = Math.cos(f.rotY || 0);
    const s = Math.sin(f.rotY || 0);
    const q = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => [f.x + x * c + z * s, f.z - x * s + z * c]);
    q.forEach((a, i) => out.push([...a, ...q[(i + 1) % 4]]));
  }
  return out;
}

/** Colisão do terreno com a casa aberta: saem as paredes cheias do pacote, entram as do interior e os móveis. */
export function somarColisao(dados, casa, planta, moveis) {
  const sai = (lista, quais) => { const q = new Set(quais); return lista.filter((_, i) => !q.has(i)); };
  return {
    ...dados,
    paredes: [...sai(dados.paredes, casa.paredes), ...paredesDentro(planta, casa), ...moveisNoChao(moveis)],
    redondos: sai(dados.redondos, casa.redondos),
    pisos: [...dados.pisos, ...planta.rooms.filter((r) => andarDe(r) === 0).map((r) => [r.x - 0.1, r.z - 0.1, r.x + r.w + 0.1, r.z + r.d + 0.1, 0])],
  };
}

/** Colisão com a casa de reforma: dentro da caixa dela saem paredes e postes de hoje e entram os da reforma. */
export function somarReforma(dados, reforma, [x0, z0, x1, z1]) {
  const na = (x, z) => x > x0 && x < x1 && z > z0 && z < z1;
  return {
    ...dados,
    paredes: [...dados.paredes.filter(([a, b, c, d]) => !(na(a, b) && na(c, d))), ...reforma.paredes],
    redondos: [...dados.redondos.filter(([x, z]) => !na(x, z)), ...reforma.redondos],
    pisos: [...dados.pisos, ...reforma.pisos.map((p) => [...p.slice(0, 5), 1])],
  };
}

/** Paredes do interior (sem altura) dentro da caixa só barram quem está no térreo. */
export function noTerreo(dados, [x0, z0, x1, z1], [de, ate]) {
  const na = (x, z) => x > x0 && x < x1 && z > z0 && z < z1;
  return { ...dados, paredes: dados.paredes.map((p) => (p.length === 4 && na(p[0], p[1]) && na(p[2], p[3]) ? [...p, de, ate] : p)) };
}

/** Distância (m) até a caixa da casa no chão; 0 = dentro dela. */
export function distanciaDaCasa(planta, x, y, z) {
  const m = (a, b, v) => Math.max(a - v, 0, v - b);
  const r = planta.rooms;
  const [x0, x1, z0, z1] = [Math.min(...r.map((q) => q.x)), Math.max(...r.map((q) => q.x + q.w)), Math.min(...r.map((q) => q.z)), Math.max(...r.map((q) => q.z + q.d))];
  return Math.hypot(m(x0, x1, x), m(0, planta.height, y), m(z0, z1, z));
}

/** O que aparece a cada distância. De longe valem as peças do pacote (vidro escuro, portas), bem mais leves. */
export const oQueMostrar = (d, leve) => ({ buscar: d < (leve ? 30 : 60), casa: d < (leve ? 26 : 50), moveis: d < (leve ? 12 : 28) });