import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjacentRooms, findOverlaps, openingsOnSide, planArea, planBounds, resizeRoom,
  roomArea, sanitizePlan, suggestNewRoom, wallPieces, wallSpans,
} from '../src/floorplan.js';
import { PLAN_PRESETS } from '../src/plan-presets.js';

const apto = () => sanitizePlan(structuredClone(PLAN_PRESETS['apto-2q']));

test('esboço do apto de 2 quartos: 10 cômodos, sem sobreposição, área plausível', () => {
  const p = apto();
  assert.equal(p.rooms.length, 10);
  assert.deepEqual(findOverlaps(p), []);
  const area = planArea(p);
  assert.ok(area > 55 && area < 80, `área ${area}`);
  const b = planBounds(p);
  assert.ok(b.maxX - b.minX > 8 && b.maxZ - b.minZ > 8);
});

test('toda abertura do esboço cai em alguma parede', () => {
  const p = apto();
  for (const op of p.openings) {
    const hits = p.rooms.flatMap((r) => ['n', 's', 'w', 'e'].flatMap((s) => openingsOnSide(p, r, s).filter((g) => g.opening.id === op.id)));
    assert.ok(hits.length >= 1, `abertura solta: ${op.id}`);
  }
});

test('porta em parede dividida abre nos dois cômodos', () => {
  const p = apto();
  const suite = p.rooms.find((r) => r.id === 'suite');
  const corredor = p.rooms.find((r) => r.id === 'corredor');
  assert.equal(openingsOnSide(p, suite, 'e').filter((g) => g.opening.id === 'porta-suite').length, 1);
  assert.equal(openingsOnSide(p, corredor, 'w').filter((g) => g.opening.id === 'porta-suite').length, 1);
  assert.ok(adjacentRooms(p, 'corredor').includes('suite'));
});

test('wallSpans recorta vãos e wallPieces gera peitoril e verga da janela', () => {
  assert.deepEqual(wallSpans(4, [{ start: 1, end: 2 }]), [{ start: 0, end: 1 }, { start: 2, end: 4 }]);
  assert.deepEqual(wallSpans(3, [{ start: 0, end: 3 }]), []);
  const p = apto();
  const sacada = p.rooms.find((r) => r.id === 'sacada');
  const pieces = wallPieces(p, sacada, 'n');
  assert.ok(pieces.some((x) => x.y0 === 0 && x.y1 === 0.9), 'peitoril');
  assert.ok(pieces.some((x) => Math.abs(x.y0 - 2.2) < 1e-9 && x.y1 === 2.6), 'verga');
  // vão total entre TV e jantar não deixa parede
  const tv = p.rooms.find((r) => r.id === 'tv');
  assert.deepEqual(wallPieces(p, tv, 's'), []);
});

test('resizeRoom muda medidas e leva junto a porta da parede leste', () => {
  const p = apto();
  const next = resizeRoom(p, 'suite', 3.6, 3.3);
  assert.equal(next.rooms.find((r) => r.id === 'suite').w, 3.6);
  assert.equal(next.openings.find((o) => o.id === 'porta-suite').x, -0.8);
  assert.equal(roomArea(next.rooms.find((r) => r.id === 'suite')), 11.88);
  assert.equal(p.rooms.find((r) => r.id === 'suite').w, 3.4, 'não altera a original');
});

test('sanitizePlan rejeita planta vazia e limita valores', () => {
  assert.throws(() => sanitizePlan({ rooms: [] }));
  const p = sanitizePlan({ rooms: [{ id: 'a', w: -1, d: 99 }], openings: [{ kind: 'xyz' }], height: 9 });
  assert.equal(p.rooms[0].w, 0.6);
  assert.equal(p.rooms[0].d, 30);
  assert.equal(p.openings.length, 0);
  assert.equal(p.height, 4);
});

test('suggestNewRoom encosta o cômodo novo a leste sem sobrepor', () => {
  const p = apto();
  const pos = suggestNewRoom(p, 3, 3);
  p.rooms.push({ id: 'novo', name: 'Novo', ...pos, wall: 'neve', floor: 'wood-light' });
  assert.deepEqual(findOverlaps(p), []);
});
