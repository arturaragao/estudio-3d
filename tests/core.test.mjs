import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CITIES,
  checkCollision,
  clampFurnitureToRoom,
  computeCutFillVolume,
  computeRenovationEstimate,
  computeSunPosition,
  distance3D,
  getOrientedFootprintBox,
  parseProject,
  polygonArea3D,
  runErgonomicsChecks,
  serializeProject,
  snapAngleRad,
  snapValue,
} from '../src/geometry.js';

test('distance3D calcula distância euclidiana 3D em metros', () => {
  assert.equal(distance3D({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 }), 5);
  assert.ok(Math.abs(distance3D({ x: 1, y: 2, z: 3 }, { x: 1, y: 2, z: 4.5 }) - 1.5) < 1e-9);
});

test('polygonArea3D calcula área de piso e parede vertical em m²', () => {
  const floorRect = [
    { x: 0, y: 0, z: 0 },
    { x: 4, y: 0, z: 0 },
    { x: 4, y: 0, z: 3 },
    { x: 0, y: 0, z: 3 },
  ];
  assert.ok(Math.abs(polygonArea3D(floorRect) - 12) < 1e-6);

  const wallRect = [
    { x: 0, y: 0, z: 0 },
    { x: 2.5, y: 0, z: 0 },
    { x: 2.5, y: 2.7, z: 0 },
    { x: 0, y: 2.7, z: 0 },
  ];
  assert.ok(Math.abs(polygonArea3D(wallRect) - 6.75) < 1e-6);
});

test('clampFurnitureToRoom mantém móvel dentro dos limites do cômodo', () => {
  const bounds = { minX: -2.6, maxX: 2.6, minZ: -2.05, maxZ: 2.05 };
  const clamped = clampFurnitureToRoom(
    { width: 2.0, depth: 1.0, height: 0.8, x: 5.0, z: -4.0, rotY: 0 },
    bounds
  );
  assert.ok(Math.abs(clamped.x - 1.6) < 1e-6);
  assert.ok(Math.abs(clamped.z - (-1.55)) < 1e-6);
});

test('checkCollision e snapValue/snapAngleRad funcionam corretamente', () => {
  const boxA = getOrientedFootprintBox({ width: 1, depth: 1, height: 1, x: 0, y: 0, z: 0, rotY: 0 });
  const boxB = getOrientedFootprintBox({ width: 1, depth: 1, height: 1, x: 0.5, y: 0, z: 0, rotY: 0 });
  const boxC = getOrientedFootprintBox({ width: 1, depth: 1, height: 1, x: 2.0, y: 0, z: 0, rotY: 0 });
  assert.equal(checkCollision(boxA, boxB), true);
  assert.equal(checkCollision(boxA, boxC), false);

  assert.ok(Math.abs(snapValue(1.24, 0.1) - 1.2) < 1e-9);
  assert.ok(Math.abs(snapAngleRad((16 * Math.PI) / 180, 15) - (15 * Math.PI) / 180) < 1e-9);
});

test('runErgonomicsChecks detecta colisão, passagem estreita e porta bloqueada', () => {
  const bounds = { minX: -2.6, maxX: 2.6, minZ: -2.05, maxZ: 2.05 };
  const doorSwing = { x: 2.6, z: 1.25, radius: 0.85 };
  const items = [
    { id: '1', name: 'Sofá', width: 2.0, depth: 0.9, height: 0.85, x: 0, y: 0, z: 0, rotY: 0, status: 'build' },
    { id: '2', name: 'Mesa', width: 1.0, depth: 0.6, height: 0.75, x: 0, y: 0, z: 1.15, rotY: 0, status: 'build' },
    { id: '3', name: 'Poltrona', width: 0.8, depth: 0.8, height: 0.8, x: 2.1, y: 0, z: 1.2, rotY: 0, status: 'build' },
  ];
  const findings = runErgonomicsChecks(items, bounds, doorSwing);
  assert.ok(findings.some((f) => f.title.includes('Passagem estreita')));
  assert.ok(findings.some((f) => f.title.includes('Porta bloqueada')));
});

test('computeRenovationEstimate calcula m² de piso, paredes, caixas e tinta', () => {
  const est = computeRenovationEstimate(
    { width: 5.2, depth: 4.1, height: 2.7 },
    [{ status: 'build' }, { status: 'keep' }, { status: 'demolish' }]
  );
  assert.equal(est.floorAreaM2, 21.32);
  assert.ok(est.floorBoxes >= 12);
  assert.ok(est.paintLiters >= 9);
  assert.equal(est.counts.build, 1);
});

test('computeCutFillVolume calcula corte, aterro e caminhões em terreno plano inclinado', () => {
  const flatHeight = () => 5.0;
  const res = computeCutFillVolume({ x: 0, z: 0, w: 10, d: 10, elevation: 4.0 }, flatHeight, 1.0);
  assert.equal(res.cutM3, 100);
  assert.equal(res.fillM3, 0);
  assert.equal(res.trucks12m3, 9);
});

test('computeSunPosition retorna sol mais alto ao meio-dia e no verão em SC', () => {
  const { lat, lon } = CITIES.blumenau;
  const noonSummer = computeSunPosition(lat, lon, 12, 12);
  const noonWinter = computeSunPosition(lat, lon, 6, 12);
  const night = computeSunPosition(lat, lon, 6, 22);

  assert.equal(noonSummer.isDaylight, true);
  assert.ok(noonSummer.elevationDeg > noonWinter.elevationDeg);
  assert.equal(night.isDaylight, false);
});

test('serializeProject e parseProject preservam estado v0.2.0 e rejeitam JSON inválido', () => {
  const raw = serializeProject({
    sceneName: 'Sala Teste',
    city: 'itajai',
    sunMonth: 9,
    sunHour: 15,
    wallFinish: 'areia',
    floorFinish: 'concrete',
    measurements: [{ id: '1', type: 'line', points: [], value: 2.1 }],
    clipBoxes: [],
    furniture: [{ id: 'f1', name: 'Sofá', width: 2.1, depth: 0.9, height: 0.85, x: 0, y: 0, z: 0, rotY: 0, status: 'build' }],
    plateau: { x: 2, z: -3, w: 14, d: 12, elevation: 4.2 },
  });
  const parsed = parseProject(raw);
  assert.equal(parsed.sceneName, 'Sala Teste');
  assert.equal(parsed.wallFinish, 'areia');
  assert.equal(parsed.floorFinish, 'concrete');
  assert.equal(parsed.plateau.w, 14);

  assert.throws(() => parseProject('não é json'), /inválido/i);
  assert.throws(() => parseProject('{"schema":"outro"}'), /não reconhecido/i);
});

test('todo modelo real tem arquivo .glb e item no catálogo', async () => {
  const { REAL_MODELS, FURNITURE_CATALOG } = await import('../src/geometry.js');
  const { readFileSync } = await import('node:fs');
  for (const [kind, m] of Object.entries(REAL_MODELS)) {
    assert.equal(readFileSync(new URL(`../${m.file}`, import.meta.url)).subarray(0, 4).toString(), 'glTF');
    assert.ok(FURNITURE_CATALOG.some((f) => f.kind === kind));
  }
});

test('peças aprovadas da sala e cozinha usam o desenho; as do catálogo, o .glb', async () => {
  const { PECAS_APROVADAS, usaModeloReal, FURNITURE_CATALOG } = await import('../src/geometry.js');
  const { PLAN_PRESETS } = await import('../src/plan-presets.js');
  const apto = PLAN_PRESETS['apto-2q'].furniture;
  for (const [kind, name] of Object.entries(PECAS_APROVADAS)) {
    const peca = apto.find((f) => f.kind === kind && f.name === name);
    assert.ok(peca, `preset sem ${name}`);
    assert.equal(usaModeloReal(peca), false);
    for (const c of FURNITURE_CATALOG.filter((f) => f.kind === kind)) assert.equal(usaModeloReal(c), true, c.name);
  }
  assert.ok(!apto.some((f) => f.kind === 'ventilador'));
  const { categoriaDe } = await import('../src/catalogo.js');
  assert.equal(categoriaDe('vaso-sanitario'), 'banho');
  assert.equal(categoriaDe('guarda-roupa-4p'), 'quarto');
  assert.equal(categoriaDe('pergolado-madeira'), 'externa');
});

test('cadeira encaixada sob a mesa não é colisão; em cima dela é', async () => {
  const { isTuckedChair } = await import('../src/geometry.js');
  const mesa = { id: 'm', name: 'Mesa', kind: 'mesa-toalha', width: 1.47, depth: 0.87, height: 0.76, x: 0, y: 0, z: 0, rotY: 0, status: 'keep' };
  const cad = (z) => ({ id: 'c', name: 'Cadeira', kind: 'cadeira-concha', width: 0.55, depth: 0.56, height: 0.79, x: 0, y: 0, z, rotY: 0, status: 'keep' });
  assert.equal(isTuckedChair(mesa, cad(0.62)), true);
  assert.equal(isTuckedChair(cad(0.1), mesa), false);
  assert.equal(runErgonomicsChecks([mesa, cad(0.62)]).length, 0);
  assert.ok(runErgonomicsChecks([mesa, cad(0.1)]).some((f) => f.severity === 'bad'));
});
