// Telhado de quatro águas: geometria pura, com plantas inventadas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planBounds, sanitizePlan } from '../src/floorplan.js';
import * as T from '../src/telhado.js';

const E = T.ESPESSURA;
const perto = (a, b, tol = 0.002) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);
const agua = (base, inclinacao) => ({ base, inclinacao });
const igual = { n: agua(3, 0.5), s: agua(3, 0.5), w: agua(3, 0.5), e: agua(3, 0.5) };
const quatro = (extra = {}) => ({ id: 'q', tipo: 'quatro-aguas', x: 0, z: 0, w: 10, d: 6, beiral: { n: 0.4, s: 0.4, w: 0.4, e: 0.4 }, aguas: igual, ...extra });
const planta = (telhados, extra = {}) => sanitizePlan({
  id: 'p', height: 2.7, wallT: 0.14, telhados,
  rooms: [{ id: 'sala', name: 'Sala', x: 0, z: 0, w: 10, d: 6, teto: 'telhado' }], openings: [], ...extra,
});
/** Altura que o telhado deve ter: a menor entre as águas presentes. */
const esperada = (t, x, z) => Math.min(...Object.entries(t.aguas).map(([k, a]) => a.base + a.inclinacao * { n: z - t.z, s: t.z + t.d - z, w: x - t.x, e: t.x + t.w - x }[k]));

function dentro(poly, u, v) {
  let sinal = 0;
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = poly[i];
    const [c, d] = poly[(i + 1) % poly.length];
    const s = Math.sign((c - a) * (v - b) - (d - b) * (u - a));
    if (s && sinal && s !== sinal) return false;
    sinal ||= s;
  }
  return true;
}

/** Em cada ponto da grade há exatamente um pedaço visível, na altura `altura(x, z)`. */
function cobre(plan, [x0, x1, z0, z1], altura) {
  const visiveis = T.aguasVisiveis(plan);
  for (let x = x0 + 0.0713; x < x1; x += 0.3171) {
    for (let z = z0 + 0.0531; z < z1; z += 0.2933) {
      const acima = visiveis.filter((g) => g.pecas.some((p) => dentro(p, x, z)));
      assert.equal(acima.length, 1, `(${x.toFixed(3)}, ${z.toFixed(3)}) coberto ${acima.length} vezes`);
      perto(T.alturaEm(acima[0], x, z), altura(x, z), 1e-6);
    }
  }
}

test('quatro águas: alturas em pontos conhecidos, cumeeira, espigão e beiral', () => {
  const lista = T.todasAguas(planta([quatro()]));
  assert.equal(lista.length, 4);
  const h = (x, z) => T.forroEm(lista, x, z) + E;
  perto(h(5, 3), 4.5); // meio
  perto(h(3, 3), 4.5); // ponta da cumeeira
  perto(h(7, 3), 4.5);
  perto(h(1, 3), 3.5); // água do lado oeste
  perto(h(5, 1), 3.5); // água do lado norte
  perto(h(2, 2), 4); // em cima do espigão
  perto(h(0, 0), 3); // canto da parede
  assert.equal(T.forroEm(lista, -0.2, 3), null, 'beiral não é forro');
  perto(planBounds(planta([quatro()])).maxY, 4.5);
});

test('quatro águas: cobre o retângulo e o beiral uma vez só, mesmo com bases e inclinações diferentes', () => {
  const t = quatro({ aguas: { n: agua(3, 0.6), s: agua(3.3, 0.4), w: agua(2.8, 0.9), e: agua(3.1, 0.35) } });
  cobre(planta([t]), [-0.4, 10.4, -0.4, 6.4], (x, z) => esperada(t, x, z));
  const cume = planBounds(planta([t])).maxY;
  for (let x = 0; x <= 10; x += 0.25) for (let z = 0; z <= 6; z += 0.25) assert.ok(esperada(t, x, z) <= cume + 1e-6);
});

test('lados sem água: só norte e sul é o duas águas; só um lado é uma água no retângulo todo', () => {
  const duas = quatro({ aguas: { n: agua(3, 0.5), s: agua(3, 0.5) } });
  const a = T.todasAguas(planta([duas]));
  const b = T.todasAguas(planta([{ id: 'r', x: 0, z: 0, w: 10, d: 6, eixo: 'x', base: 3, inclinacao: 0.5 }]));
  for (let x = 0.1; x < 10; x += 0.7) for (let z = 0.1; z < 6; z += 0.45) perto(T.forroEm(a, x, z), T.forroEm(b, x, z), 1e-6);
  cobre(planta([duas]), [-0.4, 10.4, -0.4, 6.4], (x, z) => esperada(duas, x, z));
  const uma = quatro({ aguas: { w: agua(3, 0.2) } });
  cobre(planta([uma]), [-0.4, 10.4, -0.4, 6.4], (x, z) => 3 + 0.2 * x);
});

test('união com um duas águas: vale o mais alto e nada se repete por dentro das paredes', () => {
  const t = quatro();
  const outro = { id: 'r', x: 3, z: -0.0, w: 4, d: 6, eixo: 'z', base: 3.6, inclinacao: 0.6 };
  const plan = planta([t, outro]);
  const alturaDoOutro = (x) => 3.6 + 0.6 * Math.min(x - 3, 7 - x);
  const alto = (x, z) => (x > 3 && x < 7 ? Math.max(esperada(t, x, z), alturaDoOutro(x)) : esperada(t, x, z));
  cobre(plan, [0, 10, 0, 6], alto);
  perto(T.forroEm(plan, 5, 3), 4.8 - E);
  perto(T.forroEm(plan, 3.2, 3), 4.5 - E);
  cobre(planta([outro, t]), [0, 10, 0, 6], alto); // a ordem na planta não muda o resultado
});

test('paredes sobem até o telhado, abrem a janela e a empena do lado sem água ganha o frontão', () => {
  const t = quatro({ aguas: { n: agua(2.9, 0.5), s: agua(2.9, 0.5), e: agua(2.9, 0.5) }, frontao: { w: 'madeira', e: 'madeira', n: 'aberto' } });
  const plan = planta([t], { openings: [{ id: 'j', kind: 'janela', x: 0, z: 3, width: 1.2, height: 0.8, sill: 2.8 }] });
  assert.deepEqual(plan.telhados[0].frontao, { n: null, s: null, w: 'madeira', e: null }, 'só em lado sem água');
  const oeste = T.paredeComTelhado(plan, plan.rooms[0], 'w');
  const topo = (s, polys) => Math.max(...polys.flat().filter(([u]) => Math.abs(u - s) < 1e-6).map(([, y]) => y));
  perto(topo(3, oeste.pele), 2.9 + 0.5 * 3 - E); // bico da empena
  perto(topo(0, oeste.pele), 2.9 - E);
  assert.ok(!oeste.pele.some((p) => dentro(p, 3.01, 3.1)), 'a janela fica aberta');
  const leste = T.paredeComTelhado(plan, plan.rooms[0], 'e');
  perto(topo(3, leste.pele), 2.9 - E + 0.5 * 0.035); // lado com água: acaba no beiral (altura na face de dentro)
  const { ripas, tesouras } = T.frontoes(plan);
  assert.equal(ripas.length, 1);
  assert.equal(tesouras.length, 0);
  assert.equal(ripas[0].linha, 0);
  perto(Math.max(...ripas[0].polys.flat().map(([, y]) => y)), 2.9 + 0.5 * 3 - E);
  for (const [s, y] of ripas[0].polys.flat()) assert.ok(y <= 2.9 + 0.5 * Math.min(s, 6 - s) - E + 1e-6, 'ripa não fura o telhado');
  const aberta = planta([quatro({ aguas: { n: agua(2.9, 0.5), s: agua(2.9, 0.5) }, frontao: { e: 'aberto' } })]);
  const [tesoura] = T.frontoes(aberta).tesouras;
  assert.ok(tesoura.barras.length >= 4 && tesoura.barras.flat().every(Number.isFinite));
});

test('claraboia: cabe numa água, não atravessa o espigão nem vale em lado sem água', () => {
  const claraboia = (lado, pos) => ({ telhado: 'q', lado, pos, altura: 0.6, largura: 0.8, comprimento: 1 });
  const plan = planta([quatro()], { claraboias: [claraboia('n', 5), claraboia('n', 0.9)] });
  assert.ok(T.claraboiaRect(plan, plan.claraboias[0]));
  assert.equal(T.claraboiaRect(plan, plan.claraboias[1]), null);
  const norte = T.aguasVisiveis(plan).find((g) => g.lado === 'n');
  assert.equal(norte.furos.length, 1);
  assert.ok(!norte.pecas.some((p) => dentro(p, 5, 1.2)), 'o vão da claraboia fica aberto');
  const semLado = planta([quatro({ aguas: { n: agua(3, 0.5), s: agua(3, 0.5) } })], { claraboias: [claraboia('w', 3)] });
  assert.equal(semLado.claraboias, undefined);
});

test('sanitização: limites, material, telhado sem água nenhuma e planta sem o tipo novo', () => {
  const plan = planta([quatro({ w: 900, material: 'palha', aguas: { n: agua(-4, 90), s: {}, x: agua(1, 1), w: null } }), quatro({ id: 'vazio', aguas: {} }), quatro({ id: 'sem', aguas: undefined })]);
  assert.equal(plan.telhados.length, 1);
  const [t] = plan.telhados;
  assert.equal(t.w, 40);
  assert.equal(t.material, 'shingle');
  assert.deepEqual(t.aguas, { n: { base: 0, inclinacao: 3 }, s: { base: 2.8, inclinacao: 0.4 } });
  const antigo = planta([{ id: 'r', x: 0, z: 0, w: 10, d: 6, base: 3, inclinacao: 0.5 }]).telhados[0];
  assert.equal(antigo.tipo, 'duas-aguas');
  assert.ok(!('aguas' in antigo));
  assert.deepEqual(sanitizePlan(planta([quatro()])), planta([quatro()]), 'ida e volta não muda');
});

test('sacada sob o telhado do próprio andar não abre buraco nele', () => {
  const plan = sanitizePlan({
    id: 'p', height: 2.7, laje: 0.12, wallT: 0.14, openings: [],
    telhados: [{ id: 'q', tipo: 'quatro-aguas', x: 0, z: 0, w: 8, d: 6, aguas: { n: agua(4.6, 0.1), s: agua(4.6, 0.1), w: agua(4.6, 0.1), e: agua(4.6, 0.1) } }],
    rooms: [
      { id: 't', name: 'T', x: 0, z: 0, w: 8, d: 6 },
      { id: 'c', name: 'C', x: 0, z: 0, w: 8, d: 4.5, andar: 1, teto: 'telhado' },
      { id: 's', name: 'S', x: 2, z: 4.5, w: 3, d: 1.5, andar: 1, externo: true },
    ],
  });
  cobre(plan, [0, 8, 0, 6], (x, z) => 4.6 + 0.1 * Math.min(x, 8 - x, z, 6 - z));
});
