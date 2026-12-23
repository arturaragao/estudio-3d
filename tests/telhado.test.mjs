import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { degrausDe, planBounds, sanitizePlan, setRoomRect, stairSteps, vaosSemParede, wallPieces } from '../src/floorplan.js';
import * as T from '../src/telhado.js';

const crua = JSON.parse(readFileSync(new URL('./casa-ficticia.json', import.meta.url), 'utf8'));
const plan = sanitizePlan(crua);
const aguas = T.todasAguas(plan);
const comodo = (id) => plan.rooms.find((r) => r.id === id);
const perto = (a, b, tol = 0.002) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b}`);

/** Ponto dentro de polígono convexo (qualquer sentido), sem contar a borda. */
function dentro(poly, u, v) {
  let sinal = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length];
    const c = (x1 - x0) * (v - y0) - (y1 - y0) * (u - x0);
    if (Math.abs(c) < 1e-9) return false;
    if (sinal && Math.sign(c) !== sinal) return false;
    sinal = Math.sign(c);
  }
  return true;
}
const quantos = (polys, u, v) => polys.filter((p) => dentro(p, u, v)).length;
const grade = (u0, u1, v0, v1, passo = 0.173) => {
  const out = [];
  for (let u = u0 + 0.0371; u < u1; u += passo) for (let v = v0 + 0.0419; v < v1; v += passo) out.push([u, v]);
  return out;
};

test('campos novos são preservados e limitados', () => {
  assert.equal(comodo('atelie').teto, 'telhado');
  assert.equal(comodo('atelie').grupo, 'vivo');
  assert.equal(comodo('subida').degraus.length, 13);
  assert.equal(comodo('deque').mureta, false);
  assert.equal(comodo('mirante').guarda, 'metal');
  assert.equal(plan.telhados.length, 3);
  assert.equal(plan.telhados[2].cai, 's');
  assert.deepEqual(plan.telhados[0].frontao, { inicio: 'madeira', fim: 'madeira' });
  assert.equal(plan.claraboias.length, 1);
  assert.deepEqual(plan.fachada.base, { m: 'pedra', c: '#a39a8c', altura: 0.75 });
  assert.equal(plan.esquadria, '#2b3a33');
  assert.equal(plan.fixtures.find((f) => f.id === 'col5').soco, false);
  assert.deepEqual(sanitizePlan(plan), plan, 'limpar de novo (salvar e reabrir) não perde nada');

  const exagero = sanitizePlan({
    rooms: [{ id: 'a', x: 0, z: 0, w: 3, d: 3, teto: 'vidro', guarda: 'vidro', degraus: Array.from({ length: 60 }, () => ({ x: 0, z: 0, w: 99, d: -1, h: 99 })) }],
    telhados: Array.from({ length: 20 }, (_, i) => ({ id: `t${i}`, w: 999, inclinacao: 99, base: -3, beiral: { n: 9 }, material: 'palha', cai: 'x' })),
    claraboias: [{ telhado: 'nao-existe', lado: 's' }, { telhado: 't0', lado: 'q' }],
    fachada: { base: { m: 'pedra', c: 'red' } },
    esquadria: 'preto',
  });
  assert.equal(exagero.rooms[0].teto, undefined);
  assert.equal(exagero.rooms[0].guarda, undefined);
  assert.equal(exagero.rooms[0].degraus.length, 40);
  assert.deepEqual(exagero.rooms[0].degraus[0], { x: 0, z: 0, w: 10, d: 0.05, h: 8 });
  assert.equal(exagero.telhados.length, 12);
  const t = exagero.telhados[0];
  assert.deepEqual([t.w, t.inclinacao, t.base, t.beiral.n, t.material], [40, 3, 0, 2, 'shingle']);
  assert.equal(exagero.claraboias, undefined);
  assert.equal(exagero.fachada, undefined);
  assert.equal(exagero.esquadria, undefined);
});

test('planta sem os campos novos fica como antes', () => {
  const velha = {
    height: 2.6,
    rooms: [
      { id: 'a', name: 'A', x: 0, z: 0, w: 4, d: 3 },
      { id: 'b', name: 'B', x: 4, z: 0, w: 3, d: 3, escada: true },
      { id: 'v', name: 'V', x: 0, z: 3, w: 4, d: 1.5, externo: true },
    ],
    openings: [{ id: 'j', kind: 'janela', x: 0, z: 1.5, width: 1.2, sill: 1, height: 1.2 }],
    fixtures: [{ id: 'f', kind: 'bloco', x: 1, z: 1, w: 0.5, d: 0.5, h: 0.9 }],
  };
  const p = sanitizePlan(velha);
  for (const k of ['telhados', 'claraboias', 'fachada', 'esquadria']) assert.equal(k in p, false, k);
  for (const r of p.rooms) for (const k of ['teto', 'grupo', 'degraus', 'mureta', 'guarda']) assert.equal(k in r, false, k);
  assert.equal('soco' in p.fixtures[0], false);
  assert.equal(planBounds(p).maxY, 2.6);
  assert.deepEqual(degrausDe(p, p.rooms[1]), stairSteps(p.rooms[1], 2.72));
  assert.deepEqual(vaosSemParede(p, p.rooms[2], 'n'), []);
  assert.deepEqual(wallPieces(p, p.rooms[0], 'w'), [
    { start: 0, end: 0.9, y0: 0, y1: 2.6 }, { start: 2.1, end: 3, y0: 0, y1: 2.6 },
    { start: 0.9, end: 2.1, y0: 0, y1: 1 }, { start: 0.9, end: 2.1, y0: 2.2, y1: 2.6 },
  ]);
  assert.deepEqual(T.aguasVisiveis(p), []);
});

test('altura do forro e da união num ponto', () => {
  perto(T.forroEm(plan, 7.5, 3.2), 3.05 + 0.62 * 3.2 - T.ESPESSURA); // cumeeira da principal
  perto(T.forroEm(plan, 7.5, 0.01), 3.05 + 0.0062 - T.ESPESSURA);
  perto(T.forroEm(plan, 2.35, 6), 4.5 + 0.55 * 1.85 - T.ESPESSURA); // cumeeira do cruzado, acima da principal ali
  perto(T.forroEm(plan, 4.4, 6), 3.05 + 0.62 * 0.4 - T.ESPESSURA); // fora das paredes do cruzado vale a principal
  assert.equal(T.forroEm(plan, 20, 20), null);
  perto(planBounds(plan).maxY, 4.5 + 0.55 * 1.85);
});

test('união recortada: nada visível por dentro de um telhado mais alto, sem buraco e sem face repetida', () => {
  const vis = T.aguasVisiveis(plan);
  const rect = (r, x, z) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
  for (const [x, z] of grade(-0.7, 11.1, -0.6, 9.5)) {
    const cobrem = vis.filter((g) => quantos(g.pecas, x, z));
    for (const g of cobrem) {
      assert.equal(quantos(g.pecas, x, z), 1, `pedaços repetidos da mesma água em ${x},${z}`);
      for (const o of aguas) {
        if (o.indice === g.indice || !rect(o.parede, x, z)) continue;
        assert.ok(T.alturaEm(o, x, z) <= T.alturaEm(g, x, z) + 1e-6, `água ${g.id}/${g.lado} atravessa ${o.id} em ${x},${z}`);
      }
    }
    // Todo ponto da casa continua coberto (menos a claraboia e o que a sacada recorta).
    const f = T.claraboiaRect(plan, plan.claraboias[0]);
    const claraboia = x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1;
    const mirante = x > 0.7 && x < 4 && z > 6.4 && z < 8.1;
    if (x > 0 && x < 10.4 && z > 0 && z < 6.4) assert.equal(cobrem.length > 0, !claraboia, `cobertura em ${x},${z}`);
    if (mirante) assert.ok(cobrem.every((g) => g.id === 't-frontao'), `outro telhado dentro do mirante em ${x},${z}`);
  }
});

test('o telhado principal continua inteiro sob o beiral do cruzado (ali não há parede por cima)', () => {
  const principal = T.aguasVisiveis(plan).find((g) => g.id === 't-maior' && g.lado === 's');
  for (const [x, z] of [[0.3, 5.5], [4.4, 6.2], [4.4, 5]]) assert.equal(quantos(principal.pecas, x, z), 1, `${x},${z}`);
  assert.equal(quantos(principal.pecas, 2.3, 6), 0); // dentro das paredes do cruzado
});

test('paredes do teto alto vão até o forro e abrem as janelas, inclusive a da empena', () => {
  const atelie = comodo('atelie');
  const r = T.paredeComTelhado(plan, atelie, 'e', aguas); // s = z, parede x = 10,4
  const polys = r.alto.flatMap((a) => a.polys);
  for (const [z, y] of grade(0, 6.4, 0, 5.2, 0.119)) {
    const forro = 3.05 + 0.62 * Math.min(z, 6.4 - z) - T.ESPESSURA;
    const janela = (z > 2.45 && z < 3.95 && y > 0.95 && y < 2.1) || (z > 2.65 && z < 3.75 && y > 3.05 && y < 4.05);
    assert.equal(quantos(polys, z, y), y < forro && !janela ? 1 : 0, `z=${z} y=${y}`);
  }
  // Na baixa (corte) a janela da empena não tapa a de baixo.
  const pecas = wallPieces(plan, atelie, 'e');
  assert.equal(pecas.filter((p) => p.y0 === 0 && p.y1 === 2.65 && p.start < 3.2 && p.end > 3.2).length, 0);
});

test('fachada fecha as empenas por fora, do chão ao forro, uma face só', () => {
  const topo = (z) => 3.05 + 0.62 * Math.min(z, 6.4 - z) - T.ESPESSURA;
  const lados = [
    { pares: [['subida', 'w'], ['copa', 'w'], ['sotao', 'w']],
      furo: (z, y) => (z > 4.95 && z < 5.85 && y < 2.1) || (z > 3.4 && z < 4.4 && y > 1.1 && y < 2.1) || (z > 3.25 && z < 3.95 && y > 3.21 && y < 4.01) },
    { pares: [['atelie', 'e']],
      furo: (z, y) => (z > 2.45 && z < 3.95 && y > 0.95 && y < 2.1) || (z > 2.65 && z < 3.75 && y > 3.05 && y < 4.05) },
  ];
  for (const l of lados) {
    const polys = l.pares.flatMap(([id, side]) => {
      const r = T.paredeComTelhado(plan, comodo(id), side, aguas);
      return [...r.pele, ...r.empena];
    });
    for (const [z, y] of grade(0, 6.4, 0, 5.2, 0.119)) {
      assert.equal(quantos(polys, z, y), y < topo(z) && !l.furo(z, y) ? 1 : 0, `${l.pares[0][0]} z=${z} y=${y}`);
    }
  }
});

test('grupo: sem parede entre cômodos; com vizinho de forro reto, só do forro dele para cima', () => {
  const atelie = comodo('atelie');
  const cheias = wallPieces(plan, atelie, 'w').filter((p) => p.y0 === 0 && p.y1 === 2.65);
  assert.ok(cheias.every((p) => p.end <= 2.801), 'o trecho do grupo (z 2,8..6,4) ficou sem parede');
  assert.equal(wallPieces(plan, comodo('copa'), 'e').length, 0);
  const alto = T.paredeComTelhado(plan, atelie, 'w', aguas).alto.flatMap((a) => a.polys);
  for (const p of alto) for (const [z, y] of p) if (z > 2.81) assert.ok(y >= 2.65 - 1e-9, `parede abaixo de H em z=${z}`);
  assert.equal(quantos(alto, 4, 3.0), 1);
  assert.equal(quantos(alto, 4, 1), 0);
});

test('bochechas fecham o degrau entre telhados só por cima de cômodo, nunca o mirante', () => {
  const b = T.bochechas(plan, aguas);
  for (const linha of [0.5, 4.2]) {
    const polys = b.filter((o) => o.eixo === 'z' && o.linha === linha).flatMap((o) => o.polys);
    assert.equal(quantos(polys, 5.03, 4.0), 1, `bochecha em x=${linha}`);
    assert.ok(polys.flat().every(([z]) => z <= 6.401), 'a lateral do mirante fica aberta');
  }
});

test('frontões: ripas recortam as janelas; tesoura só na ponta aberta', () => {
  const { ripas, tesouras } = T.frontoes(plan, aguas);
  assert.equal(ripas.length, 2);
  assert.equal(tesouras.length, 1);
  assert.equal(tesouras[0].barras.length, 6);
  const w = ripas.find((r) => r.linha === 10.4);
  const dentroDaJanela = w.polys.filter((p) => p.some(([z, y]) => z > 2.72 && z < 3.68 && y > 3.1 && y < 4.0));
  assert.equal(dentroDaJanela.length, 0);
});

test('telhado não atravessa cômodo alto: empena no meio dele só existe acima do telhado mais baixo', () => {
  const p = sanitizePlan({
    height: 2.6,
    rooms: [{ id: 'galpao', x: 0, z: 0, w: 8, d: 5, teto: 'telhado' }],
    telhados: [
      { id: 'alto', x: 0, z: 0, w: 5, d: 5, eixo: 'x', base: 3.9, inclinacao: 0.5, frontao: { fim: 'madeira' } },
      { id: 'baixo', x: 5, z: 0, w: 3, d: 5, eixo: 'x', base: 2.9, inclinacao: 0.25 },
    ],
  });
  const lista = T.todasAguas(p);
  const { ripas } = T.frontoes(p, lista);
  for (const poly of ripas[0].polys) for (const [z, y] of poly) assert.ok(y >= 2.9 + 0.25 * Math.min(z, 5 - z) - 1e-6, `ripa dentro do cômodo em z=${z} y=${y}`);
  assert.equal(ripas[0].soleiras.length, 0);
  const degrau = T.bochechas(p, lista).filter((b) => b.eixo === 'z' && b.linha === 5).flatMap((b) => b.polys);
  assert.equal(quantos(degrau, 2.37, 3.8), 1, 'o degrau entre os dois telhados fica fechado');
});

test('guarda-corpo só nas bordas livres e degraus explícitos no lugar dos retos', () => {
  const mirante = comodo('mirante');
  assert.deepEqual(T.bordasLivres(plan, mirante, 'n'), []); // porta-vidro e parede da casa
  assert.equal(T.bordasLivres(plan, mirante, 's').length, 1);
  const subida = comodo('subida');
  assert.equal(degrausDe(plan, subida).length, 13);
  assert.equal(degrausDe(plan, subida)[0].y, 0);
  const movida = setRoomRect(plan, 'subida', { x: 0.5 });
  perto(movida.rooms.find((r) => r.id === 'subida').degraus[0].x, subida.degraus[0].x + 0.5);
});

test('juntas em T: o vértice do vizinho entra na aresta', () => {
  const [a] = T.semJuntasEmT([[[0, 0], [2, 0], [2, 1], [0, 1]], [[1, 1], [2, 1], [2, 2], [1, 2]]]);
  assert.ok(a.some(([u, v]) => u === 1 && v === 1));
});
