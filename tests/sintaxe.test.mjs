import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

// Os outros testes não importam app.js nem os módulos de tela; um erro de sintaxe ali derruba o site inteiro.
const dir = new URL('../src/', import.meta.url);
test('todos os módulos de src têm sintaxe válida', () => {
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
    const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: readFileSync(new URL(f, dir)), encoding: 'utf8' });
    assert.equal(r.status, 0, `${f}: ${r.stderr}`);
  }
});