import test from 'node:test';
import assert from 'node:assert/strict';
import { APTO_015, PLAN_PRESETS, atualizarProjeto } from '../src/plan-presets.js';
import { QUARTOS_015 } from '../src/apto-antigo.js';
import { sanitizePlan } from '../src/floorplan.js';
import { FURNITURE_CATALOG, sobrepostos } from '../src/geometry.js';

const NOVO = PLAN_PRESETS['apto-2q'];
const nomes = (l) => l.map((f) => f.name).sort();
/** Projeto como a 0.16.1 salvava. */
const salvo = () => ({ plan: sanitizePlan({ ...structuredClone(APTO_015), id: 'apto-2q' }), furniture: structuredClone(APTO_015.furniture).map((f, i) => ({ id: `s${i}`, ...f })) });
const acha = (l, nome) => l.find((f) => f.name === nome);
const comodo = (id) => NOVO.rooms.find((r) => r.id === id);
const dentro = (f, r) => f.x > r.x && f.x < r.x + r.w && f.z > r.z && f.z < r.z + r.d;

test('projeto da 0.16.1 sem mudanças ganha os quartos novos e mantém os ids', () => {
  const v = salvo();
  const copia = structuredClone(v);
  const n = atualizarProjeto(v.plan, v.furniture);
  assert.deepEqual(v, copia, 'não altera o que recebeu');
  assert.equal(n.aviso, 'quartos-novos');
  assert.deepEqual(nomes(n.furniture), nomes(NOVO.furniture));
  assert.deepEqual(n.plan.fixtures.map((f) => f.id).sort(), NOVO.fixtures.map((f) => f.id).sort());
  assert.equal(acha(n.furniture, 'Cama box casal').id, acha(v.furniture, 'Cama box casal').id);
  assert.equal(n.plan.openings.find((o) => o.id === 'jan-dorm-casal').z, 4.9);
  assert.equal(n.plan.rooms.find((r) => r.id === 'banho-social').faces.n.m, 'azulejo');
  const outra = atualizarProjeto(n.plan, n.furniture);
  assert.equal(outra.furniture, n.furniture, 'segunda vez não mexe');
  assert.equal(outra.aviso, undefined);
});

test('sala e cozinha não andam na passagem para os quartos novos', () => {
  const v = salvo();
  const n = atualizarProjeto(v.plan, v.furniture).furniture;
  const salas = ['cozinha', 'jantar', 'estar'].map(comodo);
  for (const f of v.furniture.filter((x) => salas.some((r) => dentro(x, r)) && x.kind !== 'arandela')) assert.deepEqual(n.find((x) => x.id === f.id), f);
  assert.equal(acha(n, 'Letreiro HO HO HO').id, acha(v.furniture, 'Arandela de quadrinhos').id);
});

const MUDANCAS = {
  mover: (f) => { f.x += 0.12; },
  girar: (f) => { f.rotY += 0.4; },
  recolorir: (f) => { f.color = '#123456'; },
  situacao: (f) => { f.status = 'remove'; },
};

test('mover, girar, recolorir ou marcar qualquer peça dos quartos: a escolha da pessoa vale', () => {
  for (const { name } of QUARTOS_015.furniture) {
    for (const [como, muda] of Object.entries(MUDANCAS)) {
      const v = salvo();
      const f = acha(v.furniture, name);
      muda(f);
      const n = atualizarProjeto(v.plan, v.furniture).furniture;
      assert.deepEqual(n.find((x) => x.id === f.id), f, `${como}: ${name}`);
      const parada = (x) => v.furniture.some((y) => y.id === x.id && y.x === x.x && y.z === x.z && y.kind === x.kind);
      assert.deepEqual(n.filter((x) => x.id !== f.id && !parada(x) && sobrepostos(x, f)).map((x) => x.name), [], `${como} ${name}: nada novo entra por cima`);
    }
  }
});

test('peça apagada não volta e as outras continuam', () => {
  for (const { name } of QUARTOS_015.furniture) {
    const v = salvo();
    const { id } = acha(v.furniture, name);
    v.furniture = v.furniture.filter((f) => f.id !== id);
    const n = atualizarProjeto(v.plan, v.furniture).furniture;
    assert.ok(!acha(n, name), `${name} não volta`);
    for (const f of v.furniture) assert.ok(n.some((x) => x.id === f.id) || f.name === 'Mesa do frigobar', `sem ${name}: ${f.name} continua`);
  }
});

test('peça da pessoa no banheiro ou na sacada segura o que bateria nela', () => {
  const v = salvo();
  const minha = [
    { id: 'm1', name: 'Cesto', kind: 'box', width: 0.5, depth: 0.5, height: 0.6, x: 3.5, z: 2.4, rotY: 0, color: '#aabbcc', status: 'build' },
    { id: 'm2', name: 'Planta grande', kind: 'planta', width: 0.5, depth: 0.5, height: 1.2, x: 9.0, z: 7.2, rotY: 0, color: '#4f7d4d', status: 'build' },
  ];
  v.furniture.push(...minha);
  const n = atualizarProjeto(v.plan, v.furniture);
  for (const m of minha) assert.deepEqual(n.furniture.find((f) => f.id === m.id), m);
  assert.ok(!acha(n.furniture, 'Box do banheiro social'));
  assert.ok(!n.plan.fixtures.some((f) => f.id === 'churrasqueira'));
  assert.ok(!acha(n.furniture, 'Porta da churrasqueira'), 'porta não fica solta sem a coluna');
});

test('cômodo com janela ou acabamento mexido guarda a mudança; os outros recebem', () => {
  const v = salvo();
  v.plan.openings.find((o) => o.id === 'jan-banho-suite').width = 0.8;
  v.plan.rooms.find((r) => r.id === 'servico').wall = 'salvia';
  v.plan.rooms.find((r) => r.id === 'dorm-01').floor = 'concrete';
  const n = atualizarProjeto(v.plan, v.furniture);
  assert.ok(n.plan.fixtures.some((f) => f.id === 'vaso-suite') && !acha(n.furniture, 'Vaso da suíte'));
  assert.ok(acha(n.furniture, 'Vaso do banheiro social'));
  assert.equal(n.plan.rooms.find((r) => r.id === 'servico').faces, undefined);
  assert.equal(n.plan.rooms.find((r) => r.id === 'dorm-01').floor, 'concrete');
  assert.equal(n.plan.openings.find((o) => o.id === 'jan-banho-suite').width, 0.8);
});

test('oferta pendente não mexe nos quartos; ao aceitar numa cópia da 0.16.1 eles entram', () => {
  const v = salvo();
  v.plan.salaPendente = 'moveis';
  const n = atualizarProjeto(v.plan, v.furniture);
  assert.equal(n.furniture, v.furniture);
  const s = atualizarProjeto({ ...v.plan, rev: NOVO.rev }, v.furniture, { forcar: true });
  assert.equal(s.aviso, 'sala-nova');
  assert.equal(s.plan.salaPendente, undefined);
  assert.deepEqual(nomes(s.furniture), nomes(NOVO.furniture));
});

test('preset: peças dentro do cômodo e no catálogo, sem ventilador de coluna', () => {
  assert.ok(!NOVO.furniture.some((f) => /ventilador/i.test(f.name + f.kind)));
  for (const id of ['banho-suite', 'banho-social', 'servico', 'dorm-casal', 'dorm-01', 'sacada']) {
    const r = comodo(id);
    const l = NOVO.furniture.filter((f) => dentro(f, r));
    assert.ok(l.length >= 6, id);
    for (const f of l) {
      const s = Math.abs(Math.sin(f.rotY));
      const c = Math.abs(Math.cos(f.rotY));
      const w = (f.width * c + f.depth * s) / 2;
      const d = (f.width * s + f.depth * c) / 2;
      assert.ok(f.x - w >= r.x + 0.035 && f.x + w <= r.x + r.w - 0.035 && f.z - d >= r.z + 0.035 && f.z + d <= r.z + r.d - 0.035, `${f.name} atravessa a parede`);
      assert.ok((f.elevation || 0) + f.height <= 2.701, `${f.name} passa do teto`);
      assert.ok(FURNITURE_CATALOG.some((k) => k.kind === f.kind), `${f.kind} fora do catálogo`);
    }
  }
});
