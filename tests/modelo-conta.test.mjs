// A cópia do modelo no aparelho pertence à conta que a baixou. Página e motor de mentira.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { criarModeloUI } from '../src/modelo-ui.js';

const sha = (t) => createHash('sha256').update(t).digest('hex');
const BIN = 'dados inventados';
const MODELO = JSON.stringify({
  formato: 'modelo-fiel', versao: 1, encaixe: { E: 0, N: 0, cota: 0, giro: 0 },
  arquivos: [{ nome: 'modelo-a.bin', sha: sha(BIN), tamanho: BIN.length, etapa: 1 }], itens: [],
});

function montar() {
  const els = new Map();
  const el = () => ({ hidden: false, textContent: '', dataset: {}, addEventListener() {}, setAttribute() {}, replaceChildren() {} });
  globalThis.document = { getElementById: (id) => { if (!els.has(id)) els.set(id, el()); return els.get(id); }, querySelectorAll: () => [], addEventListener() {}, createElement: el };
  const banco = new Map([['pacote', 'terreno'], ['scan:casa', 'scan']]);
  const t = { banco, els, conta: 'A', online: true, baixados: 0, aoBaixar: () => {}, extra: [], erros: [], semModelo: false };
  const engine = {
    cb: {}, keysPressed: new Set(), modelo: null, modeloAtivo: () => Boolean(engine.modelo),
    fecharModelo() { engine.modelo = null; },
    async abrirModelo(m, _l, obter) { engine.modelo = { itens: m.itens }; for (const a of m.arquivos) await obter(a); },
  };
  t.engine = engine;
  t.ui = criarModeloUI({
    engine, registrarErro: (o) => t.erros.push(o), ler: async (k) => banco.get(k) || null, chaves: async () => [...banco.keys()],
    gravar: async (v, k) => { if (v) banco.set(k, v); else banco.delete(k); },
    situacao: () => ({
      projeto: 'p', pack: { cE: 0, cN: 0, baseH: 0 }, noSitio: true, conta: t.conta,
      remotos: t.online ? (t.semModelo ? [] : [{ nome: 'modelo.json', sha: sha(MODELO) }, ...t.extra]) : null,
      baixar: async (nome) => { t.baixados++; t.aoBaixar(nome); return new Blob([nome === 'modelo.json' ? MODELO : BIN]); },
    }),
  });
  return t;
}

test('sair fecha modelo e ficha na hora; só a mesma conta reabre a cópia', async () => {
  const t = montar();
  await t.ui.atualizar();
  assert.ok(t.engine.modelo);
  assert.equal(t.banco.get('modelo:p').conta, 'A');
  document.getElementById('ficha-item').hidden = false;
  t.conta = null;
  t.ui.sair();
  assert.ok(!t.engine.modelo && document.getElementById('ficha-item').hidden);
  t.online = false;
  for (const conta of [null, 'B']) {
    t.conta = conta;
    await t.ui.atualizar();
    assert.equal(t.engine.modelo, null);
  }
  t.conta = 'A';
  t.baixados = 0;
  await t.ui.atualizar();
  assert.ok(t.engine.modelo);
  assert.equal(t.baixados, 0);
});

test('sair no meio da carga: nada aparece nem fica guardado como completo', async () => {
  const t = montar();
  t.aoBaixar = (nome) => { if (nome === 'modelo-a.bin') { t.conta = null; t.ui.sair(); } };
  await t.ui.atualizar();
  assert.equal(t.engine.modelo, null);
  assert.ok(!t.banco.has('modelo:p'));
});

test('Esquecer apaga tudo do modelo, de qualquer projeto, e só dele', async () => {
  const t = montar();
  await t.ui.atualizar();
  t.banco.set('modelo-arq:sobra', 'x').set('modelo:outro', 'x');
  await t.ui.esquecer();
  assert.equal(t.engine.modelo, null);
  assert.deepEqual([...t.banco.keys()], ['pacote', 'scan:casa']);
});

test('falha ao baixar ou ler a casa de reforma não toca no modelo aberto', async () => {
  for (const falha of [() => { throw new Error('rede'); }, () => {}]) { // sem rede; arquivo que não é um índice
    const t = montar();
    let aberturas = 0;
    const abrir = t.engine.abrirModelo;
    t.engine.abrirModelo = (...x) => { aberturas++; return abrir(...x); };
    t.extra = [{ nome: 'reforma.json', sha: 'r1' }];
    t.aoBaixar = (nome) => { if (nome === 'reforma.json') falha(); };
    await t.ui.atualizar();
    await t.ui.atualizar();
    assert.ok(t.engine.modelo);
    assert.equal(aberturas, 1);
    assert.ok(!t.erros.includes('modelo do sítio'), t.erros.join());
    assert.ok(t.erros.includes('casa de reforma'));
  }
});

test('modelo.json apagado da conta leva junto a cópia da reforma no aparelho', async () => {
  const t = montar();
  await t.ui.atualizar();
  t.banco.set('modelo:p:reforma', { conta: 'A', arqs: ['r'] }).set('modelo-arq:r', 'x');
  t.semModelo = true;
  await t.ui.atualizar();
  assert.deepEqual([...t.banco.keys()], ['pacote', 'scan:casa']);
});
