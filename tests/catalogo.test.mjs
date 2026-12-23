import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIAS, categoriaDe, medidaCurta, passaNoFiltro } from '../src/catalogo.js';
import { ajuste } from '../src/enquadrar.js';
import { FURNITURE_CATALOG } from '../src/geometry.js';

test('todo móvel do catálogo cai numa categoria listada', () => {
  const nomes = new Set(CATEGORIAS.map(([id]) => id));
  for (const item of FURNITURE_CATALOG) assert.ok(nomes.has(categoriaDe(item.id)), item.id);
  assert.equal(categoriaDe('cama-casal'), 'quarto');
});

test('busca ignora acento e vale em todas as categorias', () => {
  const armario = { id: 'armario', name: 'Armário' };
  assert.ok(passaNoFiltro(armario, 'sala', 'armario'));
  assert.ok(!passaNoFiltro(armario, 'sala', ''));
  assert.ok(!passaNoFiltro(armario, 'todos', 'sofa'));
});

test('medida curta', () => assert.equal(medidaCurta({ width: 2.2, depth: 0.95 }), '2,20 × 0,95 m'));

test('enquadramento: fator e deslocamento até o meio da área livre', () => {
  const r = ajuste({ minX: 0, maxX: 200, minY: 0, maxY: 100 }, { minX: 0, maxX: 100, minY: 100, maxY: 300 });
  assert.deepEqual(r, { fator: 2, dx: 50, dy: -150 });
});
