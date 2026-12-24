/**
 * Telhados e casca da casa (funções puras, sem Three.js, testáveis no Node).
 * Planta: x = Leste, z = Sul, y para cima, em metros a partir do piso térreo.
 * `base` = altura da face de cima da telha na linha da parede do beiral; o forro fica ESPESSURA abaixo.
 * O que se vê é a união dos volumes: cada água é recortada pelas outras (polígonos convexos e semiplanos).
 */
import { andarDe, floorY, openingsOnSide, roomEdges, vaosSemParede } from './floorplan.js?v=0.22.1';

export const ESPESSURA = 0.2; // telha + forro
const EPS = 1e-6;
const FOLGA = 0.006;

// ---------- polígonos convexos [u, v] e semiplanos [a, b, c] (vale a*u + b*v + c >= 0) ----------

export function recortar(poly, [a, b, c]) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const fp = a * p[0] + b * p[1] + c;
    const fq = a * q[0] + b * q[1] + c;
    if (fp >= -1e-9) out.push(p);
    if ((fp > 1e-9 && fq < -1e-9) || (fp < -1e-9 && fq > 1e-9)) {
      const t = fp / (fp - fq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

export function area(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x, y] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    s += x * y2 - x2 * y;
  }
  return Math.abs(s) / 2;
}

const cheio = (p) => p.length >= 3 && area(p) > 1e-4;

/** Tira de cada polígono a região em que TODOS os semiplanos valem. */
export function subtrair(polys, semiplanos) {
  const out = [];
  for (const poly of polys) {
    let resto = poly;
    const fora = [];
    for (const [a, b, c] of semiplanos) {
      const p = recortar(resto, [-a, -b, -c]);
      if (cheio(p)) fora.push(p);
      resto = recortar(resto, [a, b, c]);
      if (!cheio(resto)) break;
    }
    // Sem sobra dentro da região, o polígono fica inteiro (não vira retalho à toa).
    if (cheio(resto)) out.push(...fora);
    else out.push(poly);
  }
  return out;
}

/** Põe em cada aresta os vértices dos vizinhos que caem nela: sem junta em T não aparece risco entre os pedaços. */
export function semJuntasEmT(polys) {
  const todos = polys.flat();
  return polys.map((poly) => poly.flatMap((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const du = q[0] - p[0];
    const dv = q[1] - p[1];
    const len2 = du * du + dv * dv;
    const meio = [];
    for (const [u, v] of todos) {
      const t = len2 ? ((u - p[0]) * du + (v - p[1]) * dv) / len2 : 0;
      if (t > 1e-5 && t < 1 - 1e-5 && Math.abs((u - p[0]) * dv - (v - p[1]) * du) < 1e-6 * Math.sqrt(len2) && !meio.some((m) => Math.abs(m.t - t) < 1e-5)) meio.push({ t, ponto: [u, v] });
    }
    return [p, ...meio.sort((a, b) => a.t - b.t).map((m) => m.ponto)];
  }));
}

export const retangulo = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
export const semiplanos = (u0, u1, v0, v1) => [[1, 0, -u0], [-1, 0, u1], [0, 1, -v0], [0, -1, v1]];
const rect = (r) => semiplanos(r.x0, r.x1, r.z0, r.z1);
const contem = (r, x, z, tol = FOLGA) => x >= r.x0 - tol && x <= r.x1 + tol && z >= r.z0 - tol && z <= r.z1 + tol;

// ---------- águas ----------

// Quatro águas: plano [a, b, c] que sobe `i` por metro a partir de `base` no lado `k` do retângulo (cai no beiral).
const PLANO = {
  n: (t, base, i) => [0, i, base - i * t.z],
  s: (t, base, i) => [0, -i, base + i * (t.z + t.d)],
  w: (t, base, i) => [i, 0, base - i * t.x],
  e: (t, base, i) => [-i, 0, base + i * (t.x + t.w)],
};
const planos = (t) => Object.keys(PLANO).filter((k) => t.aguas?.[k]).map((k) => [k, PLANO[k](t, t.aguas[k].base, t.aguas[k].inclinacao)]);
/** A água vale neste ponto? (Quatro águas: só onde ela é a mais baixa; as outras valem no retângulo todo.) */
const noDominio = (g, x, z) => g.dominio.every(([a, b, c]) => a * x + b * z + c >= -2e-6);

/** Águas de um telhado: plano y = a*x + b*z + c, área com beiral e área dentro das paredes. */
export function aguas(t, indice = 0) {
  const { x, z, w, d, base, inclinacao: i } = t;
  const bei = { n: 0, s: 0, w: 0, e: 0, ...t.beiral };
  const fora = { x0: x - bei.w, x1: x + w + bei.e, z0: z - bei.n, z1: z + d + bei.s };
  const dentro = { x0: x, x1: x + w, z0: z, z1: z + d };
  const nova = (lado, a, b, c, corte = {}) => ({ indice, id: t.id, material: t.material, lado, a, b, c, dominio: [], beiral: { ...fora, ...corte }, parede: { ...dentro, ...corte } });
  if (t.tipo === 'quatro-aguas') {
    // A altura é a menor entre as águas presentes: cada uma fica onde é a mais baixa (empate fica com a primeira).
    const lista = planos(t);
    return lista.map(([lado, [a, b, c]], j) => ({
      ...nova(lado, a, b, c),
      dominio: lista.flatMap(([, o], m) => (m === j ? [] : [[o[0] - a, o[1] - b, o[2] - c + (m < j ? -EPS : EPS)]])),
    }));
  }
  if (t.tipo === 'uma-agua') {
    const cai = t.cai || 's';
    if (cai === 's') return [nova(cai, 0, -i, base + i * z)];
    if (cai === 'n') return [nova(cai, 0, i, base - i * (z + d))];
    if (cai === 'e') return [nova(cai, -i, 0, base + i * x)];
    return [nova(cai, i, 0, base - i * (x + w))];
  }
  if (t.eixo === 'z') {
    const xm = x + w / 2;
    return [nova('w', i, 0, base - i * x, { x1: xm }), nova('e', -i, 0, base + i * (x + w), { x0: xm })];
  }
  const zm = z + d / 2;
  return [nova('n', 0, i, base - i * z, { z1: zm }), nova('s', 0, -i, base + i * (z + d), { z0: zm })];
}

export const todasAguas = (plan) => (plan.telhados || []).flatMap((t, i) => aguas(t, i));
export const alturaEm = (g, x, z) => g.a * x + g.b * z + g.c;

/** A água mais alta que cobre o ponto por dentro das paredes dela (null = a céu aberto). */
export function aguaEm(lista, x, z) {
  let melhor = null;
  for (const g of lista) if (contem(g.parede, x, z) && noDominio(g, x, z) && (!melhor || alturaEm(g, x, z) > alturaEm(melhor, x, z))) melhor = g;
  return melhor;
}

/** Altura do forro (face de baixo da união) num ponto, ou null. */
export function forroEm(planOuAguas, x, z) {
  const lista = Array.isArray(planOuAguas) ? planOuAguas : todasAguas(planOuAguas);
  const g = aguaEm(lista, x, z);
  return g ? alturaEm(g, x, z) - ESPESSURA : null;
}

/** Retângulo em planta da claraboia e a água onde ela fica (null se não couber em nenhuma). */
export function claraboiaRect(plan, c, lista = todasAguas(plan)) {
  const t = (plan.telhados || []).find((o) => o.id === c.telhado);
  const g = t && lista.find((o) => o.id === t.id && o.lado === c.lado);
  const inclinacao = t?.tipo === 'quatro-aguas' ? t.aguas[c.lado]?.inclinacao : t?.inclinacao;
  if (!g || !(inclinacao > 0)) return null;
  const sobe = c.altura / inclinacao; // quanto anda da parede para dentro até a altura pedida
  const meio = c.comprimento / Math.hypot(1, inclinacao) / 2;
  const centro = { n: t.z + sobe, s: t.z + t.d - sobe, w: t.x + sobe, e: t.x + t.w - sobe }[c.lado];
  const emX = c.lado === 'n' || c.lado === 's'; // cumeeira em x
  const [u0, u1, v0, v1] = [c.pos - c.largura / 2, c.pos + c.largura / 2, centro - meio, centro + meio];
  const r = emX ? { x0: u0, x1: u1, z0: v0, z1: v1 } : { x0: v0, x1: v1, z0: u0, z1: u1 };
  // Quatro águas: a claraboia tem de caber inteira na água dela (não atravessa o espigão).
  if (!retangulo(r.x0, r.x1, r.z0, r.z1).every(([x, z]) => noDominio(g, x, z))) return null;
  return { agua: g, ...r };
}

/**
 * Cada água com os pedaços que aparecem. Um telhado mais alto esconde o de baixo por dentro das paredes dele
 * (lá o de baixo atravessaria o cômodo ou o andar de cima). Fora das paredes os dois aparecem: o beiral não é forro.
 * A sacada do andar de cima recorta o telhado que a atravessa.
 */
export function aguasVisiveis(plan) {
  const lista = todasAguas(plan);
  const sacadas = (plan.rooms || []).filter((r) => r.externo && andarDe(r) === 1);
  const furos = (plan.claraboias || []).map((c) => claraboiaRect(plan, c, lista)).filter(Boolean);
  return lista.map((g) => {
    let pecas = [g.dominio.reduce(recortar, retangulo(g.beiral.x0, g.beiral.x1, g.beiral.z0, g.beiral.z1))].filter(cheio);
    for (const o of lista) {
      if (o.indice === g.indice) continue;
      // o - g >= 0: o outro está por cima (empate fica com o primeiro da lista).
      const corte = o.indice < g.indice ? -EPS : EPS;
      const acima = [o.a - g.a, o.b - g.b, o.c - g.c - corte];
      pecas = subtrair(pecas, [...rect(o.parede), ...o.dominio, acima]);
      // Mesmo plano (ou quase) no beiral: desenha um só, para as faces não piscarem.
      const juntos = Math.abs(o.a - g.a) < 1e-6 && Math.abs(o.b - g.b) < 1e-6 && Math.abs(o.c - g.c) < 0.012;
      if (juntos) pecas = subtrair(pecas, [...rect(o.beiral), ...o.dominio, acima]);
    }
    for (const r of sacadas) { // varanda recortada no telhado
      const f = floorY(plan, 1);
      const dono = plan.telhados[g.indice];
      const base = dono.aguas ? Math.min(...planos(dono).map(([k]) => dono.aguas[k].base)) : dono.base ?? 0;
      if (base >= f + 1.6) continue; // telhado desse andar: cobre a sacada, não a atravessa
      pecas = subtrair(pecas, [...semiplanos(r.x, r.x + r.w, r.z, r.z + r.d), [g.a, g.b, g.c - (f - 0.25)], [-g.a, -g.b, f + 2 - g.c]]);
    }
    // Ponta de beiral que desce abaixo do forro reto de um cômodo (fora das paredes do próprio telhado): não entra nele.
    const p = g.parede;
    for (const r of (plan.rooms || []).filter((o) => !o.externo && !o.degraus && o.teto !== 'telhado')) {
      const f = floorY(plan, andarDe(r));
      const dentro = [...semiplanos(r.x, r.x + r.w, r.z, r.z + r.d), [g.a, g.b, g.c - f], [-g.a, -g.b, f + plan.height - g.c]];
      for (const fora of [[-1, 0, p.x0], [1, 0, -p.x1], [0, -1, p.z0], [0, 1, -p.z1]]) pecas = subtrair(pecas, [...dentro, fora]);
    }
    for (const f of furos) if (f.agua === g) pecas = subtrair(pecas, rect(f));
    return { ...g, pecas, furos: furos.filter((f) => f.agua === g) };
  });
}

/** A aresta [p, q] de um pedaço é borda de verdade (beiral, sacada ou claraboia) e ganha testeira? */
export function ehBorda(plan, g, p, q) {
  const mx = (p[0] + q[0]) / 2;
  const mz = (p[1] + q[1]) / 2;
  const noContorno = (r) => (contem(r, mx, mz, 0.002)
    && ((Math.abs(p[0] - q[0]) < 1e-6 && (Math.abs(mx - r.x0) < 0.002 || Math.abs(mx - r.x1) < 0.002))
      || (Math.abs(p[1] - q[1]) < 1e-6 && (Math.abs(mz - r.z0) < 0.002 || Math.abs(mz - r.z1) < 0.002))));
  // A cumeeira é o limite entre as duas águas do mesmo telhado: não é borda.
  const t = (plan.telhados || [])[g.indice];
  if (t.tipo === 'duas-aguas' || !t.tipo) {
    const cumeeira = t.eixo === 'z' ? Math.abs(p[0] - q[0]) < 1e-6 && Math.abs(mx - (t.x + t.w / 2)) < 0.002
      : Math.abs(p[1] - q[1]) < 1e-6 && Math.abs(mz - (t.z + t.d / 2)) < 0.002;
    if (cumeeira) return false;
  }
  if (noContorno(g.beiral)) return true;
  if (g.furos.some(noContorno)) return true;
  return (plan.rooms || []).some((r) => r.externo && andarDe(r) === 1 && noContorno({ x0: r.x, x1: r.x + r.w, z0: r.z, z1: r.z + r.d }));
}

// ---------- paredes que encontram o telhado ----------

const dentroDoComodo = (r, x, z) => x > r.x + 0.001 && x < r.x + r.w - 0.001 && z > r.z + 0.001 && z < r.z + r.d - 0.001;

/** Até onde o ponto é "dentro de casa" naquele andar (null = ao ar livre). */
export function tetoNoPonto(plan, lista, x, z, andar) {
  const H = plan.height;
  const forro = forroEm(lista, x, z);
  const r = (plan.rooms || []).find((o) => andarDe(o) === andar && dentroDoComodo(o, x, z));
  if (r) {
    if (r.externo) return null;
    if (r.teto === 'telhado' && forro !== null) return forro;
    return Math.max(floorY(plan, andar) + H, forro ?? 0); // forro reto: o sótão acima também é dentro
  }
  // Vão do andar de cima sobre um cômodo coberto (sótão ou pé-direito duplo).
  if (andar === 1 && forro !== null && (plan.rooms || []).some((o) => !andarDe(o) && !o.externo && dentroDoComodo(o, x, z))) return forro;
  return null;
}

/** Aberturas de qualquer andar sobre a linha, em posição ao longo da parede e alturas absolutas. */
export function buracos(plan, eixo, linha) {
  return (plan.openings || []).filter((o) => Math.abs((eixo === 'x' ? o.z : o.x) - linha) <= 0.08).map((o) => {
    const meio = eixo === 'x' ? o.x : o.z;
    const y = floorY(plan, andarDe(o)) + (o.kind === 'janela' ? o.sill ?? 1 : o.kind === 'vao' ? o.sill ?? 0 : 0);
    return { s0: meio - o.width / 2, s1: meio + o.width / 2, y0: y, y1: y + (o.height ?? (o.kind === 'janela' ? 1.2 : 2.1)) };
  });
}

const tirar = (polys, furos) => furos.reduce((p, f) => subtrair(p, semiplanos(f.s0, f.s1, f.y0, f.y1)), polys);

/** Pedaço [a, b] de parede entre `y0` e um topo reto de `ya` até `yb`. */
function faixa(a, b, y0, ya, yb) {
  if (Math.max(ya, yb) - y0 < 0.005) return [];
  const m = (yb - ya) / (b - a);
  const p = recortar(retangulo(a, b, y0, Math.max(ya, yb)), [m, -1, ya - m * a]);
  return cheio(p) ? [p] : [];
}

/** Pontos (ao longo da parede) onde alguma coisa muda: cômodos, telhados, aberturas e cruzamento de águas. */
function cortes(plan, lista, eixo, perp, de, ate, extra) {
  const pts = [de, ate, ...extra];
  const k = eixo === 'x' ? ['x', 'w', 'x0', 'x1', 'a'] : ['z', 'd', 'z0', 'z1', 'b'];
  for (const r of plan.rooms || []) pts.push(r[k[0]], r[k[0]] + r[k[1]]);
  for (const g of lista) pts.push(g.parede[k[2]], g.parede[k[3]]);
  const f = (g, s) => (eixo === 'x' ? alturaEm(g, s, perp) : alturaEm(g, perp, s));
  for (let i = 0; i < lista.length; i++) {
    for (let j = i + 1; j < lista.length; j++) {
      const da = f(lista[i], de) - f(lista[j], de);
      const db = f(lista[i], ate) - f(lista[j], ate);
      if (da * db < 0) pts.push(de + ((ate - de) * da) / (da - db));
    }
  }
  const ord = pts.filter((s) => s >= de - 1e-6 && s <= ate + 1e-6).sort((a, b) => a - b);
  return ord.filter((s, i) => i === 0 || s - ord[i - 1] > 0.004);
}

/**
 * O que um lado de cômodo ganha acima (e por fora) das paredes de sempre. Coordenadas (s, y): s ao longo da parede,
 * y absoluto. Devolve { alto: [{ agua, polys }] (parede interna do teto alto), pele: [polys] (fachada),
 * empena: [polys] (acima do pé-direito nos cômodos de forro reto) }.
 */
export function paredeComTelhado(plan, room, side, lista = todasAguas(plan)) {
  const e = roomEdges(room)[side];
  const andar = andarDe(room);
  const H = plan.height;
  const laje = plan.laje ?? 0.12;
  const half = plan.wallT / 2;
  const f = floorY(plan, andar);
  const teto = f + H;
  const n = e.normal.x || e.normal.z;
  const meio = e.line + (n * half) / 2;
  const fora = e.line - n * 0.08;
  const ponto = (s, p) => (e.axis === 'x' ? [s, p] : [p, s]);
  const furos = buracos(plan, e.axis, e.line);
  const semParede = vaosSemParede(plan, room, side).map((g) => ({ ...g, s0: e.from + g.start, s1: e.from + g.end }));
  const mudancas = [...furos, ...semParede].flatMap((o) => [o.s0, o.s1]);
  const pts = cortes(plan, lista, e.axis, meio, e.from, e.to, mudancas);
  const out = { alto: [], pele: [], empena: [] };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const s = (a + b) / 2;
    const g = aguaEm(lista, ...ponto(s, meio));
    const forro = (p) => (g ? alturaEm(g, ...ponto(p, meio)) - ESPESSURA : teto); // sem telhado em cima: até H
    const alto = room.teto === 'telhado';
    const vao = semParede.find((v) => s > v.s0 && s < v.s1);

    if (alto) {
      const vizinhoAlto = vao && vao.vizinho.teto === 'telhado';
      if (!vizinhoAlto) {
        // Grupo com vizinho de forro reto: a parede só existe do forro dele para cima.
        const y0 = vao ? teto : f;
        const furosAqui = [...furos];
        // Cômodo do mesmo grupo no andar de cima, do outro lado: aberto para ele.
        const emCima = !andar && (plan.rooms || []).find((o) => andarDe(o) === 1 && room.grupo && o.grupo === room.grupo && dentroDoComodo(o, ...ponto(s, fora)));
        if (emCima) furosAqui.push({ s0: a, s1: b, y0: floorY(plan, 1) - laje, y1: 99 });
        const polys = tirar(faixa(a, b, y0, forro(a), forro(b)), furosAqui);
        if (polys.length) out.alto.push({ agua: g || { a: 0, b: 0, c: teto + ESPESSURA }, polys });
      }
    }

    if (vao) continue;
    // Fachada e empenas: só onde o outro lado é ar livre.
    const dentro = tetoNoPonto(plan, lista, ...ponto(s, fora), andar);
    const base = andar ? f - laje : -0.06;
    const y0 = dentro === null ? base : Math.max(base, dentro);
    let ya;
    let yb;
    if (room.externo) {
      const topo = room.mureta === false ? (andar ? f : base) : f + Math.min(1, H);
      ya = yb = topo;
    } else if (!andar && (plan.rooms || []).some((o) => andarDe(o) === 1 && dentroDoComodo(o, ...ponto(s, e.line + n * 0.02)))) {
      ya = yb = teto; // o cômodo de cima faz daqui para cima
    } else if (g) {
      ya = forro(a);
      yb = forro(b);
    } else ya = yb = teto;
    const polys = tirar(faixa(a, b, y0, ya, yb), furos);
    if (!polys.length) continue;
    if (alto || room.externo) out.pele.push(...polys);
    else {
      for (const p of polys) {
        const baixo = recortar(p, [0, -1, teto]);
        const cima = recortar(p, [0, 1, -teto]);
        if (cheio(baixo)) out.pele.push(baixo);
        if (cheio(cima)) out.empena.push(cima);
      }
    }
  }
  return out;
}

/**
 * Bochechas: onde um telhado mais alto corta o de baixo e não há parede de cômodo fechando o degrau.
 * Devolve [{ eixo, linha, n, polys }] (n = lado de dentro do telhado de cima).
 */
export function bochechas(plan, lista = todasAguas(plan)) {
  const out = [];
  (plan.telhados || []).forEach((t, indice) => {
    // Só se fecha o que daria para dentro de casa; sacada e varanda ficam abertas.
    const vista = (x, z) => (plan.rooms || []).some((r) => !r.externo && dentroDoComodo(r, x, z))
      && !(plan.rooms || []).some((r) => r.externo && andarDe(r) === 1 && dentroDoComodo(r, x, z));
    for (const lado of ['n', 's', 'w', 'e']) {
      const e = roomEdges(t)[lado];
      const n = e.normal.x || e.normal.z;
      const ponto = (s, p) => (e.axis === 'x' ? [s, p] : [p, s]);
      const fora = e.line - n * 0.03;
      const dentro = e.line + n * 0.03;
      // Parede de cômodo nesta linha, do lado de dentro, já sobe até o telhado.
      const paredes = (plan.rooms || []).filter((r) => !r.externo).flatMap((r) => Object.values(roomEdges(r))
        .filter((o) => o.axis === e.axis && Math.abs(o.line - e.line) < 0.02 && (o.normal.x || o.normal.z) === n));
      const outras = lista.filter((g) => g.indice !== indice);
      const pts = cortes(plan, lista, e.axis, fora, e.from, e.to, paredes.flatMap((p) => [p.from, p.to]));
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const s = (a + b) / 2;
        if (paredes.some((p) => s > p.from && s < p.to)) continue;
        const cima = aguaEm(lista, ...ponto(s, dentro));
        const baixo = aguaEm(outras, ...ponto(s, fora));
        const interna = emComodoAlto(plan, ...ponto(s, fora)); // degrau entre telhados no meio de um cômodo alto
        if (!cima || cima.indice !== indice || !baixo || !(interna || contem(baixo.parede, ...ponto(s, dentro))) || !vista(...ponto(s, dentro))) continue;
        const topo = (p) => alturaEm(cima, ...ponto(p, e.line)) - ESPESSURA;
        const chao = (p) => alturaEm(baixo, ...ponto(p, e.line)) - ESPESSURA;
        const poly = [[a, Math.min(chao(a), topo(a))], [b, Math.min(chao(b), topo(b))], [b, topo(b)], [a, topo(a)]];
        if (cheio(poly)) out.push({ eixo: e.axis, linha: e.line, n, polys: [poly] });
      }
    }
  });
  return out;
}

/** Dentro de um cômodo interno de teto alto (ali o que passa por baixo do forro é visto de dentro). */
function emComodoAlto(plan, x, z) {
  return (plan.rooms || []).some((r) => !r.externo && r.teto === 'telhado' && dentroDoComodo(r, x, z));
}

/** Pontas com frontão: em duas águas as duas empenas; em quatro águas, os lados sem água que pedirem. */
function pontas(t) {
  if (t.tipo === 'uma-agua' || !t.frontao) return [];
  if (t.tipo === 'quatro-aguas') {
    const lista = planos(t);
    if (!lista.length) return [];
    return ['n', 's', 'w', 'e'].filter((k) => t.frontao[k] && !t.aguas[k]).map((k) => {
      const eixo = k === 'n' || k === 's' ? 'x' : 'z'; // direção da empena
      const [de, ate] = eixo === 'x' ? [t.x, t.x + t.w] : [t.z, t.z + t.d];
      const linha = { n: t.z, s: t.z + t.d, w: t.x, e: t.x + t.w }[k];
      const h = ([, [a, b, c]], s) => (eixo === 'x' ? a * s + b * linha + c : a * linha + b * s + c);
      const topo = (s) => Math.min(...lista.map((p) => h(p, s))) - ESPESSURA;
      const quebras = lista.flatMap((p, i) => lista.slice(i + 1).flatMap((q) => {
        const da = h(p, de) - h(q, de);
        const db = h(p, ate) - h(q, ate);
        return da * db < 0 ? [de + ((ate - de) * da) / (da - db)] : [];
      })).sort((a, b) => a - b);
      const sm = [de, ...quebras, ate].reduce((m, s) => (topo(s) > topo(m) + 1e-9 ? s : m), (de + ate) / 2);
      return {
        tipo: t.frontao[k], eixo, linha, fora: k === 'n' || k === 'w' ? -1 : 1, de, ate, topo, quebras, sm,
        y0: Math.min(...lista.map(([lado]) => t.aguas[lado].base)) - ESPESSURA, bei: t.beiral?.[k] || 0,
      };
    });
  }
  const eixo = t.eixo === 'z' ? 'x' : 'z'; // direção da empena
  const [de, ate] = t.eixo === 'z' ? [t.x, t.x + t.w] : [t.z, t.z + t.d];
  const sm = (de + ate) / 2;
  const y0 = t.base - ESPESSURA;
  const topo = (s) => y0 + t.inclinacao * Math.max(0, Math.min(s - de, ate - s));
  return ['inicio', 'fim'].filter((p) => t.frontao[p]).map((p) => ({
    tipo: t.frontao[p], eixo, de, ate, topo, quebras: [sm], sm, y0, fora: p === 'inicio' ? -1 : 1,
    linha: t.eixo === 'z' ? (p === 'inicio' ? t.z : t.z + t.d) : (p === 'inicio' ? t.x : t.x + t.w),
    bei: t.beiral?.[t.eixo === 'z' ? (p === 'inicio' ? 'n' : 's') : (p === 'inicio' ? 'w' : 'e')] || 0,
    simetrica: true,
  }));
}

/** Barras da tesoura aparente entre `de` e `ate`. */
function barrasDaTesoura({ de, ate, topo, quebras, sm, y0, simetrica }) {
  const y = y0 - 0.02;
  if (simetrica) {
    const cume = topo(sm) - 0.08;
    const q = (ate - de) / 4;
    return [
      [de, y, ate, y], [de, y, sm, cume], [sm, cume, ate, y], [sm, y, sm, cume],
      [sm, y, de + q, (y + cume) / 2], [sm, y, ate - q, (y + cume) / 2],
    ];
  }
  const alto = (s) => Math.max(y, topo(s) - 0.08);
  const nos = [de, ...quebras, ate];
  return [
    [de, y, ate, y],
    ...nos.slice(1).map((s, i) => [nos[i], alto(nos[i]), s, alto(s)]),
    [sm, y, sm, alto(sm)],
    ...[de, ate].filter((p) => Math.abs(p - sm) > 0.2).map((p) => [sm, y, (p + sm) / 2, alto((p + sm) / 2)]),
  ];
}

/**
 * Frontões: empena de ripas verticais ('madeira') ou tesoura aparente ('aberto') numa ponta do telhado.
 * Ripas: { eixo, linha, fora (-1|1), polys } em (s, y). Tesoura: { eixo, linha, fora, barras: [[s0, y0, s1, y1]] }.
 */
export function frontoes(plan, lista = todasAguas(plan)) {
  const ripas = [];
  const tesouras = [];
  (plan.telhados || []).forEach((t, indice) => {
    for (const ponta of pontas(t)) {
      const { tipo, eixo, linha, fora, de, ate, topo, quebras, y0, bei } = ponta;
      if (tipo === 'aberto') {
        tesouras.push({ eixo, linha: linha + fora * Math.max(0.09, bei - 0.12), fora, barras: barrasDaTesoura(ponta) });
        continue;
      }
      const furos = buracos(plan, eixo, linha);
      const polys = [];
      const outras = lista.filter((g) => g.indice !== indice);
      const soleiras = [{ de, ate, y: y0 }];
      const ponto = (s, p) => (eixo === 'x' ? [s, p] : [p, s]);
      for (let s = de + 0.02; s < ate - 0.04; s += 0.14) {
        const b = Math.min(ate - 0.02, s + 0.09);
        const c = (s + b) / 2;
        // Empena que cai no meio de um cômodo alto: a ripa (fachada) só começa em cima do telhado mais baixo,
        // nunca por baixo do forro dele; o degrau por dentro é fechado pela bochecha.
        const porFora = ponto(c, linha + fora * 0.03);
        const baixo = emComodoAlto(plan, ...porFora) ? aguaEm(outras, ...porFora) : null;
        const g = baixo || aguaEm(outras, ...ponto(c, linha - fora * 0.01));
        const chao = g ? Math.max(y0, alturaEm(g, ...ponto(c, linha))) : y0;
        if (baixo) {
          const u = soleiras.pop();
          if (u && s - u.de > 0.02) soleiras.push({ ...u, ate: Math.min(u.ate, s) });
          if (s + 0.14 < ate) soleiras.push({ de: s + 0.14, ate, y: y0 });
        }
        const nos = [s, ...quebras.filter((q) => s < q && q < b), b];
        for (let i = 1; i < nos.length; i++) polys.push(...tirar(faixa(nos[i - 1], nos[i], chao, topo(nos[i - 1]), topo(nos[i])), furos));
      }
      ripas.push({ eixo, linha, fora, polys, soleiras });
    }
  });
  return { ripas, tesouras };
}

/** Trechos de um lado de cômodo externo sem vizinho nem abertura (onde vai o guarda-corpo). */
export function bordasLivres(plan, room, side) {
  const e = roomEdges(room)[side];
  const oposto = { n: 's', s: 'n', w: 'e', e: 'w' }[side];
  const ocupado = openingsOnSide(plan, room, side).map((g) => [g.start, g.end]);
  for (const o of plan.rooms || []) {
    if (o === room || o.id === room.id || andarDe(o) !== andarDe(room)) continue;
    const v = roomEdges(o)[oposto];
    if (Math.abs(v.line - e.line) > 0.05) continue;
    ocupado.push([v.from - e.from, v.to - e.from]);
  }
  const livres = [];
  let c = 0;
  for (const [a, b] of ocupado.sort((x, y) => x[0] - y[0])) {
    if (a > c + 0.05) livres.push({ start: c, end: Math.min(a, e.to - e.from) });
    c = Math.max(c, b);
  }
  if (c < e.to - e.from - 0.05) livres.push({ start: c, end: e.to - e.from });
  return livres;
}
