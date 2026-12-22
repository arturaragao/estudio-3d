import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeHeights, heightAtLocal, lotStats, parsePack, planPointToLocal, pointInPolygon, polygonArea, polygonPerimeter, terrainDistance, toLocal } from '../src/site-pack.js';

function enc(arr) {
  const b = Buffer.alloc(arr.length * 2);
  arr.forEach((v, i) => b.writeInt16LE(v, i * 2));
  return b.toString('base64');
}
// Terreno inventado: 21×21 m, rampa para o leste (1 m de subida a cada 10 m), base 100 m.
function fakePack(extra = {}) {
  const cols = 21; const rows = 21; const vals = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) vals.push(10000 + c * 10);
  return { versao: 1, origem: [1000, 2000], passo: 1, colunas: cols, linhas: rows, mdt_cm: enc(vals),
    lote: [[1005, 1995], [1015, 1995], [1015, 1985], [1005, 1985]], ...extra };
}

test('decodeHeights lê Int16 em cm e marca sem dado', () => {
  const h = decodeHeights(enc([100, -32768, -50]), 3);
  assert.equal(h[0], 1);
  assert.ok(Number.isNaN(h[1]));
  assert.equal(h[2], -0.5);
});

test('área, perímetro e ponto no polígono', () => {
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10]];
  assert.equal(polygonArea(sq), 100);
  assert.equal(polygonPerimeter(sq), 40);
  assert.ok(pointInPolygon([5, 5], sq));
  assert.ok(!pointInPolygon([15, 5], sq));
});

test('parsePack centraliza no lote e usa a cota mínima do lote', () => {
  const p = parsePack(fakePack());
  assert.equal(p.cE, 1010);
  assert.equal(p.cN, 1990);
  assert.deepEqual(toLocal(p, 1010, 1990), { x: 0, z: -0 });
  assert.ok(Math.abs(p.baseH - 100.5) < 1e-6); // coluna 5 é a primeira dentro do lote
});

test('heightAtLocal segue a rampa e leste/sul batem com x/z', () => {
  const p = parsePack(fakePack());
  const a = heightAtLocal(p, 0, 0);
  const b = heightAtLocal(p, 4, 0);
  assert.ok(Math.abs(b - a - 0.4) < 1e-4);
  assert.ok(Math.abs(heightAtLocal(p, 0, 3) - a) < 1e-4);
});

test('terrainDistance mede horizontal, sobre o terreno e desnível', () => {
  const p = parsePack(fakePack());
  const d = terrainDistance(p, { x: -4, z: 0 }, { x: 4, z: 0 });
  assert.ok(Math.abs(d.horizontal - 8) < 1e-9);
  assert.ok(Math.abs(d.dy - 0.8) < 1e-4);
  assert.ok(d.surface > 8 && d.surface < 8.05);
  assert.ok(Math.abs(d.slopePct - 10) < 0.01);
});

test('lotStats dá área, perímetro e declividade de 10%', () => {
  const s = lotStats(parsePack(fakePack()));
  assert.equal(s.area, 100);
  assert.equal(s.perimeter, 40);
  assert.ok(Math.abs(s.slopeMean - 10) < 0.01);
});

test('planPointToLocal aplica origem e giro', () => {
  const p = parsePack(fakePack());
  const o = [1010, 1990];
  assert.deepEqual(planPointToLocal(p, o, 0, 2, 3), { x: 2, z: 3 });
  const r = planPointToLocal(p, o, 90, 2, 0);
  assert.ok(Math.abs(r.x) < 1e-9 && Math.abs(r.z - 2) < 1e-9);
});

test('parsePack recusa pacote sem relevo', () => {
  assert.throws(() => parsePack({ origem: [0, 0], colunas: 2, linhas: 2 }));
});

test('giro anti-horário declarado no pacote vira horário', () => {
  const p = parsePack(fakePack({ planta: { arquivo: 'casa.json', origem: [1010, 1990], giro_graus: 90, convencao: 'giro anti-horario visto de cima' } }));
  assert.equal(p.plan.rotationDeg, -90);
  // Convenção do pacote: E = E0 + x cos g + z sin g, N = N0 + x sin g - z cos g, com g = 90: x da planta vai para o norte.
  const r = planPointToLocal(p, [1010, 1990], p.plan.rotationDeg, 2, 0);
  assert.ok(Math.abs(r.x) < 1e-9 && Math.abs(r.z + 2) < 1e-9);
});
