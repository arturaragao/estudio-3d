import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comparaVersao } from '../src/novidades.js';
const ler = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('compara versões por número, não por texto', () => {
  assert.ok(comparaVersao('0.14.10', '0.14.9') > 0);
  assert.ok(comparaVersao('0.14.1', '0.15.0') < 0);
  assert.equal(comparaVersao('0.14.1', '0.14.1'), 0);
});

test('version.json, index.html e novidades.json andam juntos', () => {
  const { version } = JSON.parse(ler('version.json'));
  assert.ok(ler('index.html').includes(`src/app.js?v=${version}`));
  assert.equal(JSON.parse(ler('novidades.json')).versoes[0].v, version);
});
