import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizePlan, walkStart } from '../src/floorplan.js';
import { parseProject, serializeProject, getOrientedFootprintBox } from '../src/geometry.js';
import { boundsFaces, replaceKeepingWall, snapPosition, wallFaces } from '../src/snap.js';
import { cleanSurface, setSurface } from '../src/surfaces.js';
import { applyScenario } from '../src/scenarios.js';
import { PLAN_PRESETS } from '../src/plan-presets.js';

// Dois cômodos de 4 × 4 lado a lado, parede de 0,2 (faces internas a 0,1 do eixo), porta na parede de cima do 1º.
const casa = () => sanitizePlan({
  id: 'teste', height: 2.6, wallT: 0.2,
  rooms: [{ id: 'a', name: 'A', x: 0, z: 0, w: 4, d: 4 }, { id: 'b', name: 'B', x: 4, z: 0, w: 4, d: 4 }],
  openings: [{ kind: 'porta', x: 3, z: 0, width: 1, into: 'a' }],
});
const movel = (over) => ({ width: 1, depth: 0.6, height: 0.8, rotY: 0, x: 2, z: 2, ...over });

test('faces das paredes: do lado de dentro e sem o trecho da porta', () => {
  const f = wallFaces(casa());
  const cimaA = f.filter((x) => x.axis === 'z' && x.sinal === 1 && x.from < 4);
  assert.deepEqual(cimaA.map((x) => [x.pos, x.from, x.to]), [[0.1, 0, 2.5], [0.1, 3.5, 4]]);
  assert.ok(f.some((x) => x.axis === 'x' && x.pos === 3.9 && x.sinal === -1));
  assert.ok(f.some((x) => x.axis === 'x' && x.pos === 4.1 && x.sinal === 1));
});

test('encaixe na parede e no canto, cada cômodo pelo seu lado da parede dividida', () => {
  const faces = wallFaces(casa());
  assert.deepEqual(snapPosition(movel({ x: 0.66, z: 0.47 }), { faces }), { x: 0.6, z: 0.4 });
  assert.equal(snapPosition(movel({ x: 3.35 }), { faces }).x, 3.4); // encosta na face 3,9
  assert.equal(snapPosition(movel({ x: 4.68 }), { faces }).x, 4.6); // do outro lado: face 4,1
  assert.equal(snapPosition(movel({ x: 3, z: 0.47 }), { faces }).z, 0.45); // na frente da porta não há parede: só grade
});

test('giro de 90 graus usa a largura virada para encostar', () => {
  const faces = wallFaces(casa());
  assert.equal(snapPosition(movel({ rotY: Math.PI / 2, x: 0.46 }), { faces }).x, 0.4);
});

test('alinha e encosta no vizinho', () => {
  const vizinho = movel({ x: 2, z: 2 });
  const lado = snapPosition(movel({ x: 3.04, z: 2.03 }), { others: [vizinho] });
  assert.deepEqual(lado, { x: 3, z: 2 });
  assert.equal(snapPosition(movel({ x: 2.05, z: 3.0 }), { others: [vizinho] }).x, 2);
  assert.equal(snapPosition(movel({ x: 2.33, z: 6 }), { others: [vizinho] }).x, 2.35); // longe: só grade
});

test('trocar de móvel mantém o encosto, a folga e o centro no eixo solto', () => {
  const faces = wallFaces(casa());
  const antigo = movel({ x: 1.5, z: 0.42 }); // costas a 2 cm da parede de cima
  const novo = replaceKeepingWall(antigo, { width: 2, depth: 1, height: 0.8 }, faces);
  assert.equal(novo.x, 1.5);
  assert.equal(getOrientedFootprintBox({ width: 2, depth: 1, ...novo, rotY: 0 }).minZ.toFixed(3), '0.120');
  assert.deepEqual(replaceKeepingWall(movel(), { width: 2, depth: 1, height: 0.8 }, faces), { x: 2, z: 2 });
  const semPlanta = replaceKeepingWall(movel({ x: 2.3, z: 0 }), { width: 2, depth: 0.6, height: 1 }, boundsFaces({ minX: -3, maxX: 2.8, minZ: -2, maxZ: 2 }));
  assert.equal(semPlanta.x, 1.8);
});

test('acabamento por face e piso: só naquele cômodo, sobrevive a salvar e abrir', () => {
  let p = setSurface(casa(), 'a', 'n', { m: 'tijolo', c: '#B5633F' });
  p = setSurface(p, 'a', 'piso', { m: 'ripado', c: '#b8926a' });
  const salvo = sanitizePlan(parseProject(serializeProject({ plan: p })).plan);
  assert.deepEqual(salvo.rooms[0].faces, { n: { m: 'tijolo', c: '#b5633f' } });
  assert.deepEqual(salvo.rooms[0].floorSkin, { m: 'ripado', c: '#b8926a' });
  assert.equal(salvo.rooms[1].faces, undefined);
  assert.equal(salvo.rooms[0].wall, 'neve');
  const volta = setSurface(setSurface(salvo, 'a', 'n', null), 'a', 'piso', null);
  assert.deepEqual(volta, casa());
});

test('acabamento inválido é descartado e planta antiga não ganha campo nenhum', () => {
  assert.equal(cleanSurface({ m: 'ouro', c: '#ffffff' }), null);
  assert.equal(cleanSurface({ m: 'tijolo', c: 'red' }), null);
  const antigo = sanitizePlan(structuredClone(PLAN_PRESETS['apto-2q']));
  assert.ok(antigo.rooms.every((r) => !('faces' in r) && !('floorSkin' in r)));
});

test('cenário que altera um cômodo mantém o acabamento dele', () => {
  const p = setSurface(casa(), 'a', 'w', { m: 'madeira', c: '#9c7858' });
  const depois = applyScenario(p, { altera: [{ id: 'a', w: 3.5 }] });
  assert.equal(depois.rooms[0].faces.w.m, 'madeira');
});

test('cenário que troca cor ou piso vence a pintura por face, sem mexer na planta atual', () => {
  let p = setSurface(casa(), 'a', 'n', { m: 'tijolo', c: '#b5633f' });
  p = setSurface(p, 'a', 'piso', { m: 'ripado', c: '#b8926a' });
  const antes = structuredClone(p);
  const cor = applyScenario(p, { altera: [{ id: 'a', wall: 'salvia' }] }).rooms[0];
  assert.equal(cor.wall, 'salvia');
  assert.equal(cor.faces, undefined);
  assert.equal(cor.floorSkin.m, 'ripado');
  const piso = applyScenario(p, { altera: [{ id: 'a', floor: 'porcelain' }] }).rooms[0];
  assert.equal(piso.floor, 'porcelain');
  assert.equal(piso.floorSkin, undefined);
  assert.equal(piso.faces.n.m, 'tijolo');
  assert.deepEqual(p, antes);
});
const dentro = (p, rooms) => rooms.some((r) => p.x > r.x && p.x < r.x + r.w && p.z > r.z && p.z < r.z + r.d);

test('passeio: ponto válido da planta é mantido', () => {
  const p = sanitizePlan(structuredClone(PLAN_PRESETS['apto-2q']));
  const w = walkStart(p.rooms, p.spawn);
  assert.deepEqual(w.eye, p.spawn);
  assert.equal(w.look.z, +(p.spawn.z - 1.3).toFixed(3));
});

test('passeio: sem ponto válido, começa e olha de dentro do maior cômodo coberto', () => {
  const rooms = [
    { x: 0, z: 0, w: 2, d: 2 }, { x: 10, z: 10, w: 6, d: 3 }, { x: -20, z: 0, w: 12, d: 12, externo: true },
  ];
  for (const spawn of [null, { x: 50, z: 50 }]) {
    const w = walkStart(rooms, spawn);
    assert.ok(dentro(w.eye, [rooms[1]]) && dentro(w.look, [rooms[1]]), JSON.stringify(w));
  }
  const minusculo = walkStart([{ x: 0, z: 0, w: 0.6, d: 0.6 }]);
  assert.ok(dentro(minusculo.eye, [{ x: 0, z: 0, w: 0.6, d: 0.6 }]));
  assert.equal(walkStart([]), null);
});
