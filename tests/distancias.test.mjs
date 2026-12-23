import { test } from 'node:test';
import assert from 'node:assert/strict';
import { folgasLivres, textoFolga } from '../src/distancias.js';

const peca = { x: 1, z: 1, width: 1, depth: 0.5, height: 0.8, rotY: 0 };
const faces = [{ axis: 'x', pos: 0, from: 0, to: 4, sinal: 1 }, { axis: 'x', pos: 4, from: 0, to: 4, sinal: -1 }];

test('folga até a parede e o vizinho, apertada abaixo de 60 cm', () => {
  const vizinho = { x: 2.23, z: 1, width: 0.5, depth: 0.5, height: 0.8, rotY: 0 };
  const r = Object.fromEntries(folgasLivres(peca, { faces, others: [vizinho] }).map((f) => [f.lado, f]));
  assert.equal(Math.round(r['-x'].dist * 100), 50);
  assert.equal(r['-x'].apertado, true);
  assert.equal(Math.round(r['+x'].dist * 100), 48);
  assert.equal(r['+z'], undefined);
});

test('exatamente 60 cm não é apertado; encostado e fora do alcance não aparecem', () => {
  assert.equal(folgasLivres({ ...peca, x: 1.1 }, { faces })[0].apertado, false);
  assert.deepEqual(folgasLivres({ ...peca, x: 0.5 }, { faces }).map((f) => f.lado), []);
});

test('peça girada usa a pegada girada; vizinho fora da frente não conta', () => {
  const [esq] = folgasLivres({ ...peca, rotY: Math.PI / 2 }, { faces });
  assert.equal(Math.round(esq.dist * 100), 75);
  assert.deepEqual(folgasLivres(peca, { others: [{ ...peca, x: 3, z: 3 }] }), []);
});

test('texto em cm abaixo de 1 m', () => {
  assert.equal(textoFolga(0.484), '48 cm');
  assert.equal(textoFolga(1.2), '1,20 m');
});
