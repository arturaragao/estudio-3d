import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CITIES,
  checkCollision,
  clampFurnitureToRoom,
  computeSunPosition,
  distance3D,
  getOrientedFootprintBox,
  parseProject,
  polygonArea3D,
  serializeProject,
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

test('checkCollision detecta sobreposição e ignora peças separadas', () => {
  const boxA = getOrientedFootprintBox({ width: 1, depth: 1, height: 1, x: 0, y: 0, z: 0, rotY: 0 });
  const boxB = getOrientedFootprintBox({ width: 1, depth: 1, height: 1, x: 0.5, y: 0, z: 0, rotY: 0 });
  const boxC = getOrientedFootprintBox({ width: 1, depth: 1, height: 1, x: 2.0, y: 0, z: 0, rotY: 0 });
  assert.equal(checkCollision(boxA, boxB), true);
  assert.equal(checkCollision(boxA, boxC), false);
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

test('serializeProject e parseProject preservam estado e rejeitam JSON inválido', () => {
  const raw = serializeProject({
    sceneName: 'Sala Teste',
    city: 'itajai',
    sunMonth: 9,
    sunHour: 15,
    measurements: [{ id: '1', type: 'line', points: [], value: 2.1 }],
    clipBoxes: [],
    furniture: [{ id: 'f1', name: 'Sofá', width: 2.1, depth: 0.9, height: 0.85, x: 0, y: 0, z: 0, rotY: 0, status: 'build' }],
  });
  const parsed = parseProject(raw);
  assert.equal(parsed.sceneName, 'Sala Teste');
  assert.equal(parsed.city, 'itajai');
  assert.equal(parsed.measurements.length, 1);
  assert.equal(parsed.furniture.length, 1);

  assert.throws(() => parseProject('não é json'), /inválido/i);
  assert.throws(() => parseProject('{"schema":"outro"}'), /não reconhecido/i);
});
