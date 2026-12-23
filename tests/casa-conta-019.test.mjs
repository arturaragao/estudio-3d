import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { criarCasaPendente } from '../src/casa-conta.js';

const sha = (texto) => createHash('sha256').update(texto).digest('hex');
/** Armazenamento do aparelho: sobrevive a "fechar a página" (um novo criarCasaPendente sobre ele). */
const aparelho = () => {
  const m = new Map();
  let t = 0;
  const abrir = () => criarCasaPendente({
    ler: async (k) => structuredClone(m.get(k) ?? null),
    gravar: async (v, k) => { if (m.cheio) throw new Error('sem espaço'); if (v) m.set(k, structuredClone(v)); else m.delete(k); },
    resumo: async (texto) => sha(texto),
    agora: () => t,
  });
  return { m, abrir, passar: (ms) => { t += ms; } };
};
const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

test('mudança da casa fechada antes do envio continua pendente ao reabrir e sobe', async () => {
  const a = aparelho();
  await a.abrir().mudou('sitio', 'casa sem a cadeira', sha('casa'));
  const reaberto = a.abrir();
  assert.equal(await reaberto.conferir('sitio', sha('casa')), 'subir');
  assert.equal(reaberto.atual().texto, 'casa sem a cadeira');
  await reaberto.subiu('casa sem a cadeira', sha('casa sem a cadeira'));
  assert.equal(a.abrir().atual(), null);
  await a.abrir().pronta;
  assert.equal(await a.abrir().conferir('sitio', sha('qualquer')), 'nada');
});

test('conta mudada por outro aparelho: não sobe por cima e a versão não escolhida fica guardada', async () => {
  for (const [qual, fica, guarda] of [['aqui', 'daqui', 'do outro'], ['conta', 'do outro', 'daqui']]) {
    const a = aparelho();
    await a.abrir().mudou('sitio', 'daqui', sha('base'));
    const c = a.abrir();
    assert.equal(await c.conferir('sitio', sha('do outro')), 'conflito');
    await c.conflitar('do outro', sha('do outro'));
    const reaberto = a.abrir();
    assert.equal(await reaberto.conferir('sitio', sha('do outro')), 'conflito', 'reabrir não esquece a pergunta');
    a.m.cheio = true;
    await assert.rejects(reaberto.escolher(qual));
    assert.equal(reaberto.atual().texto, 'daqui');
    assert.ok(reaberto.atual().outra, 'sem espaço para a cópia, nada muda');
    a.m.cheio = false;
    assert.deepEqual(await reaberto.escolher(qual), { qual, texto: fica });
    assert.equal(reaberto.atual()?.base, qual === 'aqui' ? sha('do outro') : undefined);
    assert.equal(await reaberto.trocarCopia(fica), guarda);
    assert.equal(await reaberto.trocarCopia(guarda), fica, 'trocar de volta também funciona');
  }
});

test('envio que chegou sem resposta, listagem atrasada e edição durante o envio', async () => {
  const a = aparelho();
  const c = a.abrir();
  await c.mudou('sitio', 'um', sha('zero'));
  assert.equal(await a.abrir().conferir('sitio', sha('um')), 'feito', 'já estava na conta');
  await c.mudou('sitio', 'dois', sha('um'));
  await c.mudou('sitio', 'três', sha('não vale'));
  assert.equal(c.atual().base, sha('zero'), 'a base é a da primeira mudança não enviada');
  await c.subiu('dois', sha('dois'));
  assert.equal(c.atual().base, sha('dois'), 'o que foi mexido durante o envio continua pendente');
  assert.equal(await c.conferir('sitio', sha('zero')), 'subir', 'a conta ainda lista o que este aparelho substituiu');
  a.passar(10 * 60 * 1000);
  assert.equal(await c.conferir('sitio', sha('zero')), 'conflito');
});

test('app.js: a pendência da casa é retomada ao reabrir e conferida antes de subir', () => {
  assert.match(app, /pendenteDe\(arquivo\)\.mudou\(conta\.projeto, texto/);
  assert.match(app, /saved\.planta = p\.texto/);
  assert.match(app, /pendenteDe\(nome\)\.conferir\(id, naConta\)[\s\S]+await nuvem\.subir\(id, nome, corpo\)/);
  assert.match(app, /casaPendente\.conferir\(p\.id, naConta\)/);
});

test('app.js: casa vinda de outro aparelho zera o desfazer antes de abrir', () => {
  assert.match(app, /zerarDesfazer\(\); \/\/ desfazer não pode trazer[^\n]*\r?\n\s+abrirPlantaObjeto\(raw\)/);
});
