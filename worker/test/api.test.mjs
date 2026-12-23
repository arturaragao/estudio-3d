import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import padrao, { criarWorker } from '../src/index.js';
import { criarKV } from './apoio.mjs';

const sha = (x) => createHash('sha256').update(x).digest('hex');
const CLIENT_ID = '52135680165-osm3mvv6adf2id28e67u5s67rs1kf6js.apps.googleusercontent.com';
const EMAIL = 'Conta.Teste@exemplo.invalid';
const CONTA = sha('dieta-auth-v1:' + EMAIL.toLowerCase());
const CHAVE = 'chave-de-teste-0123456789';
const MB24 = 24 * 1024 * 1024;

// Google simulado: cada token tem a sua resposta de tokeninfo e userinfo.
const tokens = new Map();
let chamadasGoogle = 0;
globalThis.fetch = async (url, init) => {
  chamadasGoogle++;
  const u = new URL(url);
  const idToken = u.searchParams.get('id_token');
  const token = idToken || u.searchParams.get('access_token') || init.headers.Authorization.slice(7);
  const t = tokens.get(token);
  if (!t) return new Response('{}', { status: 400 });
  return Response.json(u.pathname.endsWith('/userinfo') ? t.usuario : t.info);
};

const emUmaHora = () => String(Math.floor(Date.now() / 1000) + 3600);
function novoToken(nome, { info = {}, usuario = {} } = {}) {
  tokens.set(nome, {
    info: { aud: CLIENT_ID, azp: CLIENT_ID, exp: emUmaHora(), ...info },
    usuario: { email: EMAIL, email_verified: true, ...usuario },
  });
  return nome;
}

function montar(extraEnv = {}) {
  const worker = criarWorker(CONTA);
  const env = { ESTUDIO_KV: criarKV(), CHAVE_ESTUDIO: CHAVE, ...extraEnv };
  const chamar = (metodo, caminho, { headers = { 'X-Chave-Estudio': CHAVE }, body } = {}) => worker.fetch(
    new Request('https://api.teste' + caminho, { method: metodo, headers, body, duplex: 'half' }),
    env,
  );
  return { chamar, env, kv: env.ESTUDIO_KV };
}
const bearer = (t) => ({ headers: { Authorization: `Bearer ${t}` } });
const ARQ = '/projetos/demo/arquivos/a.json';

test('health e OPTIONS sem credencial; o resto 401', async () => {
  const { chamar, kv } = montar();
  const h = await chamar('GET', '/health', { headers: {} });
  assert.deepEqual(await h.json(), { ok: true });
  assert.equal((await chamar('OPTIONS', ARQ, { headers: {} })).status, 204);
  for (const [m, c] of [['GET', '/versao'], ['GET', '/projetos'], ['GET', ARQ], ['PUT', ARQ], ['PUT', '/projetos/demo'], ['DELETE', ARQ], ['GET', '/outra']]) {
    const r = await chamar(m, c, { headers: {}, body: m === 'PUT' ? '{}' : undefined });
    assert.equal(r.status, 401, `${m} ${c}`);
    assert.ok((await r.json()).erro);
  }
  assert.equal(kv.dados.size, 0);
});

test('chave: errada, segredo ausente, vazio ou curto são recusados', async () => {
  const errada = { headers: { 'X-Chave-Estudio': CHAVE + 'x' } };
  assert.equal((await montar().chamar('GET', '/versao', errada)).status, 401);
  for (const segredo of [undefined, '', '   ', 'curta']) {
    const { chamar } = montar({ CHAVE_ESTUDIO: segredo });
    for (const enviada of [CHAVE, '', 'curta', 'undefined']) {
      const r = await chamar('GET', '/versao', { headers: { 'X-Chave-Estudio': enviada } });
      assert.equal(r.status, 401);
    }
  }
  assert.equal((await montar().chamar('GET', '/versao')).status, 200);
});

test('token Google: access token e ID token da conta certa', async () => {
  const { chamar } = montar();
  assert.equal((await chamar('GET', '/versao', bearer(novoToken('acesso-ok')))).status, 200);
  const jwt = novoToken('eyJa.b.c', { info: { email: EMAIL, email_verified: 'true' } });
  assert.equal((await chamar('GET', '/versao', bearer(jwt))).status, 200);
});

test('token Google: e-mail errado, não verificado, aud errado, vencido ou inválido', async () => {
  const { chamar } = montar();
  const casos = [
    novoToken('email-errado', { usuario: { email: 'outra@exemplo.invalid' } }),
    novoToken('nao-verificado', { usuario: { email_verified: false } }),
    novoToken('sem-verificacao', { usuario: { email_verified: undefined } }),
    novoToken('aud-errado', { info: { aud: 'outro', azp: 'outro' } }),
    novoToken('sem-aud', { info: { aud: undefined, azp: undefined } }),
    novoToken('vencido', { info: { exp: '1000' } }),
    novoToken('sem-validade', { info: { exp: undefined } }),
    novoToken('eyJx.y.z', { info: { email: EMAIL, email_verified: 'false' } }),
    'desconhecido',
  ];
  for (const t of casos) assert.equal((await chamar('GET', '/versao', bearer(t))).status, 401, t);
});

test('a conta real do padrão não aceita a conta de teste', async () => {
  const env = { ESTUDIO_KV: criarKV() };
  const r = await padrao.fetch(new Request('https://api.teste/versao', bearer(novoToken('padrao'))), env);
  assert.equal(r.status, 401);
});

test('cache do token: 10 min, nunca além da validade', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const { chamar } = montar();
  const longo = novoToken('cache-longo');
  chamadasGoogle = 0;
  await chamar('GET', '/versao', bearer(longo));
  await chamar('GET', '/versao', bearer(longo));
  assert.equal(chamadasGoogle, 2); // tokeninfo + userinfo uma única vez
  t.mock.timers.tick(10 * 60 * 1000 + 1);
  await chamar('GET', '/versao', bearer(longo));
  assert.equal(chamadasGoogle, 4);

  const curto = novoToken('cache-curto', { info: { exp: String(Math.floor(Date.now() / 1000) + 60) } });
  assert.equal((await chamar('GET', '/versao', bearer(curto))).status, 200);
  t.mock.timers.tick(61 * 1000);
  assert.equal((await chamar('GET', '/versao', bearer(curto))).status, 401);
});

test('criar, enviar, listar, baixar, ETag/304, substituir e apagar; a versão sobe', async () => {
  const { chamar, kv } = montar();
  const versao = async () => (await (await chamar('GET', '/versao')).json());
  assert.deepEqual(await versao(), { v: 0, em: null });

  assert.equal((await chamar('PUT', '/projetos/demo', { body: JSON.stringify({ nome: 'Demo', tipo: 'sala' }) })).status, 200);
  const v1 = await versao();
  assert.ok(v1.v > 0 && v1.em);

  const corpo = '{"a":1}';
  const envio = await (await chamar('PUT', ARQ, { body: corpo, headers: { 'X-Chave-Estudio': CHAVE, 'Content-Type': 'application/json' } })).json();
  assert.equal(envio.ok, true);
  assert.equal(envio.sha, sha(corpo));
  assert.ok(envio.v > v1.v);

  const lista = await (await chamar('GET', '/projetos')).json();
  assert.equal(lista.v, envio.v);
  const [p] = lista.projetos;
  assert.deepEqual([p.id, p.nome, p.tipo], ['demo', 'Demo', 'sala']);
  assert.deepEqual(Object.keys(p.arquivos[0]).sort(), ['em', 'nome', 'sha', 'tamanho', 'tipo']);
  assert.equal(p.arquivos[0].tamanho, 7);

  const baixado = await chamar('GET', ARQ);
  assert.equal(await baixado.text(), corpo);
  assert.equal(baixado.headers.get('Content-Type'), 'application/json');
  assert.equal(baixado.headers.get('ETag'), `"${envio.sha}"`);
  assert.equal(baixado.headers.get('Cache-Control'), 'private, no-cache');

  for (const inm of [`"${envio.sha}"`, `W/"${envio.sha}"`, `"x", "${envio.sha}"`]) {
    const r = await chamar('GET', ARQ, { headers: { 'X-Chave-Estudio': CHAVE, 'If-None-Match': inm } });
    assert.equal(r.status, 304, inm);
  }

  await chamar('PUT', ARQ, { body: 'novo' });
  assert.equal(await (await chamar('GET', ARQ)).text(), 'novo');
  assert.equal([...kv.dados.keys()].filter((k) => k.startsWith('a/')).length, 1, 'bytes antigos apagados');

  const antes = (await versao()).v;
  assert.equal((await chamar('DELETE', ARQ)).status, 200);
  assert.ok((await versao()).v > antes);
  assert.equal((await chamar('GET', ARQ)).status, 404);
  const depois = (await versao()).v;
  assert.equal((await chamar('DELETE', ARQ)).status, 404);
  assert.equal((await versao()).v, depois, 'apagar o que não existe não grava');
  assert.equal(kv.dados.size, 1);
});

test('enviar arquivo cria o projeto; renomear mantém os arquivos', async () => {
  const { chamar } = montar();
  await chamar('PUT', '/projetos/novo/arquivos/b.glb', { body: 'x' });
  await chamar('PUT', '/projetos/novo', { body: JSON.stringify({ nome: 'Outro' }) });
  const [p] = (await (await chamar('GET', '/projetos')).json()).projetos;
  assert.deepEqual([p.nome, p.tipo, p.arquivos.length], ['Outro', '', 1]);
});

test('limite de 24 MB pelo tamanho real', async () => {
  const { chamar, kv } = montar();
  assert.equal((await chamar('PUT', ARQ, { body: new Uint8Array(MB24) })).status, 200);
  kv.dados.clear();
  const grande = new Uint8Array(MB24 + 1);
  assert.equal((await chamar('PUT', ARQ, { body: grande })).status, 413);
  // Content-Length mentindo e envio em pedaços (sem Content-Length).
  const mentira = { 'X-Chave-Estudio': CHAVE, 'Content-Length': '10' };
  assert.equal((await chamar('PUT', ARQ, { body: grande, headers: mentira })).status, 413);
  assert.equal((await chamar('PUT', ARQ, { body: new Blob([grande]).stream() })).status, 413);
  assert.equal((await chamar('PUT', ARQ, { body: 'x', headers: { 'X-Chave-Estudio': CHAVE, 'Content-Length': String(MB24 + 1) } })).status, 413);
  assert.equal(kv.dados.size, 0);
});

test('id, nome e corpo inválidos', async () => {
  const { chamar, kv } = montar();
  for (const c of ['/projetos/a%2Fb/arquivos/x.json', '/projetos/demo/arquivos/a%2Fb', '/projetos/demo/arquivos/a..b',
    '/projetos/demo/arquivos/__proto__', `/projetos/${'a'.repeat(65)}/arquivos/x`, `/projetos/demo/arquivos/${'a'.repeat(81)}`,
    '/projetos/%E0%A4%A/arquivos/x']) {
    const r = await chamar('PUT', c, { body: 'x' });
    assert.equal(r.status, 400, c);
    assert.ok((await r.json()).erro);
  }
  for (const body of ['nao é json', '{}', 'null', '{"nome":5}', `{"nome":"${'a'.repeat(121)}"}`, 'a'.repeat(5000)]) {
    assert.equal((await chamar('PUT', '/projetos/demo', { body })).status, 400, body.slice(0, 20));
  }
  assert.equal((await chamar('GET', '/projetos/demo/outra/x')).status, 404);
  assert.equal(kv.dados.size, 0);
  assert.equal((await chamar('PUT', '/projetos/constructor/arquivos/Planta%20%C3%A1rea%20(2).json', { body: 'x' })).status, 200);
});

test('429 do KV: tenta de novo; se persistir devolve 429 em JSON', async () => {
  const { chamar, kv } = montar();
  kv.falhas429 = 1;
  assert.equal((await chamar('PUT', ARQ, { body: 'x' })).status, 200);
  kv.falhas429 = 10;
  const r = await chamar('PUT', ARQ, { body: 'y', headers: { 'X-Chave-Estudio': CHAVE, Origin: 'http://localhost:1' } });
  assert.equal(r.status, 429);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), 'http://localhost:1');
});

test('CORS permitido e negado, inclusive em erro', async () => {
  const { chamar } = montar();
  for (const origem of ['https://arturaragao.github.io', 'http://localhost', 'http://localhost:5173', 'http://127.0.0.1:8080']) {
    for (const [m, c] of [['OPTIONS', ARQ], ['GET', '/versao']]) {
      const r = await chamar(m, c, { headers: { Origin: origem } });
      assert.equal(r.headers.get('Access-Control-Allow-Origin'), origem, `${m} ${origem}`);
      assert.equal(r.headers.get('Access-Control-Expose-Headers'), 'ETag');
      assert.equal(r.headers.get('Vary'), 'Origin');
    }
  }
  const pre = await chamar('OPTIONS', ARQ, { headers: { Origin: 'http://localhost:1' } });
  assert.equal(pre.headers.get('Access-Control-Allow-Methods'), 'GET, PUT, DELETE, OPTIONS');
  assert.equal(pre.headers.get('Access-Control-Allow-Headers'), 'Authorization, Content-Type, X-Chave-Estudio, If-None-Match');
  for (const origem of ['https://arturaragao.github.io.exemplo.invalid', 'http://arturaragao.github.io', 'http://localhost.exemplo.invalid',
    'http://127.0.0.1.exemplo.invalid', 'https://localhost', 'null']) {
    const r = await chamar('OPTIONS', ARQ, { headers: { Origin: origem } });
    assert.equal(r.headers.get('Access-Control-Allow-Origin'), null, origem);
    assert.equal(r.headers.get('Vary'), 'Origin');
  }
});

test('jardim tem índice próprio: gravar foto não toca no índice do sítio e do apê', async () => {
  const { chamar, kv } = montar();
  assert.equal((await chamar('PUT', '/projetos/sitio/arquivos/a.json', { body: '1' })).status, 200);
  const antes = await kv.get('indice');
  assert.equal((await chamar('PUT', '/projetos/jardim-sitio/arquivos/ft-1.jpg', { body: '2' })).status, 200);
  assert.equal(await kv.get('indice'), antes);
  const lista = await (await chamar('GET', '/projetos')).json();
  assert.deepEqual(lista.projetos.map((p) => p.id), ['sitio', 'jardim-sitio']);
  assert.equal((await (await chamar('GET', '/versao')).json()).v, lista.v);
  assert.equal(await (await chamar('GET', '/projetos/jardim-sitio/arquivos/ft-1.jpg')).text(), '2');
  assert.equal((await chamar('DELETE', '/projetos/jardim-sitio/arquivos/ft-1.jpg')).status, 200);
  assert.equal(await kv.get('indice'), antes);
});
