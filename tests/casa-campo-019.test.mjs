import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizePlan, walkStart, wallPieces } from '../src/floorplan.js';
import { FURNITURE_CATALOG, sobrepostos } from '../src/geometry.js';
import { SURFACE_MATERIALS } from '../src/surfaces.js';
import { categoriaDe } from '../src/catalogo.js';

const planta = () => ({
  id: 'p', height: 3.2, // medidas e cores inventadas: o repositório é público
  spawn: { x: 2, z: 2, olhar: { x: 3, z: 3 } },
  rooms: [{ id: 'a', x: 0, z: 0, w: 4, d: 4, forro: { m: 'lambri', c: '#123456', sobe: 9, eixo: 'x' }, floorSkin: { m: 'diagonal', c: '#abcdef' } }],
  openings: [
    { id: 'j', kind: 'janela', x: 2, z: 0, width: 1.23, height: 0.91, sill: 1.37, cor: '#102030', grade: [2, 30] },
    { id: 'v', kind: 'vao', x: 2, z: 4, width: 1.66, height: 0.57, sill: 0.93 },
    { id: 'x', kind: 'porta', x: 0, z: 2, width: 0.77, cor: 'verde' },
  ],
  fixtures: [],
});

test('forro, cor da abertura, quadrinhos e olhar do passeio sobrevivem à limpeza', () => {
  const p = sanitizePlan(planta());
  assert.deepEqual(p.rooms[0].forro, { m: 'lambri', c: '#123456', sobe: 2, eixo: 'x' });
  assert.equal(p.openings[0].cor, '#102030');
  assert.deepEqual(p.openings[0].grade, [2, 8]);
  assert.equal(p.openings[2].cor, undefined, 'cor inválida cai fora');
  assert.deepEqual(walkStart(p.rooms, p.spawn).look, { x: 3, z: 3 });
  assert.deepEqual(walkStart(p.rooms, { x: 2, z: 2 }).look, { x: 2, z: 0.7 }, 'sem olhar, segue para o fundo como antes');
  for (const id of ['lambri', 'diagonal', 'pedra']) assert.ok(SURFACE_MATERIALS.some((m) => m.id === id), id);
});

test('vão com peitoril mantém parede embaixo e em cima', () => {
  const p = sanitizePlan(planta());
  const trechos = wallPieces(p, p.rooms[0], 's').filter((t) => t.start > 0.5 && t.end < 3.5);
  assert.deepEqual(trechos.map((t) => [t.y0, t.y1]).sort(), [[0, 0.93], [1.5, 3.2]]);
});

test('móveis rústicos: no catálogo, com categoria; mesa no banco em L e forno no balcão não contam como choque', () => {
  const de = (kind, extra = {}) => ({ ...FURNITURE_CATALOG.find((c) => c.kind === kind), x: 0, z: 0, rotY: 0, ...extra });
  for (const kind of ['cama-estofada', 'poltrona-reclinavel', 'banco-canto', 'mesa-renda', 'aparador-rustico', 'escudo-redondo', 'lustre-roda', 'persiana']) assert.ok(FURNITURE_CATALOG.some((c) => c.kind === kind), kind);
  assert.equal(categoriaDe('banco-canto'), 'cozinha');
  assert.equal(sobrepostos(de('banco-canto'), de('mesa-renda')), false);
  assert.equal(sobrepostos(de('balcao-gavetoes'), de('forno', { elevation: 0.3 })), false);
  assert.equal(sobrepostos(de('balcao-gavetoes'), de('pufe')), true);
});
