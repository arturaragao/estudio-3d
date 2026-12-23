import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('nenhum controle da tela anterior sumiu (IDs e ações data-*)', () => {
  const antes = JSON.parse(fs.readFileSync(new URL('./controles-0.15.json', import.meta.url), 'utf8'));
  assert.ok(antes.length > 100);
  assert.deepEqual(antes.filter((c) => !html.includes(c)), []);
});

test('cada ID aparece uma vez só', () => {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
});

test('fontes servidas pelo próprio site, com a licença', () => {
  for (const f of ['RedHatDisplay.ttf', 'RedHatText.ttf', 'RedHatDisplay-OFL.txt', 'RedHatText-OFL.txt']) {
    assert.ok(fs.existsSync(new URL(`../assets/fonts/${f}`, import.meta.url)), f);
  }
});
