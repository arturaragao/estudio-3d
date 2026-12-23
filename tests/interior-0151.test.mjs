import test from 'node:test';
import assert from 'node:assert/strict';
import { toqueDuplo } from '../src/toque.js';
import { ajustarNivel } from '../src/ritmo.js';
import { PLAN_PRESETS, atualizarProjeto } from '../src/plan-presets.js';

const APTO = PLAN_PRESETS['apto-2q'];
const peca = (lista, kind) => lista.find((f) => f.kind === kind);

test('selecionar pede dois cliques seguidos no mesmo lugar', () => {
  const a = { x: 100, y: 100, t: 1000 };
  assert.equal(toqueDuplo(null, a), false, 'um clique só não seleciona');
  assert.equal(toqueDuplo(a, { x: 102, y: 101, t: 1250 }), true);
  assert.equal(toqueDuplo(a, { x: 102, y: 101, t: 1700 }), false, 'devagar demais');
  assert.equal(toqueDuplo(a, { x: 120, y: 100, t: 1250 }), false, 'em outro lugar');
  assert.equal(toqueDuplo(a, { x: 120, y: 100, t: 1250 }, true), true, 'o dedo tem mais folga');
});

test('luz suave: só baixa a qualidade com lentidão seguida', () => {
  const rodar = (e, dt, n) => { for (let i = 0; i < n; i++) e = ajustarNivel(e, dt); return e; };
  const ini = { nivel: 2, media: 16, lentos: 0 };
  assert.equal(rodar(ini, 16.7, 1000).nivel, 2);
  assert.equal(ajustarNivel(ini, 5000), ini, 'aba parada não conta');
  assert.equal(rodar(rodar(ini, 60, 5), 16, 100).nivel, 2, 'engasgo curto não conta');
  assert.equal(rodar(ini, 40, 80).nivel, 1);
  assert.equal(rodar(ini, 40, 1000).nivel, 0);
});

test('TV paralela ao painel e encostada nele', () => {
  const tv = peca(APTO.furniture, 'tv-articulada'), painel = peca(APTO.furniture, 'painel-liso');
  assert.equal(tv.rotY, painel.rotY);
  const folga = tv.x - tv.depth / 2 - (painel.x + painel.depth / 2);
  assert.ok(folga >= 0 && folga < 0.005, `folga ${folga}`);
});

test('projeto da 0.15.0: só a TV de fábrica é endireitada; o que a pessoa mudou fica', () => {
  const plan = structuredClone(APTO);
  const salvo = () => APTO.furniture.map((f, i) => ({ ...f, id: `m${i}`, ...(f.kind === 'tv-articulada' ? { x: 6.64, z: 5.11, rotY: 1.471, color: '#333333' } : f.kind === 'painel-liso' ? { color: '#66574f' } : {}) }));
  const lista = salvo(), r = atualizarProjeto(plan, lista);
  assert.equal(r.aviso, undefined);
  assert.equal(r.furniture.length, lista.length);
  const tv = peca(r.furniture, 'tv-articulada');
  assert.deepEqual([tv.x, tv.z, tv.rotY, tv.color, tv.id], [6.556, 5.11, Math.PI / 2, '#333333', peca(lista, 'tv-articulada').id]);
  r.furniture.forEach((f, i) => { if (!['tv-articulada', 'painel-liso'].includes(f.kind)) assert.equal(f, lista[i]); });
  assert.equal(atualizarProjeto(plan, r.furniture).furniture, r.furniture, 'uma vez só');
  const mexida = salvo(); peca(mexida, 'tv-articulada').x = 6.7;
  assert.equal(atualizarProjeto(plan, mexida).furniture, mexida);
});
