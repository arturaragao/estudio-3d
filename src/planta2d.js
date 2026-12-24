/**
 * Planta baixa 2D em SVG (função pura, testável no Node): paredes pretas finas, portas com arco,
 * janelas, símbolos dos móveis, medidas úteis e área por cômodo, cotas externas e área total.
 * 100 unidades do SVG = 1 metro.
 */
import { SIDE_KEYS, andarDe, openingsOnSide, planBounds, roomEdges, degrausDe, vaosSemParede, wallSpans } from './floorplan.js?v=0.21.0';

const S = 100;
const M = 110; // margem para as cotas
const fmt = (n) => Number(n).toFixed(2).replace('.', ',');
const n1 = (v) => Math.round(v * 10) / 10;
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

const line = (x1, y1, x2, y2, extra = '') => `<line x1="${n1(x1)}" y1="${n1(y1)}" x2="${n1(x2)}" y2="${n1(y2)}"${extra}/>`;
const rect = (x, y, w, h, extra = '') => `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}"${extra}/>`;
const circle = (x, y, r, extra = '') => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r)}"${extra}/>`;
const text = (x, y, t, size, extra = '') => `<text x="${n1(x)}" y="${n1(y)}" font-size="${n1(size)}" text-anchor="middle" dominant-baseline="middle"${extra}>${esc(t)}</text>`;

/** Ponto sobre a linha de uma parede (along = coordenada ao longo dela), afastado `dentro` para o cômodo. */
const naParede = (e, along, dentro = 0) => (e.axis === 'x'
  ? [along, e.line + e.normal.z * dentro]
  : [e.line + e.normal.x * dentro, along]);

/** Desenho visto de cima, em unidades do SVG, centrado em 0; a frente é +y e o encosto fica em -y. */
function simbolo(kind, w, d) {
  const x = -w / 2;
  const y = -d / 2;
  const base = rect(x, y, w, d, ' rx="3"');
  const xis = () => line(x, y, -x, -y) + line(-x, y, x, -y);
  if (/^sofa|^poltrona/.test(kind)) {
    const braco = Math.min(16, w * 0.12);
    const enc = Math.min(22, d * 0.26);
    const n = kind === 'poltrona' ? 1 : 3;
    const passo = (w - 2 * braco) / n;
    let s = base + rect(x, y, w, enc) + rect(x, y + enc, braco, d - enc) + rect(-x - braco, y + enc, braco, d - enc);
    for (let i = 1; i < n; i++) s += line(x + braco + i * passo, y + enc, x + braco + i * passo, -y);
    return s;
  }
  if (/^cama/.test(kind)) {
    const n = kind === 'cama-casal' ? 2 : 1;
    const pw = (w - 12) / n;
    let s = base + line(x, y + d * 0.33, -x, y + d * 0.33);
    for (let i = 0; i < n; i++) s += rect(x + 8 + i * pw, y + 8, pw - 4, d * 0.18, ' rx="6"');
    return s;
  }
  if (/^cadeira/.test(kind)) return rect(x, y, w, d, ' rx="10"') + line(x, y + d * 0.2, -x, y + d * 0.2);
  const miolo = (m, extra = '') => rect(x + m, y + m, w - 2 * m, d - 2 * m, extra);
  if (kind === 'geladeira') return base + line(x, -y - 6, -x, -y - 6) + line(-x - 8, -y - 6, -x - 8, -y) + [0, 60, 120].map((g) => { const a = (g * Math.PI) / 180, r = w * 0.2; return line(-Math.cos(a) * r, -Math.sin(a) * r, Math.cos(a) * r, Math.sin(a) * r); }).join('');
  if (kind === 'cooktop') return base + [[-0.27, -0.22, 0.16], [0.24, -0.24, 0.13], [-0.25, 0.22, 0.13], [0.22, 0.2, 0.17]].map(([a, b, r]) => circle(a * w, b * d, r * d) + circle(a * w, b * d, 2)).join('');
  if (kind === 'bancada-granito') return base + circle(w * 0.337, 0, Math.min(21, d * 0.36)) + circle(w * 0.337, 0, 3);
  if (kind === 'balcao-gavetoes') return base + [1, 2].map((i) => line(x + (i * w) / 3, -y - 5, x + (i * w) / 3, -y)).join('');
  if (kind === 'torneira') return circle(0, y + 4, 3) + line(0, y + 4, 0, -y);
  if (kind === 'coifa') return base + rect(-12, y, 24, 24) + line(x, -y, -12, y + 24) + line(-x, -y, 12, y + 24);
  if (/^aereo|^torre/.test(kind)) return base + xis();
  if (kind === 'forno' || kind === 'microondas') return base + line(x + 6, 0, -x - 6, 0);
  if (kind === 'rack-sala') return base + rect(x, y, w * 0.875, d) + line(x + w * 0.4375, y, x + w * 0.4375, -y);
  if (/^(mesa-redonda|toca|cacto|fonte|alimentador)$/.test(kind)) return circle(0, 0, Math.min(w, d) / 2) + circle(0, 0, Math.min(w, d) * 0.3);
  if (/^(palmeira|planta-pequena|planta-pendente|arvore-natal-mesa)$/.test(kind)) {
    const r = Math.min(w, d) / 2;
    let s = circle(0, 0, r * 0.35);
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; s += line(Math.cos(a) * r * 0.35, Math.sin(a) * r * 0.35, Math.cos(a) * r, Math.sin(a) * r); }
    return s;
  }
  if (kind === 'arranhador') return base + circle(w * 0.1, d * 0.15, w * 0.36) + circle(w * 0.1, d * 0.15, w * 0.24);
  if (kind === 'carrinho-metal') return base + miolo(4);
  if (kind === 'cortina-presa') return Array.from({ length: 12 }, (_, i) => line(x + (i * w) / 12, i % 2 ? -y : y, x + ((i + 1) * w) / 12, i % 2 ? y : -y)).join('');
  if (kind === 'banqueta') return circle(0, 0, Math.min(w, d) / 2);
  if (kind === 'mesa-6') {
    const tw = w * 0.9;
    const td = d * 0.55;
    let s = rect(-tw / 2, -td / 2, tw, td, ' rx="4"');
    for (const i of [-1, 0, 1]) {
      s += rect(i * tw / 3 - 20, y, 40, d * 0.19, ' rx="8"') + rect(i * tw / 3 - 20, -y - d * 0.19, 40, d * 0.19, ' rx="8"');
    }
    return s;
  }
  if (kind === 'planta' || kind === 'arvore-natal') {
    const r = Math.min(w, d) / 2;
    return circle(0, 0, r) + circle(0, 0, r * 0.45) + line(-r, 0, r, 0) + line(0, -r, 0, r);
  }
  if (kind === 'luminaria' || kind === 'ventilador') return circle(0, 0, Math.min(w, d) / 2) + circle(0, 0, 4);
  if (/armario|guarda-roupa/.test(kind)) return base + xis();
  if (kind === 'escrivaninha') return base + rect(-22, -y + 4, 44, 36, ' rx="10"');
  if (/^tv|tv$|^quadr|^espelho|^cortina|^painel-liso/.test(kind)) return rect(x, y, w, Math.max(d, 4));
  if (/^tapete/.test(kind)) return rect(x, y, w, d, ' stroke-dasharray="8 6" fill="none"');
  return base;
}

/** Tapete embaixo de tudo; o resto na ordem da altura. */
const ordem = (f) => (/^tapete/.test(f.kind) ? -1 : Number(f.elevation) || 0);

function movel(f, ox, oy) {
  const w = f.width * S;
  const d = f.depth * S;
  const alto = Number(f.elevation) >= 1.2; // em cima: tracejado
  const demolir = f.status === 'demolish';
  const cor = demolir ? '#b4434f' : '#6b737c';
  const traco = alto || demolir ? ' stroke-dasharray="6 4"' : '';
  return `<g transform="translate(${n1(ox + f.x * S)} ${n1(oy + f.z * S)}) rotate(${n1((-f.rotY * 180) / Math.PI)})" fill="${alto || demolir ? 'none' : '#f4f5f6'}" stroke="${cor}" stroke-width="1.2"${traco}><title>${esc(f.name || f.kind)}</title>${simbolo(f.kind || 'box', w, d)}</g>`;
}

/** Cadeia de cotas sobre posições em metros; `p(v)` leva metros ao eixo da tela. */
function cotas(valores, p, fixo, vertical, total) {
  const xs = [...valores].sort((a, b) => a - b).filter((v, i, l) => i === 0 || v - l[i - 1] > 0.06);
  if (xs.length < 2) return '';
  const uma = (pos, lista) => {
    const pt = (v, off = 0) => (vertical ? [pos + off, p(v)] : [p(v), pos + off]);
    let s = line(...pt(lista[0]), ...pt(lista[lista.length - 1]));
    lista.forEach((v) => { s += line(...pt(v, -6), ...pt(v, 6)); });
    for (let i = 1; i < lista.length; i++) {
      const len = lista[i] - lista[i - 1];
      if (len < 0.35) continue;
      const [tx, ty] = pt((lista[i] + lista[i - 1]) / 2, -10);
      s += text(tx, ty, fmt(len), 13, ` stroke="none" fill="#333"${vertical ? ` transform="rotate(-90 ${n1(tx)} ${n1(ty)})"` : ''}`);
    }
    return s;
  };
  return uma(fixo, xs) + (total && xs.length > 2 ? uma(fixo - 34, [xs[0], xs[xs.length - 1]]) : '');
}

function andarSvg(plan, rooms, andar, furniture, b, top) {
  const half = plan.wallT / 2;
  const ox = M - b.minX * S;
  const oy = top + M - b.minZ * S;
  const X = (v) => ox + v * S;
  const Y = (v) => oy + v * S;
  const P = ([x, z]) => [X(x), Y(z)];
  const aberturas = new Map(); // id → { op, g, room, side }: cada porta/janela é desenhada uma vez
  let pisos = '';
  let paredes = '';
  let muretas = '';
  let rotulos = '';

  for (const room of rooms) {
    pisos += rect(X(room.x), Y(room.z), room.w * S, room.d * S, ` fill="${room.externo ? '#f3f3ef' : '#ffffff'}"`);
    if (room.escada) {
      for (const st of degrausDe(plan, room)) {
        pisos += rect(X(st.x), Y(st.z), st.w * S, st.d * S, ' fill="none" stroke="#8a9199" stroke-width="1"');
      }
    }
    const edges = roomEdges(room);
    for (const side of SIDE_KEYS) {
      const e = edges[side];
      const gaps = openingsOnSide(plan, room, side);
      const paredes2d = room.externo && room.mureta === false ? [] : wallSpans(e.to - e.from, [...gaps, ...vaosSemParede(plan, room, side)]);
      for (const span of paredes2d) {
        const seg = line(...P(naParede(e, e.from + span.start)), ...P(naParede(e, e.from + span.end)));
        if (room.externo) muretas += seg;
        else paredes += seg;
      }
      for (const g of gaps) {
        const op = g.opening;
        const antes = aberturas.get(op.id);
        // A porta abre para o cômodo `into`; sem ele, para o primeiro que a tem.
        if (!antes || op.into === room.id) aberturas.set(op.id, { op, g, room, side });
      }
    }
    const largura = Math.max(0, room.w - plan.wallT);
    const fundo = Math.max(0, room.d - plan.wallT);
    const linhas = [room.name, `${fmt(largura)} × ${fmt(fundo)} m`, `${fmt(largura * fundo)} m²`];
    const maior = Math.max(...linhas.map((t) => t.length));
    const size = Math.max(7, Math.min(15, (largura * S - 6) / (maior * 0.55), (fundo * S) / 4));
    const cx = X(room.x + room.w / 2);
    const cy = Y(room.z + room.d / 2);
    linhas.forEach((t, i) => {
      rotulos += text(cx, cy + (i - 1) * size * 1.25, t, size, i === 0 ? ' font-weight="700"' : '');
    });
  }

  let vaos = '';
  for (const { op, g, room, side } of aberturas.values()) {
    const e = roomEdges(room)[side];
    const a = e.from + g.start;
    const z = e.from + g.end;
    const seg = (dentro, de = a, ate = z) => line(...P(naParede(e, de, dentro)), ...P(naParede(e, ate, dentro)));
    if (op.kind === 'porta') {
      const fim = op.hinge === 'end';
      const eixo = fim ? z : a;
      const len = z - a;
      const [hx, hy] = P(naParede(e, eixo));
      const [lx, ly] = P(naParede(e, eixo, len));
      const [fx, fy] = P(naParede(e, fim ? a : z));
      const giro = (lx - hx) * (fy - hy) - (ly - hy) * (fx - hx) > 0 ? 1 : 0;
      vaos += line(hx, hy, lx, ly, ' stroke="#111" stroke-width="2.5"')
        + `<path d="M ${n1(lx)} ${n1(ly)} A ${n1(len * S)} ${n1(len * S)} 0 0 ${giro} ${n1(fx)} ${n1(fy)}" fill="none" stroke="#555" stroke-width="1"/>`;
    } else if (op.kind === 'janela') {
      const meio = half * 0.6;
      vaos += `<g stroke="#111" stroke-width="1">${seg(-meio)}${seg(0)}${seg(meio)}`
        + `${line(...P(naParede(e, a, -meio)), ...P(naParede(e, a, meio)))}${line(...P(naParede(e, z, -meio)), ...P(naParede(e, z, meio)))}</g>`;
    } else if (op.kind === 'porta-vidro') {
      vaos += `<g stroke="#2b6f99" stroke-width="2.5">${seg(-0.02, a, a + (z - a) * 0.55)}${seg(0.02, a + (z - a) * 0.45, z)}</g>`;
    }
  }

  let fixos = '';
  for (const f of (plan.fixtures || []).filter((x) => andarDe(x) === andar)) {
    const alto = f.y >= 1.2;
    if (alto && f.kind === 'parede') continue; // verga: já é parede no desenho
    const obra = f.kind === 'parede' || f.kind === 'placa';
    fixos += `<g fill="${alto ? 'none' : obra ? '#111111' : '#e6e8ea'}" stroke="#6b737c" stroke-width="1.2"${alto ? ' stroke-dasharray="6 4"' : ''}><title>${esc(f.name)}</title>${rect(X(f.x), Y(f.z), f.w * S, f.d * S)}</g>`;
  }

  const moveis = [...furniture]
    .sort((x, y) => ordem(x) - ordem(y))
    .map((f) => movel(f, ox, oy))
    .join('');

  const xs = rooms.flatMap((r) => [r.x, r.x + r.w]);
  const zs = rooms.flatMap((r) => [r.z, r.z + r.d]);
  return `${pisos}${fixos}${moveis}
<g stroke="#9aa1a8" stroke-width="3" stroke-linecap="square">${muretas}</g>
<g stroke="#111111" stroke-width="5" stroke-linecap="square">${paredes}</g>
${vaos}
<g fill="#111" stroke="#fff" stroke-width="3" paint-order="stroke">${rotulos}</g>
<g stroke="#555" stroke-width="1">${cotas(xs, X, Y(b.minZ) - 30, false, true)}${cotas(zs, Y, X(b.minX) - 30, true, true)}</g>`;
}

/** Planta baixa: { svg, width, height }. `furniture` é a lista de móveis do projeto (térreo). */
export function planta2dSVG(plan, furniture = []) {
  const rooms = (plan.rooms || []).filter((r) => r.status !== 'remover');
  const andares = [...new Set(rooms.map(andarDe))].sort();
  const b = planBounds({ ...plan, rooms });
  const width = Math.max(560, Math.round((b.maxX - b.minX) * S + 2 * M));
  const blocoH = Math.round((b.maxZ - b.minZ) * S + M + 50);
  const util = (list) => list.reduce((a, r) => a + Math.max(0, r.w - plan.wallT) * Math.max(0, r.d - plan.wallT), 0);
  let corpo = '';
  let top = 50;
  for (const andar of andares) {
    const doAndar = rooms.filter((r) => andarDe(r) === andar);
    if (andares.length > 1) {
      corpo += text(width / 2, top + 14, `${andar ? 'Andar superior' : 'Térreo'} · ${fmt(util(doAndar))} m²`, 18, ' font-weight="700"');
    }
    corpo += andarSvg(plan, doAndar, andar, andar === andares[0] ? furniture : [], b, top);
    top += blocoH;
  }
  const externa = util(rooms.filter((r) => r.externo));
  const height = top + 60;
  const total = `Área útil total: ${fmt(util(rooms))} m²${externa > 0 ? ` (${fmt(externa)} m² externos)` : ''}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Segoe UI, Arial, sans-serif">
${rect(0, 0, width, height, ' fill="#ffffff"')}
${text(width / 2, 30, plan.name || 'Planta', 22, ' font-weight="700"')}
${corpo}
${text(width / 2, height - 44, total, 18, ' font-weight="700"')}
${text(width / 2, height - 20, 'Cotas externas pelo eixo das paredes; medidas dos cômodos são internas. Em metros.', 12, ' fill="#555"')}
</svg>`;
  return { svg, width, height };
}
