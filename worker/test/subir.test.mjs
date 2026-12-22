import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from '../src/index.js';
import { subir } from '../subir.mjs';
import { criarKV } from './apoio.mjs';

const CHAVE = 'chave-de-teste-0123456789';
const SCRIPT = fileURLToPath(new URL('../subir.mjs', import.meta.url));

function pastas() {
  const raiz = mkdtempSync(join(tmpdir(), 'estudio-'));
  const pasta = join(raiz, 'pacote');
  mkdirSync(join(raiz, '.estudio'));
  mkdirSync(pasta);
  writeFileSync(join(raiz, '.estudio', 'chave.txt'), `﻿${CHAVE}\r\n`);
  writeFileSync(join(pasta, 'a.json'), '{"a":1}');
  writeFileSync(join(pasta, 'b.JPG'), 'imagem');
  writeFileSync(join(pasta, 'ignorar.txt'), 'não vai');
  return { raiz, pasta };
}

test('linha de comando: envia, pula o igual e não mostra a chave', async (t) => {
  const env = { ESTUDIO_KV: criarKV(), CHAVE_ESTUDIO: CHAVE };
  const servidor = createServer(async (req, res) => {
    const partes = [];
    for await (const p of req) partes.push(p);
    const resposta = await worker.fetch(new Request('http://' + req.headers.host + req.url, {
      method: req.method,
      headers: req.headers,
      body: partes.length ? Buffer.concat(partes) : undefined,
    }), env);
    res.writeHead(resposta.status, Object.fromEntries(resposta.headers));
    res.end(Buffer.from(await resposta.arrayBuffer()));
  });
  servidor.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  const { raiz, pasta } = pastas();
  t.after(() => {
    servidor.close();
    rmSync(raiz, { recursive: true, force: true });
  });

  async function rodar(...args) {
    const filho = spawn(process.execPath, [SCRIPT, ...args], {
      env: { ...process.env, HOME: raiz, USERPROFILE: raiz, ESTUDIO_API: `http://127.0.0.1:${servidor.address().port}` },
    });
    let saida = '';
    filho.stdout.on('data', (d) => { saida += d; });
    filho.stderr.on('data', (d) => { saida += d; });
    const [codigo] = await once(filho, 'close');
    assert.ok(!saida.includes(CHAVE), 'a chave não pode aparecer');
    return { codigo, saida };
  }

  const um = await rodar(pasta, 'demo', 'Projeto Demo', 'sala');
  assert.equal(um.codigo, 0, um.saida);
  assert.match(um.saida, /OK: 2 arquivo/);
  const { projetos, v } = await env.ESTUDIO_KV.get('indice', 'json');
  assert.deepEqual([projetos[0].nome, projetos[0].tipo], ['Projeto Demo', 'sala']);
  assert.deepEqual(projetos[0].arquivos.map((a) => [a.nome, a.tipo]), [['a.json', 'application/json'], ['b.JPG', 'image/jpeg']]);

  const dois = await rodar(pasta, 'demo', 'Projeto Demo', 'sala');
  assert.equal(dois.codigo, 0, dois.saida);
  assert.equal(dois.saida.match(/igual, pulado/g).length, 2);
  assert.equal((await env.ESTUDIO_KV.get('indice', 'json')).v, v, 'nada mudou, nada gravado');

  env.CHAVE_ESTUDIO = 'outra-chave-9876543210';
  const tres = await rodar(pasta, 'demo');
  assert.equal(tres.codigo, 1);
  assert.match(tres.saida, /HTTP 401/);
  assert.equal((await rodar()).codigo, 1);
});

test('falha se o índice não confirmar o sha ou se o arquivo passar de 24 MB', async (t) => {
  const { raiz, pasta } = pastas();
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  const linhas = [];
  const opcoes = { pasta, id: 'demo', chave: CHAVE, esperas: [0, 0], log: (l) => linhas.push(l) };

  // Servidor que aceita o envio mas nunca atualiza o índice.
  let leituras = 0;
  const surdo = async (url, init) => {
    if (init.method === 'GET') leituras++;
    return Response.json(init.method === 'GET' ? { v: 0, projetos: [] } : { ok: true });
  };
  assert.equal(await subir({ ...opcoes, buscar: surdo }), false);
  assert.equal(leituras, 3);
  assert.ok(linhas.includes('NÃO CONFERE no servidor: a.json, b.JPG'));

  writeFileSync(join(pasta, 'grande.ply'), Buffer.alloc(24 * 1024 * 1024 + 1));
  const env = { ESTUDIO_KV: criarKV(), CHAVE_ESTUDIO: CHAVE };
  const real = (url, init) => worker.fetch(new Request(url, init), env);
  assert.equal(await subir({ ...opcoes, buscar: real }), false);
  assert.ok(linhas.includes('FALHOU: grande.ply: maior que 24 MB'));
  assert.equal((await env.ESTUDIO_KV.get('indice', 'json')).projetos[0].arquivos.length, 2);

  await assert.rejects(subir({ ...opcoes, chave: 'com espaço', buscar: real }), (e) => !e.message.includes('com espaço'));
});
