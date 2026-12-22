import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjacentRooms, findOverlaps, floorY, openingsOnSide, planBounds, sanitizePlan, setRoomRect, splitFloors, stairSteps, wallPieces,
} from '../src/floorplan.js';
import { applyScenario, compararCenario, contarComodos, planParaVista } from '../src/scenarios.js';

// Casa inventada (não é nenhuma casa real): térreo 10 × 8 m, um quarto em cima e dois cenários.
const casa = () => sanitizePlan({
  id: 'casa-teste',
  name: 'Casa de teste',
  height: 2.7,
  laje: 0.15,
  rooms: [
    { id: 'sala', name: 'Sala', x: 0, z: 0, w: 6, d: 4 },
    { id: 'quarto1', name: 'Quarto 1', x: 6, z: 0, w: 4, d: 4 },
    { id: 'suite', name: 'Suíte', x: 0, z: 4, w: 4, d: 4 },
    { id: 'banho', name: 'Banheiro social', x: 4, z: 4, w: 2, d: 4 },
    { id: 'escada', name: 'Escada', x: 6, z: 4, w: 4, d: 1.2, escada: true },
    { id: 'quarto-cima', name: 'Quarto de cima', x: 0, z: 0, w: 4, d: 4, andar: 1 },
  ],
  openings: [
    { id: 'p1', kind: 'porta', x: 6, z: 2, width: 0.8 },
    { id: 'j-cima', kind: 'janela', x: 2, z: 4, width: 1.2, andar: 1 },
  ],
  cenarios: [
    {
      id: 'terreo', nome: 'Ampliar no térreo', descricao: 'Quarto novo a leste',
      adiciona: [{ id: 'quarto-novo', name: 'Quarto 2', x: 10, z: 0, w: 3, d: 4 }],
      altera: [{ id: 'banho', w: 2.5 }],
    },
    {
      id: 'sobrado', nome: 'Subir um andar',
      adiciona: [
        { id: 'suite-cima', name: 'Suíte master', x: 4, z: 0, w: 6, d: 4, andar: 1 },
        { id: 'banho-cima', name: 'Banho suíte', x: 4, z: 4, w: 3, d: 2, andar: 1 },
      ],
      remove: ['quarto1'],
    },
  ],
});

test('sanitizePlan preserva andar, laje, escada, abertura do andar de cima e cenários', () => {
  const p = casa();
  assert.equal(p.laje, 0.15);
  assert.equal(p.rooms.find((r) => r.id === 'quarto-cima').andar, 1);
  assert.equal(p.rooms.find((r) => r.id === 'sala').andar, undefined);
  assert.equal(p.rooms.find((r) => r.id === 'escada').escada, true);
  assert.equal(p.openings.find((o) => o.id === 'j-cima').andar, 1);
  assert.equal(p.cenarios.length, 2);
  assert.equal(p.cenarios[1].adiciona[0].andar, 1);
  assert.deepEqual(p.cenarios[1].remove, ['quarto1']);
  assert.deepEqual(p.cenarios[0].altera, [{ id: 'banho', w: 2.5 }]);
  // ida e volta pelo casa.json não perde nada
  assert.deepEqual(sanitizePlan(JSON.parse(JSON.stringify(p))), p);
  // laje padrão e planta sem cenários não ganha o campo
  const simples = sanitizePlan({ rooms: [{ id: 'a', x: 0, z: 0, w: 3, d: 3 }] });
  assert.equal(simples.laje, 0.12);
  assert.equal('cenarios' in simples, false);
});

test('cômodo novo de cenário não repete id da planta', () => {
  const p = sanitizePlan({
    rooms: [{ id: 'sala', x: 0, z: 0, w: 3, d: 3 }],
    cenarios: [{ id: 'x', adiciona: [{ id: 'sala', x: 3, z: 0, w: 3, d: 3 }] }],
  });
  assert.notEqual(p.cenarios[0].adiciona[0].id, 'sala');
});

test('andar superior fica em pé-direito + laje; bounds sobem junto', () => {
  const p = casa();
  assert.equal(floorY(p, 0), 0);
  assert.equal(floorY(p, 1), 2.85);
  const floors = splitFloors(p);
  assert.deepEqual(floors.map((f) => [f.andar, f.y, f.plan.rooms.length]), [[0, 0, 5], [1, 2.85, 1]]);
  assert.deepEqual(floors[1].plan.openings.map((o) => o.id), ['j-cima']);
  assert.equal(planBounds(p).maxY, 2.85 + 2.7);
});

test('paredes por andar: abertura e vizinhança só entre cômodos do mesmo andar', () => {
  const p = casa();
  const sala = p.rooms.find((r) => r.id === 'sala');
  const cima = p.rooms.find((r) => r.id === 'quarto-cima');
  // janela do andar de cima está em z = 4, x = 2: corta a parede sul do quarto de cima, não a da sala/suíte
  assert.equal(openingsOnSide(p, cima, 's').length, 1);
  assert.equal(openingsOnSide(p, sala, 's').length, 0);
  assert.ok(wallPieces(p, sala, 's').every((w) => w.y0 === 0 && w.y1 === p.height));
  // quarto de cima e sala ocupam o mesmo lugar em andares diferentes: não é sobreposição
  assert.deepEqual(findOverlaps(p), []);
  assert.ok(!adjacentRooms(p, 'quarto-cima').includes('quarto1'));
  assert.ok(adjacentRooms(p, 'sala').includes('quarto1'));
});

test('mover cômodo do térreo não arrasta janela do andar de cima', () => {
  const p = casa();
  const next = setRoomRect(p, 'suite', { x: 0, z: 4.5, w: 4, d: 4 });
  assert.deepEqual(next.openings.find((o) => o.id === 'j-cima'), p.openings.find((o) => o.id === 'j-cima'));
});

test('escada reta: degraus de ~18 cm até o andar de cima, dentro do retângulo', () => {
  const p = casa();
  const room = p.rooms.find((r) => r.id === 'escada');
  const rise = p.height + p.laje;
  const st = stairSteps(room, rise);
  assert.equal(st.length, Math.ceil(rise / 0.18));
  assert.ok(Math.abs(st.at(-1).h - rise) < 0.01);
  assert.ok(st.every((s) => s.w <= 0.28 + 1e-9 && s.x >= room.x && s.x + s.w <= room.x + room.w + 1e-6));
  assert.ok(st.every((s) => s.z >= room.z && s.z + s.d <= room.z + room.d + 1e-6));
});

test('applyScenario adiciona, remove e altera sem mexer na planta original', () => {
  const p = casa();
  const antes = JSON.stringify(p);
  const a = applyScenario(p, p.cenarios[0]);
  assert.equal(JSON.stringify(p), antes);
  assert.equal(a.cenarios, undefined);
  assert.equal(a.rooms.find((r) => r.id === 'quarto-novo').status, 'construir');
  const banho = a.rooms.find((r) => r.id === 'banho');
  assert.equal(banho.w, 2.5);
  assert.equal(banho.status, 'alterado');
  const b = applyScenario(p, p.cenarios[1]);
  assert.ok(!b.rooms.some((r) => r.id === 'quarto1'));
  const dif = applyScenario(p, p.cenarios[1], { diferenca: true });
  assert.equal(dif.rooms.find((r) => r.id === 'quarto1').status, 'remover');
  assert.deepEqual(applyScenario(p, null).rooms, p.rooms);
});

test('planParaVista: cenário + só um andar', () => {
  const p = casa();
  const so1 = planParaVista(p, { cenario: 'sobrado', andar: 'superior' });
  assert.deepEqual(so1.rooms.map((r) => r.id).sort(), ['banho-cima', 'quarto-cima', 'suite-cima']);
  assert.deepEqual(so1.openings.map((o) => o.id), ['j-cima']);
  const so0 = planParaVista(p, { cenario: 'nao-existe', andar: 'terreo' });
  assert.equal(so0.rooms.length, 5);
  assert.equal(planParaVista(p).rooms.length, 6);
});

test('contagem pelos nomes e comparação de cenário', () => {
  assert.deepEqual(contarComodos([{ name: 'Suíte' }, { name: 'Banho suíte' }, { name: 'Quarto 2' }, { name: 'Lavabo' }, { name: 'Sala' }]),
    { quartos: 2, suites: 1, banheiros: 2 });
  const p = casa();
  const t = compararCenario(p, p.cenarios[0], 3000);
  assert.equal(t.m2Novos, 12 + 2); // quarto 3×4 + banheiro cresceu 0,5×4
  assert.equal(t.custo, 42000);
  assert.equal(t.depois.quartos, t.antes.quartos + 1);
  const s = compararCenario(p, p.cenarios[1], 2500);
  assert.equal(s.m2Novos, 24 + 6);
  assert.equal(s.custo, 75000);
  assert.equal(s.removidos, 1);
  assert.equal(s.depois.area.superior, 16 + 24 + 6);
  assert.equal(s.depois.suites, 2);
  assert.equal(s.depois.banheiros, 2);
  assert.equal(compararCenario(p, p.cenarios[0], 'abc').custoM2, 3000);
});
