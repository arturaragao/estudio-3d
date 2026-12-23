/**
 * Encaixe de móveis (funções puras, testáveis no Node): encosto nas faces das paredes,
 * alinhamento com os vizinhos e troca de móvel mantendo o encosto.
 * Face de parede: { axis: 'x'|'z', pos, from, to, sinal }. axis 'x' = face em x = pos (corre em z);
 * sinal aponta para dentro do cômodo.
 */
import { andarDe, roomEdges, SIDE_KEYS, wallPieces } from './floorplan.js?v=0.15.2';
import { getOrientedFootprintBox } from './geometry.js?v=0.15.2';

const r3 = (v) => Math.round(v * 1000) / 1000;
const outro = (axis) => (axis === 'x' ? 'z' : 'x');
const meia = (box, axis) => (axis === 'x' ? box.effW : box.effD) / 2;

/** Faces internas das paredes que chegam ao chão (porta, porta de vidro e vão não contam). */
export function wallFaces(plan, andar = 0) {
  const half = plan.wallT / 2;
  const out = [];
  for (const room of plan.rooms || []) {
    if (andarDe(room) !== andar || room.status === 'remover') continue;
    for (const side of SIDE_KEYS) {
      const e = roomEdges(room)[side];
      const axis = outro(e.axis);
      const sinal = e.normal[axis];
      for (const p of wallPieces(plan, room, side)) {
        if (p.y0 > 0.01) continue;
        out.push({ axis, pos: r3(e.line + sinal * half), from: r3(e.from + p.start), to: r3(e.from + p.end), sinal });
      }
    }
  }
  return out;
}

/** Faces de um ambiente sem planta (Sala Exemplo, scan): os quatro limites. */
export function boundsFaces(b) {
  return [
    { axis: 'x', pos: b.minX, from: b.minZ, to: b.maxZ, sinal: 1 },
    { axis: 'x', pos: b.maxX, from: b.minZ, to: b.maxZ, sinal: -1 },
    { axis: 'z', pos: b.minZ, from: b.minX, to: b.maxX, sinal: 1 },
    { axis: 'z', pos: b.maxZ, from: b.minX, to: b.maxX, sinal: -1 },
  ];
}

/** A face vale para a peça: ela corre ao lado da peça e o centro está do lado de dentro. */
function naFrente(face, item, box) {
  const t = outro(face.axis);
  const lo = item[t] - meia(box, t);
  const hi = item[t] + meia(box, t);
  return Math.min(hi, face.to) - Math.max(lo, face.from) > 0.05 && (item[face.axis] - face.pos) * face.sinal > 0;
}

/**
 * Nova posição {x, z}: primeiro a parede (até 15 cm), depois o vizinho (encostar ou alinhar, até 8 cm),
 * senão grade de 5 cm. Cada eixo é decidido sozinho, então encaixa em canto.
 */
export function snapPosition(item, { faces = [], others = [], wallTol = 0.15, tol = 0.08, grid = 0.05 } = {}) {
  const box = getOrientedFootprintBox(item);
  const vizinhos = others.map(getOrientedFootprintBox);
  const out = {};
  for (const axis of ['x', 'z']) {
    const t = outro(axis);
    const h = meia(box, axis);
    const ht = meia(box, t);
    const v = item[axis];
    let best = null;
    const tentar = (alvo, limite) => {
      const dist = Math.abs(alvo - v);
      if (dist <= limite && (best === null || dist < Math.abs(best - v))) best = alvo;
    };
    for (const f of faces) {
      if (f.axis === axis && naFrente(f, item, box)) tentar(f.pos + f.sinal * h, wallTol);
    }
    if (best === null) {
      const A = axis.toUpperCase();
      const T = t.toUpperCase();
      for (const o of vizinhos) {
        const gap = Math.max(o[`min${T}`] - (item[t] + ht), item[t] - ht - o[`max${T}`]);
        if (gap > 1) continue;
        const min = o[`min${A}`];
        const max = o[`max${A}`];
        if (gap < 0.05) { // lado a lado: encosta
          tentar(min - h, tol);
          tentar(max + h, tol);
        }
        tentar(min + h, tol);
        tentar(max - h, tol);
        tentar((min + max) / 2, tol);
      }
    }
    out[axis] = r3(best ?? (grid ? Math.round(v / grid) * grid : v));
  }
  return out;
}

/** Posição do móvel novo no lugar do antigo: onde o antigo encostava na parede, o novo encosta igual. */
export function replaceKeepingWall(old, next, faces = [], tol = 0.15) {
  const a = getOrientedFootprintBox(old);
  const b = getOrientedFootprintBox({ ...next, x: old.x, z: old.z, rotY: old.rotY });
  const out = { x: old.x, z: old.z };
  for (const axis of ['x', 'z']) {
    let best = null;
    for (const f of faces) {
      if (f.axis !== axis || !naFrente(f, old, a)) continue;
      const folga = (old[axis] - f.pos) * f.sinal - meia(a, axis);
      if (folga <= tol && (best === null || folga < best.folga)) best = { f, folga };
    }
    if (best) out[axis] = r3(best.f.pos + best.f.sinal * (Math.max(0, best.folga) + meia(b, axis)));
  }
  return out;
}
