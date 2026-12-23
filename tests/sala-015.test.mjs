import assert from 'node:assert/strict';
import test from 'node:test';
import { ANTES_014, APTO_014, ESBOCO } from '../src/apto-antigo.js';
import { arestasDaUniao } from '../src/arestas.js';
import { guardarCopia, listarCopias } from '../src/copias.js';
import { sanitizePlan } from '../src/floorplan.js';
import { computeSunPosition, FURNITURE_CATALOG, runErgonomicsChecks, sobrepostos, WALL_LIFT } from '../src/geometry.js';
import { atualizarProjeto, PLAN_PENDING, PLAN_PRESETS, APTO_015 } from '../src/plan-presets.js';
import { planta2dSVG } from '../src/planta2d.js';

const NOVO = PLAN_PRESETS['apto-2q'];
const itens = () => NOVO.furniture.map((f, i) => ({ id: `n${i}`, ...f }));

/** Projeto como a 0.14.0 salvava: cômodos, aberturas e móveis de fábrica daquela versão. */
function antigo() {
  const plan = sanitizePlan({ ...structuredClone(APTO_015), id: 'apto-2q', rev: 0, giroSol: 0 });
  for (const r of APTO_014.rooms) Object.assign(plan.rooms.find((x) => x.id === r.id), r);
  for (const o of APTO_014.openings) {
    const x = plan.openings.find((y) => y.id === o.id);
    delete x.fechada;
    delete x.aberta;
    Object.assign(x, o);
  }
  for (const r of plan.rooms) if (r.floor === 'assoalho') r.floor = 'wood-light';
  plan.fixtures = [
    ...plan.fixtures.filter((f) => !/^(pilar|coluna|azulejo-c|meio|nicho)/.test(f.id)),
    ...APTO_014.fixtures.map((id) => ({ id, kind: 'balcao', name: id, x: 6, z: 0.1, w: 1, d: 0.5, h: 0.8, color: '#ffffff' })),
  ];
  return { plan, furniture: APTO_014.furniture.map((f, i) => ({ id: `v${i}`, ...f })) };
}
const nomes = (l) => l.map((f) => f.name).sort();

test('contorno da união não risca emenda entre caixas encostadas', () => {
  const c = (x0, x1, z0 = 0, z1 = 1) => ({ x0, x1, y0: 0, y1: 1, z0, z1 });
  const arestas = (l) => arestasDaUniao(l).length / 6; // dois pontos de três números
  assert.equal(arestas([c(0, 1)]), 12);
  assert.equal(arestas([c(0, 1), c(1, 2)]), 12);
  assert.equal(arestas([c(0, 2), c(0, 1, 1, 2)]), 18);
});

test('preset novo: nenhum móvel atravessa outro nem a parede', () => {
  const l = itens();
  const bate = [];
  l.forEach((a, i) => l.slice(i + 1).forEach((b) => { if (sobrepostos(a, b)) bate.push(`${a.name} × ${b.name}`); }));
  assert.deepEqual(bate, []);
  const meia = NOVO.wallT / 2;
  const [estar, cozinha] = ['estar', 'cozinha'].map((id) => NOVO.rooms.find((r) => r.id === id));
  for (const f of l.filter((x) => x.x > estar.x && x.z < estar.z + estar.d)) {
    const s = Math.abs(Math.sin(f.rotY));
    const c = Math.abs(Math.cos(f.rotY));
    const w = (f.width * c + f.depth * s) / 2;
    const d = (f.width * s + f.depth * c) / 2;
    assert.ok(f.x + w <= estar.x + estar.w - meia + 0.021, `${f.name} passa da parede do sofá`);
    assert.ok(f.z - d >= cozinha.z + meia - 0.021, `${f.name} passa da parede da cozinha`);
    if (f.z > estar.z) assert.ok(f.x - w >= estar.x + meia - 0.021, `${f.name} passa da parede da TV`);
  }
});

test('cada tipo novo está no catálogo com medidas e aparece na planta 2D', () => {
  const kinds = new Set(['box', ...FURNITURE_CATALOG.map((c) => c.kind)]); // 'box': bloco genérico dos quartos
  assert.deepEqual([...new Set(NOVO.furniture.map((f) => f.kind))].filter((k) => !kinds.has(k)), []);
  assert.ok(FURNITURE_CATALOG.every((c) => c.width > 0 && c.depth > 0 && c.height > 0 && /^#[0-9a-f]{6}$/i.test(c.color)));
  assert.equal(new Set(FURNITURE_CATALOG.map((c) => c.id)).size, FURNITURE_CATALOG.length, 'id repetido no catálogo');
  assert.equal(WALL_LIFT['aereo-vidro'], 1.42);
  const plan = sanitizePlan(structuredClone(NOVO));
  const vazio = planta2dSVG(plan, []).svg;
  for (const f of itens()) {
    const svg = planta2dSVG(plan, [f]).svg;
    assert.ok(svg.length > vazio.length + 60, `${f.kind} sem símbolo`);
    assert.ok(!/NaN|undefined/.test(svg), `${f.kind} com número inválido`);
  }
});

test('tapete, peça no alto e objeto no nicho não contam como colisão; bloco no chão conta', () => {
  const m = (o) => ({ id: o.kind, name: o.kind, x: 0, z: 0, rotY: 0, width: 1, depth: 0.6, height: 0.8, ...o });
  assert.equal(sobrepostos(m({ kind: 'rack' }), m({ kind: 'tapete-borda', height: 0.012 })), false);
  assert.equal(sobrepostos(m({ kind: 'balcao-gavetoes' }), m({ kind: 'aereo-vidro' })), false);
  assert.equal(sobrepostos(m({ kind: 'armario-vidro', height: 2.5 }), m({ kind: 'garrafas', width: 0.3, depth: 0.1 })), false);
  assert.equal(sobrepostos(m({ kind: 'rack' }), m({ kind: 'sofa-3' })), true);
  assert.ok(!JSON.stringify(runErgonomicsChecks(itens())).includes('NaN'));
});

test('sol gira com a planta: a sacada recebe o sol do lado certo', () => {
  const norte = computeSunPosition(-25, -50, 6, 12).direction;
  const giro = computeSunPosition(-25, -50, 6, 12, NOVO.giroSol).direction;
  assert.ok(norte.z < 0, 'sem giro, o norte fica no alto da planta');
  assert.ok(giro.z > 0, 'com o giro, o sol do meio-dia de junho entra pela sacada (+z)');
  assert.ok(Math.abs(Math.hypot(norte.x, norte.z) - Math.hypot(giro.x, giro.z)) < 1e-6);
  assert.equal(norte.y, giro.y);
});

test('limpeza da planta guarda os campos novos e recusa lixo', () => {
  const p = sanitizePlan(structuredClone(NOVO));
  assert.equal(p.rev, NOVO.rev);
  assert.equal(p.giroSol, 158);
  assert.equal(p.openings.find((o) => o.id === 'porta-entrada').fechada, true);
  assert.equal(p.openings.find((o) => o.id === 'porta-sacada').aberta, 'start');
  const lixo = sanitizePlan({ rooms: [{ id: 'a' }], giroSol: 'x', rev: 'y', lights: [{ kind: 'trilho', spots: 999 }] });
  assert.ok(!('giroSol' in lixo) && !('rev' in lixo));
  assert.equal(lixo.lights[0].spots, 12);
});

test('projeto salvo sem mudanças vira a sala nova inteira, mantendo os ids', () => {
  const v = antigo();
  const copia = structuredClone(v);
  const n = atualizarProjeto(v.plan, v.furniture);
  assert.deepEqual(v, copia, 'não altera o que recebeu');
  assert.deepEqual(nomes(n.furniture), nomes(NOVO.furniture));
  assert.equal(n.furniture.find((f) => f.name === 'Sofá com capa e almofadas').id, v.furniture.find((f) => f.name === 'Sofá com capa e manta').id);
  assert.equal(n.plan.rooms.find((r) => r.id === 'estar').w, 3);
  assert.deepEqual(n.plan.fixtures.map((f) => f.id).sort(), NOVO.fixtures.map((f) => f.id).sort());
  assert.equal(n.plan.lights.length, NOVO.lights.length);
  const outraVez = atualizarProjeto(n.plan, n.furniture);
  assert.equal(outraVez.plan, n.plan, 'segunda vez não mexe');
  assert.equal(outraVez.furniture, n.furniture);
});

test('móvel mexido, recolorido, criado ou apagado continua como a pessoa deixou', () => {
  const v = antigo();
  const pega = (nome) => v.furniture.find((f) => f.name === nome);
  pega('Sofá com capa e manta').z -= 0.4;
  pega('Rack branco').color = '#123456';
  v.furniture = v.furniture.filter((f) => f.name !== 'Mesa de jantar');
  v.furniture.push({ id: 'meu', name: 'Poltrona', kind: 'poltrona', width: 0.8, depth: 0.8, height: 0.9, x: 7.6, z: 3.4, rotY: 0, color: '#aabbcc', status: 'build' });
  const zSofa = pega('Sofá com capa e manta').z;
  const n = atualizarProjeto(v.plan, v.furniture).furniture;
  const acha = (nome) => n.find((f) => f.name === nome);
  assert.equal(acha('Sofá com capa e manta').z, zSofa);
  assert.ok(!acha('Sofá com capa e almofadas'), 'não duplica o sofá');
  assert.equal(acha('Rack branco').color, '#123456');
  assert.ok(!acha('Porta-retrato dourado do rack'), 'acessório não entra em rack mexido');
  assert.ok(!acha('Mesa de jantar'), 'apagado não volta');
  assert.deepEqual(acha('Poltrona'), v.furniture.at(-1));
});

test('cômodo mexido: sala editada fica como está; outro cômodo editado não perde luz nem peça', () => {
  const v = antigo();
  v.plan.rooms.find((r) => r.id === 'estar').w = 3.5;
  const n = atualizarProjeto(v.plan, v.furniture);
  assert.equal(n.plan.rooms.find((r) => r.id === 'estar').w, 3.5);
  assert.deepEqual(n.plan.fixtures, v.plan.fixtures);
  assert.deepEqual(nomes(n.furniture), nomes(v.furniture));

  const o = antigo();
  const luz = (p, id) => p.lights.find((l) => l.room === id);
  const banho = o.plan.rooms.find((r) => /^banho/.test(r.id)).id;
  o.plan.rooms = o.plan.rooms.filter((r) => r.id !== banho);
  o.plan.lights = o.plan.lights.filter((l) => l.room !== banho);
  luz(o.plan, 'dorm-01').x += 0.3;
  o.plan.rooms.find((r) => r.id === 'cozinha').wall = 'salvia';
  const m = atualizarProjeto(o.plan, o.furniture).plan;
  assert.equal(luz(m, banho), undefined, 'luz de cômodo apagado não volta');
  assert.equal(luz(m, 'dorm-01').x, luz(o.plan, 'dorm-01').x);
  assert.equal(m.rooms.find((r) => r.id === 'cozinha').wall, 'salvia', 'cor escolhida fica');
  assert.equal(m.rooms.find((r) => r.id === 'cozinha').w, 4.07);
});

test('outra planta ou projeto sem planta passa direto', () => {
  const f = [{ id: 'a', name: 'Mesa' }];
  for (const plan of [undefined, null, { id: 'minha', rooms: [] }]) assert.equal(atualizarProjeto(plan, f).furniture, f);
  assert.equal(PLAN_PENDING['apto-2q'].length, 3);
});

/** Projeto das versões 0.4/0.5: seis peças genéricas, sem luminárias. */
function esboco() {
  const { plan } = antigo();
  plan.lights = [];
  const base = { status: 'keep', color: '#c4aa8c' };
  const medidas = [[2.1, 1, 0.85], [1.6, 0.4, 0.45], [1.3, 0.9, 0.76], [1.58, 1.98, 0.55], [2.2, 0.6, 2.3], [1.2, 0.6, 0.75]];
  const kinds = ['sofa-3', 'escrivaninha', 'mesa-6', 'cama-casal', 'armario', 'escrivaninha'];
  return { plan, furniture: ESBOCO.map((e, i) => ({ ...base, width: medidas[i][0], depth: medidas[i][1], height: medidas[i][2], id: `e${i}`, name: e.nomes[0], kind: kinds[i], x: e.x, z: e.z, rotY: e.rotY })) };
}

test('esboço de seis móveis intacto vira o apartamento completo, com luminárias', () => {
  const v = esboco();
  const n = atualizarProjeto(v.plan, v.furniture);
  assert.equal(n.aviso, 'sala-nova');
  assert.deepEqual(nomes(n.furniture), nomes(NOVO.furniture));
  assert.equal(n.plan.lights.length, NOVO.lights.length);
});

test('esboço já mexido e regravado pelas versões seguintes também recebe a sala nova', () => {
  const v = esboco();
  Object.assign(v.furniture[0], { name: 'Sofá com capa e manta', kind: 'sofa-capa', color: '#aebccd' }); // 0.8 trocou o modelo no lugar
  Object.assign(v.furniture[2], { name: 'Mesa de jantar', kind: 'mesa-toalha', x: 7.5, z: 3.1, width: 1.47, depth: 0.87 }); // a pessoa arrastou a mesa
  const n = atualizarProjeto(v.plan, v.furniture).furniture;
  assert.ok(n.some((f) => f.name === 'Sofá com capa e almofadas' && f.id === 'e0'));
  const mesa = n.find((f) => f.name === 'Mesa de jantar');
  assert.deepEqual([mesa.x, mesa.z, mesa.id], [7.5, 3.1, 'e2'], 'mesa fica onde a pessoa pôs');
  const cadeiras = n.filter((f) => f.name === 'Cadeira de jantar');
  assert.equal(cadeiras.length, 4, 'mesa não fica sem cadeiras');
  assert.ok(cadeiras.every((c) => Math.hypot(c.x - mesa.x, c.z - mesa.z) < 0.9));
  assert.ok(['Geladeira inox com ímãs', 'Balcão da cozinha', 'Bancada de granito com cuba'].every((x) => n.some((f) => f.name === x)));
});

test('móveis nas posições de fábrica da 0.6 à 0.8 também são reconhecidos', () => {
  const v = antigo();
  for (const [k, antes] of Object.entries(ANTES_014)) Object.assign(v.furniture[k], antes[0]);
  const n = atualizarProjeto(v.plan, v.furniture);
  assert.deepEqual(nomes(n.furniture), nomes(NOVO.furniture));
});

// ---------- Proteção do projeto da pessoa ----------
const acha = (l, nome) => l.filter((f) => f.name === nome);

test('projeto vazio ou quase vazio não ganha móvel nenhum; só com o botão', () => {
  const casos = {
    vazio: [],
    'só a mesa': APTO_014.furniture.filter((f) => f.name === 'Mesa de jantar'),
    'sofá e rack': APTO_014.furniture.filter((f) => /^(Sofá|Rack)/.test(f.name)),
    'escrivaninha do catálogo': [{ name: 'Escrivaninha', kind: 'escrivaninha', width: 1.4, depth: 0.65, height: 0.75, x: 5, z: 6.9, rotY: 0, color: '#c8b69d', status: 'keep' }],
    'esboço com peça a mais': [...esboco().furniture, { name: 'Poltrona', kind: 'poltrona', width: 0.8, depth: 0.8, height: 0.9, x: 7, z: 5, rotY: 0, color: '#aabbcc', status: 'keep' }],
  };
  for (const [nome, moveis] of Object.entries(casos)) {
    const { plan } = antigo();
    const furniture = moveis.map((f, i) => ({ id: `q${i}`, ...f }));
    const n = atualizarProjeto(plan, furniture);
    assert.equal(n.aviso, 'moveis', nome);
    assert.deepEqual(n.furniture, furniture, `${nome}: móveis intocados`);
    assert.deepEqual(n.plan.rooms, plan.rooms, `${nome}: planta intocada`);
    assert.deepEqual(n.plan.fixtures, plan.fixtures, `${nome}: cozinha antiga continua lá`);
    const limpo = sanitizePlan(n.plan);
    assert.equal(limpo.salaPendente, 'moveis', 'a oferta sobrevive ao salvar');
    assert.equal(atualizarProjeto(limpo, furniture).furniture, furniture, 'reabrir não insiste');
    const s = atualizarProjeto(limpo, furniture, { forcar: true });
    assert.equal(s.aviso, 'sala-nova');
    assert.ok(!('salaPendente' in s.plan));
    assert.ok(s.furniture.length > 60, `${nome}: ${s.furniture.length}`);
    assert.equal(new Set(s.furniture.filter((f) => f.id).map((f) => f.id)).size, furniture.length, `${nome}: nenhuma peça da pessoa some`);
    assert.equal(acha(s.furniture, 'Mesa de jantar').length, 1, nome);
  }
});

test('porta, janela ou vão da sala editado em qualquer campo mantém a sala da pessoa', () => {
  const muda = { height: 1.9, sill: 0.4, hinge: 'end', into: 'jantar', kind: 'vao', width: 0.7, x: 8.6 };
  for (const [campo, valor] of Object.entries(muda)) {
    const v = antigo();
    const o = v.plan.openings.find((x) => x.id === (campo === 'sill' ? 'jan-sacada' : 'porta-entrada'));
    assert.notEqual(o[campo], valor, campo);
    o[campo] = valor;
    const n = atualizarProjeto(v.plan, v.furniture);
    assert.equal(n.aviso, 'planta', campo);
    assert.deepEqual(n.plan.openings, v.plan.openings, campo);
    assert.deepEqual(n.furniture, v.furniture, campo);
  }
});

test('abertura criada numa parede da sala mantém a sala da pessoa; em outro cômodo não atrapalha', () => {
  const v = antigo();
  v.plan.openings.push({ id: 'ab-1', kind: 'janela', x: 9.66, z: 5, width: 1, height: 1.2, sill: 1, hinge: 'start', into: null });
  const n = atualizarProjeto(v.plan, v.furniture);
  assert.equal(n.aviso, 'planta');
  assert.deepEqual(n.plan.rooms, v.plan.rooms, 'a parede não sai de trás da janela');
  const o = antigo();
  o.plan.openings.push({ id: 'ab-1', kind: 'janela', x: 0, z: 5.6, width: 0.5, height: 1.2, sill: 1, hinge: 'start', into: null });
  const m = atualizarProjeto(o.plan, o.furniture);
  assert.equal(m.aviso, 'sala-nova');
  assert.ok(m.plan.openings.some((a) => a.id === 'ab-1' && a.x === 0));
});

test('mesa e cadeiras ficam juntas onde a pessoa pôs', () => {
  const v = antigo();
  const mesa = acha(v.furniture, 'Mesa de jantar')[0];
  Object.assign(mesa, { x: 7.7, z: 3.2 });
  const n = atualizarProjeto(v.plan, v.furniture).furniture;
  assert.deepEqual([acha(n, 'Mesa de jantar')[0].x, acha(n, 'Mesa de jantar')[0].z], [7.7, 3.2]);
  const cad = acha(n, 'Cadeira de jantar');
  assert.deepEqual(cad.map((c) => c.id).sort(), acha(v.furniture, 'Cadeira de jantar').map((c) => c.id).sort(), 'são as mesmas quatro');
  assert.ok(cad.every((c) => Math.hypot(c.x - 7.7, c.z - 3.2) < 0.9));

  const w = antigo();
  const c0 = acha(w.furniture, 'Cadeira de jantar')[0];
  c0.x -= 0.5;
  const m = atualizarProjeto(w.plan, w.furniture).furniture;
  const em = (l, nome) => acha(l, nome).map((f) => [f.x, f.z]);
  assert.deepEqual(em(m, 'Mesa de jantar'), em(w.furniture, 'Mesa de jantar'), 'só a cadeira mexida: o conjunto não sai do lugar');
  assert.deepEqual(em(m, 'Cadeira de jantar'), em(w.furniture, 'Cadeira de jantar'));
});

test('peça trocada não entra em cima de uma que a pessoa mexeu', () => {
  const novaMesa = NOVO.furniture.find((f) => f.name === 'Mesa lateral redonda');
  const v = antigo();
  v.furniture.push({ id: 'meu', name: 'Poltrona', kind: 'poltrona', width: 0.5, depth: 0.5, height: 0.8, x: novaMesa.x, z: novaMesa.z, rotY: 0, color: '#aabbcc', status: 'build' });
  const n = atualizarProjeto(v.plan, v.furniture).furniture;
  const meu = n.find((f) => f.id === 'meu');
  assert.deepEqual([meu.x, meu.z], [novaMesa.x, novaMesa.z]);
  const velha = v.furniture.find((f) => f.name === 'Mesa lateral');
  assert.equal(n.find((f) => f.id === velha.id).name, 'Mesa lateral', 'a antiga continua no lugar dela');
  assert.deepEqual(n.filter((f) => f.id !== 'meu' && f.id !== velha.id && sobrepostos(meu, f) && !v.furniture.some((o) => o.id === f.id)).map((f) => f.name), [], 'nada novo por cima');
});

/** localStorage de mentira, com limite de espaço. */
function armazem(limite = Infinity) {
  const m = new Map();
  return {
    get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null,
    setItem(k, v) { if ([...m.values()].join('').length + v.length > limite) throw new Error('cheio'); m.set(k, v); },
  };
}

test('cópias: uma chave para cada, sem sobrescrever; sem espaço devolve null', () => {
  const a = armazem();
  a.setItem('outra-coisa', 'x');
  const k1 = guardarCopia(a, '{"savedAt": "1", "n": 1}', 1000);
  const k2 = guardarCopia(a, '{"savedAt": "2", "n": 2}', 1000);
  assert.notEqual(k1, k2);
  assert.equal(a.getItem(k1), '{"savedAt": "1", "n": 1}');
  assert.equal(guardarCopia(a, '{"savedAt": "9", "n": 1}', 5000), k1, 'igual, só com outra hora: não repete');
  assert.deepEqual(listarCopias(a).map((c) => c.chave), [k2, k1]);
  assert.equal(guardarCopia(armazem(10), 'x'.repeat(50)), null);
});

test('versão única em todo o código e cidades sem ligação com ninguém', async () => {
  const fs = await import('node:fs');
  const raiz = new URL('../', import.meta.url);
  const { version } = JSON.parse(fs.readFileSync(new URL('version.json', raiz), 'utf8'));
  const arquivos = ['index.html', ...fs.readdirSync(new URL('src/', raiz)).filter((f) => f.endsWith('.js')).map((f) => `src/${f}`)];
  for (const f of arquivos) {
    const outras = [...fs.readFileSync(new URL(f, raiz), 'utf8').matchAll(/\?v=(\d+\.\d+\.\d+)/g)].map((m) => m[1]).filter((v) => v !== version);
    assert.deepEqual(outras, [], f);
    for (const m of fs.readFileSync(new URL(f, raiz), 'utf8').matchAll(/from '\.\/[^']+'/g)) assert.ok(m[0].includes(`?v=${version}'`), `${f}: ${m[0]} sem versão`);
  }
  const { CITIES } = await import('../src/geometry.js');
  assert.ok(Object.values(CITIES).every((c) => !/[()]/.test(c.name)));
});
