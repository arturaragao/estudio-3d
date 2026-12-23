import test from 'node:test';
import assert from 'node:assert/strict';
import { planta2dSVG } from '../src/planta2d.js';
import { sanitizePlan } from '../src/floorplan.js';
import { PLAN_PRESETS } from '../src/plan-presets.js';

const casa = () => sanitizePlan({
  name: 'Casa <teste> & cia', height: 2.6, wallT: 0.2,
  rooms: [{ id: 'a', name: 'Sala', x: 0, z: 0, w: 4.2, d: 3.2 }, { id: 'b', name: 'Quarto', x: 4.2, z: 0, w: 3.2, d: 3.2 }],
  openings: [
    { kind: 'porta', x: 4.2, z: 1.5, width: 0.8, into: 'b' },
    { kind: 'janela', x: 2, z: 0, width: 1.2 },
  ],
});

test('área útil por cômodo e total, cotas em metros', () => {
  const { svg, width, height } = planta2dSVG(casa());
  assert.ok(width > 700 && height > 400);
  for (const t of ['4,00 × 3,00 m', '12,00 m²', '3,00 × 3,00 m', '9,00 m²', 'Área útil total: 21,00 m²', '4,20', '3,20', '7,40']) {
    assert.ok(svg.includes(`${t}<`) || svg.includes(t), t);
  }
});

test('porta tem um arco só (a parede é dividida) e a janela é desenhada uma vez', () => {
  const { svg } = planta2dSVG(casa());
  assert.equal((svg.match(/<path d="M [^"]* A /g) || []).length, 1);
  assert.equal((svg.match(/<g stroke="#111" stroke-width="1">/g) || []).length, 1);
});

test('parede preta fina e nomes escapados', () => {
  const { svg } = planta2dSVG(casa());
  assert.ok(svg.includes('stroke="#111111" stroke-width="5"'));
  assert.ok(svg.includes('Casa &lt;teste&gt; &amp; cia'));
  assert.ok(!svg.includes('<teste>'));
  assert.ok(!/NaN|undefined|Infinity/.test(svg));
});

test('móveis viram símbolos girados no lugar certo', () => {
  const { svg } = planta2dSVG(casa(), [
    { name: 'Cama', kind: 'cama-casal', width: 1.6, depth: 2, height: 0.5, x: 6, z: 1.5, rotY: Math.PI / 2 },
    { name: 'TV "alta"', kind: 'tv', width: 1.2, depth: 0.06, height: 0.7, x: 1, z: 0.15, rotY: 0, elevation: 1.3 },
  ]);
  assert.ok(svg.includes('rotate(-90)'));
  assert.ok(svg.includes('<title>Cama</title>'));
  assert.ok(svg.includes('stroke-dasharray="6 4"'));
  assert.ok(svg.includes('TV &quot;alta&quot;'));
});

test('planta pronta com dois andares mostra os dois e o total', () => {
  const p = sanitizePlan(structuredClone(PLAN_PRESETS['apto-2q']));
  p.rooms.push({ ...p.rooms[0], id: 'cima', name: 'Sótão', andar: 1 });
  const { svg } = planta2dSVG(sanitizePlan(p), PLAN_PRESETS['apto-2q'].furniture);
  assert.ok(svg.includes('Térreo') && svg.includes('Andar superior'));
  assert.ok(!/NaN|undefined/.test(svg));
});
