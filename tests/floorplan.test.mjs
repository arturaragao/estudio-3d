import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addOpening, adjacentRooms, findOverlaps, openingsOfRoom, openingsOnSide, planArea, planBounds,
  removeOpening, resizeRoom, roomArea, sanitizePlan, setRoomRect, snapRect, suggestNewRoom, wallPieces, wallSpans,
} from '../src/floorplan.js';
import { PLAN_PENDING, PLAN_PRESETS, upgradeSavedFurniture } from '../src/plan-presets.js';

const apto = () => sanitizePlan(structuredClone(PLAN_PRESETS['apto-2q']));
const interior = (p, id) => {
  const r = p.rooms.find((x) => x.id === id);
  return { w: +(r.w - p.wallT).toFixed(2), d: +(r.d - p.wallT).toFixed(2) };
};

test('apto pela planta: 10 cômodos, pé-direito 2,70 m, sem sobreposição', () => {
  const p = apto();
  assert.equal(p.rooms.length, 10);
  assert.equal(p.height, 2.7);
  assert.deepEqual(findOverlaps(p), []);
  const area = planArea(p);
  assert.ok(area > 55 && area < 70, `área ${area}`);
  const b = planBounds(p);
  assert.ok(b.maxX - b.minX > 9 && b.maxZ - b.minZ > 7);
  assert.ok(PLAN_PENDING['apto-2q'].length > 0);
});

test('medidas úteis batem com as cotas da planta', () => {
  const p = apto();
  assert.deepEqual(interior(p, 'dorm-01'), { w: 2.63, d: 3.06 });
  assert.deepEqual(interior(p, 'banho-suite'), { w: 2.56, d: 1.29 });
  assert.deepEqual(interior(p, 'servico'), { w: 1.73, d: 1.54 });
  const casal = interior(p, 'dorm-casal');
  assert.ok(Math.abs(casal.w * casal.d - 11.26) < 0.3, `casal ${casal.w}×${casal.d}`);
  // Sala e cozinha: medidas conciliadas com o vídeo (pendentes de trena em PLAN_PENDING).
  const [estar, sacada] = ['estar', 'sacada'].map((id) => p.rooms.find((r) => r.id === id));
  assert.ok(Math.abs(interior(p, 'estar').w - 2.88) < 0.03);
  assert.equal(+(estar.z + estar.d).toFixed(2), sacada.z, 'sala encosta na sacada');
});

test('toda abertura cai em parede; portas internas nos dois cômodos', () => {
  const p = apto();
  for (const op of p.openings) {
    const hits = p.rooms.flatMap((r) => ['n', 's', 'w', 'e'].flatMap((s) => openingsOnSide(p, r, s).filter((g) => g.opening.id === op.id)));
    assert.ok(hits.length >= 1, `abertura solta: ${op.id}`);
  }
  const ids = (room) => openingsOfRoom(p, room).map((o) => o.opening.id);
  assert.ok(ids('circulacao').includes('porta-dorm-casal'));
  assert.ok(ids('dorm-casal').includes('porta-dorm-casal'));
  assert.ok(adjacentRooms(p, 'circulacao').includes('dorm-01'));
});

test('wallSpans e wallPieces: peitoril e verga da janela, vão total sem parede', () => {
  assert.deepEqual(wallSpans(4, [{ start: 1, end: 2 }]), [{ start: 0, end: 1 }, { start: 2, end: 4 }]);
  const p = apto();
  const servico = p.rooms.find((r) => r.id === 'servico');
  const pieces = wallPieces(p, servico, 'w');
  assert.ok(pieces.some((x) => x.y0 === 0 && x.y1 === 1.3), 'peitoril');
  assert.ok(pieces.some((x) => Math.abs(x.y0 - 2.3) < 1e-9 && x.y1 === 2.7), 'verga');
  const cozinha = p.rooms.find((r) => r.id === 'cozinha');
  assert.deepEqual(wallPieces(p, cozinha, 's'), []);
});

test('setRoomRect move o cômodo com aberturas só dele e as peças de dentro', () => {
  const p = apto();
  const s = p.rooms.find((r) => r.id === 'sacada');
  const next = setRoomRect(p, 'sacada', { ...s, z: s.z + 0.5 });
  const jan = next.openings.find((o) => o.id === 'jan-sacada');
  assert.equal(jan.z, 8.04, 'janela exclusiva acompanha');
  assert.equal(next.openings.find((o) => o.id === 'porta-sacada').z, 6.14, 'porta dividida com a sala fica');
  assert.equal(next.fixtures.find((f) => f.id === 'churrasqueira').z, 7.245);
  assert.equal(p.rooms.find((r) => r.id === 'sacada').z, 6.14, 'original intacta');
});

test('setRoomRect ao redimensionar mantém a janela na parede que andou', () => {
  const p = apto();
  const d = p.rooms.find((r) => r.id === 'dorm-01');
  const next = setRoomRect(p, 'dorm-01', { ...d, d: d.d + 0.3 });
  assert.equal(next.openings.find((o) => o.id === 'jan-dorm-01').z, 7.59);
});

test('snapRect arredonda 5 cm e encosta em paredes vizinhas', () => {
  const p = apto();
  const r = snapRect(p, 'sacada', { x: 6.43, z: 6.19, w: 3.0, d: 1.4, mode: 'move' });
  assert.equal(r.x, 6.4);
  assert.equal(r.z, 6.14);
  const g = snapRect(p, 'sacada', { x: 6.4, z: 6.14, w: 3.0, d: 1.73 });
  assert.equal(+(6.14 + g.d).toFixed(3), 7.85, 'parede cai na grade de 5 cm');
});

test('addOpening e removeOpening', () => {
  const p = apto();
  const n = addOpening(p, 'dorm-01', 'e', 'janela', 1.0);
  const op = n.openings.at(-1);
  assert.equal(op.x, 6.4);
  assert.equal(op.kind, 'janela');
  assert.ok(openingsOfRoom(n, 'dorm-01').some((o) => o.opening.id === op.id));
  assert.equal(removeOpening(n, op.id).openings.length, p.openings.length);
});

test('resizeRoom, sanitizePlan e suggestNewRoom continuam valendo', () => {
  const p = apto();
  assert.equal(roomArea(resizeRoom(p, 'dorm-01', 3, 3).rooms.find((r) => r.id === 'dorm-01')), 9);
  assert.throws(() => sanitizePlan({ rooms: [] }));
  const pos = suggestNewRoom(p, 3, 3);
  p.rooms.push({ id: 'novo', name: 'Novo', ...pos, wall: 'neve', floor: 'wood-light' });
  assert.deepEqual(findOverlaps(p), []);
});

test('luminárias do apê passam pela limpeza e acompanham o cômodo movido', () => {
  const p = apto();
  assert.equal(p.lights.length, PLAN_PRESETS['apto-2q'].lights.length);
  assert.ok(p.lights.filter((l) => l.kind === 'trilho').every((l) => l.spots === 4 && l.mira));
  assert.ok(p.lights.find((l) => l.room === 'jantar').canopla);
  assert.ok(p.lights.some((l) => l.kind === 'trilho' && l.axis === 'z'));
  const s = p.rooms.find((r) => r.id === 'sacada');
  const next = setRoomRect(p, 'sacada', { ...s, x: s.x + 1 });
  assert.equal(next.lights.find((l) => l.room === 'sacada').x, 8.9);
  assert.equal(sanitizePlan({ rooms: [{ id: 'a' }], lights: [{ kind: 'lustre' }] }).lights.length, 0);
});

test('projeto salvo antigo recebe os móveis fiéis sem perder o que foi mudado', () => {
  const antigo = [
    { id: 'a', name: 'Sofá retrátil', kind: 'sofa-3', width: 2.2, depth: 0.95, height: 0.9, x: 9.125, z: 4.85, rotY: -1.571, color: '#b9c9d8', status: 'keep' },
    { id: 'b', name: 'Rack branco', kind: 'rack', width: 2, depth: 0.4, height: 0.4, x: 7.5, z: 4.5, rotY: 1.571, color: '#123456', status: 'remove' },
    { id: 'c', name: 'Cadeira de jantar', kind: 'cadeira', width: 0.54, depth: 0.54, height: 0.8, x: 8.25, z: 3.68, rotY: 3.142, color: '#e8dfcf', status: 'keep' },
    { id: 'd', name: 'Cadeira', kind: 'cadeira', width: 0.46, depth: 0.5, height: 0.84, x: 1, z: 5, rotY: 0, color: '#9ab0bf', status: 'build' },
  ];
  const novo = upgradeSavedFurniture('apto-2q', antigo);
  assert.deepEqual(novo.map((f) => f.kind), ['sofa-capa', 'rack-nicho', 'cadeira-concha', 'cadeira']);
  assert.deepEqual([novo[1].x, novo[1].z, novo[1].color, novo[1].status, novo[1].id], [7.5, 4.5, '#123456', 'remove', 'b']);
  assert.deepEqual([novo[2].x, novo[2].z], [8.25, 3.62]);
  assert.deepEqual(novo[3], antigo[3]);
  assert.deepEqual(upgradeSavedFurniture('apto-2q', novo), novo);
  assert.equal(upgradeSavedFurniture(undefined, antigo), antigo);
});
