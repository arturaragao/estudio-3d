// sw.js num navegador de mentira: rede, caches e abas controlados pelo teste.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const CODIGO = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const B = 'https://x.io/estudio/';
const LIB = 'https://esm.sh/three@1';

function navegador() {
  const lojas = new Map();
  const on = {};
  const n = { lojas, on, cheio: false, fora: false, versao: '1.0.0', marca: undefined, pedidos: [], instalado: true, aoPedir: () => {} };
  const abrir = (nome) => {
    if (!lojas.has(nome)) lojas.set(nome, new Map());
    const m = lojas.get(nome);
    const url = (x) => (typeof x === 'string' ? x : x.url);
    return {
      async put(k, r) { if (n.cheio) throw new Error('QuotaExceededError'); m.set(url(k), await r.text()); },
      async match(k) { return m.has(url(k)) ? new Response(m.get(url(k))) : undefined; },
    };
  };
  n.guardar = (nome, k, texto) => abrir(nome).put(k, new Response(texto));
  const rede = async (pedido, opcoes = {}) => {
    const url = typeof pedido === 'string' ? pedido : pedido.url;
    n.pedidos.push([url, opcoes.cache]);
    n.aoPedir(url);
    if (n.fora) throw new TypeError('sem internet');
    const u = new URL(url);
    if (u.pathname.endsWith('version.json')) return Response.json({ version: n.versao, sw: n.marca });
    if (url === B) return new Response(`<link href="ui.css?v=${n.versao}"><script src="src/app.js?v=${n.versao}"></script>`);
    if (u.pathname.endsWith('ui.css')) return new Response(`@font-face { src: url('assets/letra.ttf') format('truetype'); }`);
    if (u.pathname.endsWith('app.js')) return new Response(`import './b.js?v=${n.versao}'; // app ${n.versao}`);
    return new Response(`${u.pathname} ${n.versao}`);
  };
  vm.runInNewContext(CODIGO, {
    URL, Response, Date, Map, Set, Promise, location: { origin: 'https://x.io' }, clients: { async claim() {} }, fetch: rede,
    registration: { scope: B, async unregister() { n.instalado = false; } },
    caches: { open: async (x) => abrir(x), keys: async () => [...lojas.keys()], delete: async (x) => lojas.delete(x) },
    self: { addEventListener: (t, f) => { on[t] = f; }, skipWaiting() {} },
  });
  n.pedir = async (url, { mode = 'cors', aba = '' } = {}) => {
    let r;
    const espera = [];
    on.fetch({ request: { method: 'GET', url, mode }, clientId: mode === 'navigate' ? '' : aba, resultingClientId: aba, respondWith: (x) => { r = x; }, waitUntil: (x) => espera.push(x) });
    r = await r;
    await Promise.all(espera);
    return r && { ok: r.ok, texto: r.type === 'error' ? 'ERRO' : await r.text() };
  };
  n.copiar = async (versao, usados = [`${B}assets/f.ttf`, LIB]) => {
    let p;
    on.message({ data: { versao, guardar: usados }, waitUntil: (x) => { p = x; } });
    await p;
  };
  n.pronta = (v) => Boolean(lojas.get(`estudio3d-copia-v${v}`)?.has(`${B}__copia-pronta`));
  return n;
}

test('cota cheia ou cache com defeito não troca a resposta boa da rede', async () => {
  const n = navegador();
  n.cheio = true;
  assert.match((await n.pedir(B, { mode: 'navigate' })).texto, /app\.js/);
  assert.match((await n.pedir(`${B}src/app.js?v=1.0.0`)).texto, /app 1\.0\.0/);
  assert.equal((await n.pedir(LIB)).texto, '/three@1 1.0.0');
  await n.copiar('1.0.0');
  assert.equal(n.pronta('1.0.0'), false);
});

test('com internet tudo do site vem conferido da rede: a versão nova aparece no primeiro recarregar', async () => {
  const n = navegador();
  await n.copiar('1.0.0');
  assert.ok(n.pronta('1.0.0'));
  n.versao = '1.1.0';
  n.pedidos.length = 0;
  assert.match((await n.pedir(`${B}?r=5`, { mode: 'navigate' })).texto, /v=1\.1\.0/);
  await n.pedir(`${B}src/app.js?v=1.1.0`);
  assert.deepEqual(n.pedidos.filter(([u]) => !u.includes('version.json')), [[B, 'no-cache'], [`${B}src/app.js?v=1.1.0`, 'no-cache']]);
});

test('sem internet abre a versão mais nova completa, com qualquer query, sem misturar', async () => {
  const n = navegador();
  await n.copiar('1.0.0');
  n.versao = '1.1.0';
  await n.pedir(B, { mode: 'navigate' }); // viu o index novo, mas a cópia dele ainda não existe
  n.fora = true;
  assert.match((await n.pedir(`${B}?x=1`, { mode: 'navigate', aba: 'a' })).texto, /v=1\.0\.0/);
  assert.match((await n.pedir(`${B}src/b.js?v=1.0.0`, { aba: 'a' })).texto, /b\.js 1\.0\.0/); // achado pelo import
  assert.equal((await n.pedir(`${B}src/app.js?v=1.1.0`)).texto, 'ERRO');
  n.fora = false; // a internet voltou no meio: a aba continua com os módulos da própria cópia
  assert.match((await n.pedir(`${B}src/app.js?v=1.0.0`, { aba: 'a' })).texto, /app 1\.0\.0/);
  await n.copiar('1.1.0');
  assert.ok(n.pronta('1.1.0') && !n.lojas.has('estudio3d-copia-v1.0.0'));
  n.fora = true;
  assert.match((await n.pedir(`${B}index.html?r=2`, { mode: 'navigate' })).texto, /v=1\.1\.0/);
});

test('ordem das versões é numérica e cópia incompleta não conta', async () => {
  const n = navegador();
  for (const v of ['0.9.0', '0.10.0', '0.11.0']) {
    await n.guardar(`estudio3d-copia-v${v}`, B, `index ${v}`);
    if (v !== '0.11.0') await n.guardar(`estudio3d-copia-v${v}`, `${B}__copia-pronta`, v);
  }
  n.fora = true;
  assert.equal((await n.pedir(B, { mode: 'navigate' })).texto, 'index 0.10.0');
});

test('site que muda durante a cópia: a cópia nova não vale e a antiga fica', async () => {
  const n = navegador();
  await n.copiar('1.0.0');
  n.versao = '1.1.0';
  n.aoPedir = (u) => { if (u.includes('app.js')) n.versao = '1.2.0'; };
  await n.copiar('1.1.0');
  assert.ok(n.pronta('1.0.0') && !n.lojas.has('estudio3d-copia-v1.1.0'));
});

test('não lê nem apaga caches dos outros apps do domínio', async () => {
  const n = navegador();
  await n.guardar('outro-app', LIB, 'do outro app');
  await n.guardar('outro-app', B, 'index do outro app');
  assert.equal((await n.pedir(LIB)).texto, '/three@1 1.0.0');
  await n.copiar('1.0.0');
  n.marca = 'desligar';
  await n.pedir(B, { mode: 'navigate' });
  assert.deepEqual([...n.lojas.keys()], ['outro-app']);
});

test('desligamento de emergência: apaga as cópias, desinstala e para de atender', async () => {
  const n = navegador();
  await n.copiar('1.0.0');
  n.marca = 'desligar';
  assert.ok((await n.pedir(B, { mode: 'navigate' })).ok);
  assert.equal(n.instalado, false);
  assert.equal(await n.pedir(`${B}src/app.js?v=1.0.0`), undefined);
  await n.copiar('1.0.0');
  assert.equal(n.lojas.size, 0);
});

test('móveis .glb ficam guardados só conforme o uso e passam de uma versão para outra; a fonte do CSS entra na cópia', async () => {
  const n = navegador();
  await n.copiar('1.0.0', [`${B}assets/moveis/a.glb`]);
  assert.deepEqual([...n.lojas.get('estudio3d-copia-moveis').keys()], [`${B}assets/moveis/a.glb`]);
  assert.ok(n.lojas.get('estudio3d-copia-v1.0.0').has(`${B}assets/letra.ttf`));
  assert.ok(!n.lojas.get('estudio3d-copia-v1.0.0').has(`${B}assets/moveis/a.glb`));
  await n.pedir(`${B}assets/moveis/b.glb`);
  n.versao = '1.1.0';
  await n.copiar('1.1.0', []);
  n.fora = true;
  assert.match((await n.pedir(`${B}assets/moveis/b.glb`)).texto, /b\.glb 1\.0\.0/);
  assert.match((await n.pedir(`${B}assets/moveis/a.glb`)).texto, /a\.glb/);
  assert.equal((await n.pedir(`${B}assets/moveis/c.glb`)).texto, 'ERRO');
});

test('conta, API e outras origens passam direto', async () => {
  const n = navegador();
  for (const u of ['https://api.x.dev/projetos', 'https://www.googleapis.com/a', `${B}version.json?t=1`, 'https://x.io/outro-app/a.js']) assert.equal(await n.pedir(u), undefined);
});
