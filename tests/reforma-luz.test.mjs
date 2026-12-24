// Luzes da casa de reforma, com materiais inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const src = readFileSync(new URL('../src/modelo-luz.js', import.meta.url), 'utf8');
const nomes = [...new Set([...src.matchAll(/THREE\.(\w+)/g)].map((m) => m[1]))];
const falso = `const qualquer = () => new Proxy(function () {}, { get: (_, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => '' : qualquer()), apply: qualquer, construct: qualquer });
export const ` + nomes.map((n) => `${n} = qualquer()`).join(', ') + ';';
registerHooks({ resolve: (e, c, seguir) => (/^three/.test(e) ? { url: `data:text/javascript,${encodeURIComponent(falso)}`, shortCircuit: true } : seguir(e, c)) });
const { acender, luzesDaNoite, maisPertas } = await import('../src/modelo-luz.js');

test('no celular acendem as lâmpadas mais perto', () => {
  const l = (x) => [x, 0, 0, 1, 5, 1, 1, 1];
  assert.deepEqual(maisPertas([l(9), l(1), l(4), l(0)], 2, 0, 0, 0), [l(0), l(1)]);
});

test('de noite luminárias e janelas acendem; de dia voltam ao que eram', () => {
  const mat = (i) => ({ emissiveIntensity: i, emissive: { cor: null, set(c) { this.cor = c; } } });
  const luz = mat(0.5);
  const vidro = mat(1);
  const parede = mat(1);
  const lista = luzesDaNoite([['luzQuente', luz], ['janela', vidro], ['janela', vidro], ['reboco', parede]].map(([name, material]) => ({ name, material, userData: {} })));
  assert.equal(lista.length, 2);
  acender(lista, 0);
  assert.ok(luz.emissiveIntensity > 1 && vidro.emissiveIntensity > 0.4 && vidro.emissive.cor, 'acesas');
  acender(lista, 1);
  assert.deepEqual([luz.emissiveIntensity, vidro.emissiveIntensity, parede.emissiveIntensity], [0.5, 0, 1]);
});
