// Apartamento salvo na conta: mesclagem pura e dois "aparelhos" contra o servidor de verdade (worker + KV em memória).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHAVE_META, CHAVE_PROJETO, PROJETO, compararVetores, conteudo, criarSincronia, deFabrica, juntarVetores, lerArquivo } from '../src/sincronia.js';
import { HASH_AUTORIZADO, criarNuvem, hashEmail } from '../src/nuvem.js';
import { guardarCopia, listarCopias } from '../src/copias.js';
import { criarWorker } from '../worker/src/index.js';
import { criarKV } from '../worker/test/apoio.mjs';
import { PLAN_PRESETS } from '../src/plan-presets.js';
import { sanitizePlan } from '../src/floorplan.js';

// ---------- apoio ----------
const EMAIL = 'conta@teste.invalid';
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.includes('tokeninfo')) return Response.json({ aud: '52135680165-osm3mvv6adf2id28e67u5s67rs1kf6js.apps.googleusercontent.com', expires_in: 3600 });
  if (u.includes('userinfo')) return Response.json({ email: EMAIL, email_verified: true });
  return fetchReal(url);
};

function armazem() {
  const m = new Map();
  return {
    m,
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

async function servidor() {
  const kv = criarKV();
  return { kv, worker: criarWorker(await hashEmail(EMAIL)) };
}

/** Um navegador: armazenamento próprio, sessão pronta e uma "tela" que regrava o que recebe. */
function aparelho(srv, { logado = true } = {}) {
  const a = { loja: armazem(), falha: null, puts: 0, estados: [], conflito: null, relogio: 1000 };
  if (logado) {
    a.loja.setItem('estudio3d_nuvem_sessao', JSON.stringify({ hash: HASH_AUTORIZADO }));
    a.loja.setItem('estudio3d_nuvem_token', JSON.stringify({ t: 'ficha', exp: Date.now() + 3600000 }));
  }
  const nuvem = criarNuvem({
    base: 'https://falso',
    armazenamento: a.loja,
    fetch: async (url, opcoes) => {
      const r = a.falha?.(opcoes.method, String(url));
      if (r === 'rede') throw new TypeError('sem rede');
      if (r) return r;
      if (opcoes.method === 'PUT') a.puts++;
      return srv.worker.fetch(new Request(url, opcoes), { ESTUDIO_KV: srv.kv });
    },
  });
  a.sinc = criarSincronia({
    nuvem,
    armazenamento: a.loja,
    aplicar: (texto) => a.loja.setItem(CHAVE_PROJETO, JSON.stringify({ ...JSON.parse(texto), savedAt: 'x' })),
    aoEstado: (e) => a.estados.push(e),
    aoConflito: (i) => { a.conflito = i; },
    agora: () => ++a.relogio,
    travar: (fn) => fn(),
    espera: 0,
  });
  a.gravar = (nome, extra = {}) => a.loja.setItem(CHAVE_PROJETO, JSON.stringify({
    schema: 'estudio-3d/v1', savedAt: String(Math.random()), sceneName: nome, plan: null, furniture: [], measurements: [], ...extra,
  }));
  a.nome = () => JSON.parse(a.loja.getItem(CHAVE_PROJETO) || 'null')?.sceneName;
  a.copias = () => listarCopias(a.loja).map((c) => JSON.parse(a.loja.getItem(c.chave)).sceneName);
  a.sync = async () => { await a.sinc.sincronizar(); return a.sinc.estado; };
  return a;
}
const arquivos = async (srv) => (JSON.parse(await srv.kv.get('indice') || '{"projetos":[]}').projetos.find((p) => p.id === PROJETO)?.arquivos || []).map((x) => x.nome);

// ---------- puras ----------
test('vetores de versão: quem é mais novo e quando os dois mudaram', () => {
  assert.equal(compararVetores({ a: 1 }, { a: 1 }), 'igual');
  assert.equal(compararVetores({ a: 2, b: 1 }, { a: 1, b: 1 }), 'maior');
  assert.equal(compararVetores({}, { b: 1 }), 'menor');
  assert.equal(compararVetores({ a: 2 }, { a: 1, b: 1 }), 'paralelo');
  assert.deepEqual(juntarVetores({ a: 2 }, { a: 1, b: 3 }), { a: 2, b: 3 });
});

test('conteúdo ignora horário e ordem das chaves; arquivo estranho não serve', () => {
  assert.equal(conteudo({ a: 1, b: 2, savedAt: 'x', version: '1' }), conteudo({ b: 2, a: 1, savedAt: 'y' }));
  for (const ruim of ['', 'null', '{}', '[]', '<html>', '{"versao":1,"vv":{},"projeto":{}}']) assert.equal(lerArquivo(ruim), null, ruim);
  assert.equal(lerArquivo('{"versao":9}'), 'novo');
});

test('projeto de fábrica é reconhecido; mexido não', () => {
  assert.equal(deFabrica({ sceneName: 'Sala Exemplo', plan: null }), true);
  assert.equal(deFabrica({ sceneName: 'Sala Exemplo', plan: null, measurements: [1] }), false);
  assert.equal(deFabrica({ sceneName: 'Outro', plan: null }), false);
  const preset = PLAN_PRESETS['apto-2q'];
  const tela = { plan: sanitizePlan(structuredClone(preset)), furniture: preset.furniture.map((f) => (f.rotY ? { ...f, rotY: Number(f.rotY.toFixed(3)) } : { ...f })) };
  assert.equal(deFabrica(tela), true, 'como a tela grava (ângulo arredondado)');
  tela.furniture[0].x += 0.2;
  assert.equal(deFabrica(tela), false);
});

// ---------- dois aparelhos ----------
test('projeto só local sobe; o outro aparelho, vazio, recebe; edição volta', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  const cel = aparelho(srv);
  pc.gravar('Apê', { furniture: [{ id: 'sofa', x: 1 }] });
  assert.equal(await pc.sync(), 'salvo');
  assert.equal(await cel.sync(), 'salvo');
  assert.equal(cel.nome(), 'Apê');
  assert.equal(cel.conflito, null);
  cel.gravar('Apê 2');
  await cel.sync();
  await pc.sync();
  assert.equal(pc.nome(), 'Apê 2');
  const puts = pc.puts + cel.puts;
  await pc.sync(); await cel.sync(); await pc.sync();
  assert.equal(pc.puts + cel.puts, puts, 'parado não reenvia nem faz vai e volta');
});

test('conta vazia, resposta vazia ou estranha nunca apagam o local', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  pc.gravar('Meu');
  const antes = pc.loja.getItem(CHAVE_PROJETO);
  for (const corpo of ['', '{}', '<html>', 'null']) {
    pc.falha = (m) => (m === 'GET' ? new Response(corpo, { status: 200 }) : null);
    await pc.sync();
    assert.equal(pc.loja.getItem(CHAVE_PROJETO), antes, corpo);
  }
  pc.falha = null;
  await pc.sync();
  const cel = aparelho(srv);
  await cel.sync();
  // arquivo corrompido na conta: ignorado, sem apagar nada
  cel.falha = (m, u) => (u.includes('/arquivos/ap-') ? new Response('{"versao":1}', { headers: { ETag: '"zz"' } }) : null);
  cel.gravar('Só do celular');
  await cel.sync();
  assert.equal(cel.nome(), 'Só do celular');
});

test('sem internet guarda aqui e envia quando voltar, mesmo reabrindo a página', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  pc.gravar('Antes');
  pc.falha = () => 'rede';
  assert.equal(await pc.sync(), 'semRede');
  assert.equal(pc.nome(), 'Antes');
  pc.falha = null;
  assert.equal(await pc.sync(), 'salvo');
  const cel = aparelho(srv);
  await cel.sync();
  assert.equal(cel.nome(), 'Antes');
});

test('mudou nos dois: guarda as duas, pergunta e a não escolhida vira cópia', async () => {
  for (const [qual, ficou, perdida] of [['aqui', 'Celular', 'Computador'], ['conta', 'Computador', 'Celular']]) {
    const srv = await servidor();
    const pc = aparelho(srv);
    const cel = aparelho(srv);
    pc.gravar('Base'); await pc.sync(); await cel.sync();
    pc.gravar('Computador'); await pc.sync();
    cel.gravar('Celular');
    assert.equal(await cel.sync(), 'conflito');
    assert.ok(cel.conflito);
    assert.equal(cel.nome(), 'Celular', 'nada muda antes da escolha');
    assert.equal((await arquivos(srv)).filter((n) => n.startsWith('ap-')).length, 2, 'as duas estão na conta');
    await cel.sinc.escolher(qual);
    assert.equal(cel.conflito, null);
    assert.equal(cel.nome(), ficou);
    assert.ok(cel.copias().includes(perdida));
    await pc.sync();
    assert.equal(pc.nome(), ficou);
    assert.equal(pc.conflito, null);
    assert.ok(pc.copias().includes(perdida), 'as cópias também sincronizam');
  }
});

test('primeira entrada com projeto nos dois lados pergunta em vez de trocar', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  pc.gravar('Do computador'); await pc.sync();
  const cel = aparelho(srv);
  cel.gravar('Do celular');
  assert.equal(await cel.sync(), 'conflito');
  assert.equal(cel.nome(), 'Do celular');
});

test('401 pede para reconectar, 409/413/500/429 não perdem nada e voltam a enviar', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  pc.gravar('A'); await pc.sync();
  pc.gravar('B');
  pc.falha = () => new Response('{}', { status: 401 });
  assert.equal(await pc.sync(), 'local');
  assert.equal(pc.loja.getItem('estudio3d_nuvem_token'), null);
  assert.equal(await pc.sync(), 'local', 'sem token nem chama o servidor');
  pc.loja.setItem('estudio3d_nuvem_token', JSON.stringify({ t: 'nova', exp: Date.now() + 3600000 }));
  for (const status of [409, 500, 429, 413]) {
    pc.falha = (m) => (m === 'PUT' ? new Response('{}', { status }) : null);
    assert.equal(await pc.sync(), 'local', String(status));
    assert.equal(pc.nome(), 'B');
  }
  pc.falha = null;
  assert.equal(await pc.sync(), 'local', 'o mesmo conteúdo grande demais não é reenviado em laço');
  pc.gravar('C');
  assert.equal(await pc.sync(), 'salvo');
  const cel = aparelho(srv); await cel.sync();
  assert.equal(cel.nome(), 'C');
});

test('envio perdido no índice do servidor é refeito', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  pc.gravar('A'); await pc.sync();
  const antigo = await srv.kv.get('indice');
  pc.gravar('B'); await pc.sync();
  await srv.kv.put('indice', antigo);
  // os bytes antigos já foram apagados: o servidor de verdade responde 503 (aqui 404, para não esperar as tentativas)
  pc.falha = (m, u) => (m === 'GET' && u.includes('/arquivos/ap-') ? new Response('{}', { status: 404 }) : null);
  await pc.sync();
  pc.falha = null;
  const cel = aparelho(srv); await cel.sync();
  assert.equal(cel.nome(), 'B');
});

test('aba antiga não passa por cima da versão nova', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  const cel = aparelho(srv);
  pc.gravar('Velho'); await pc.sync(); await cel.sync();
  cel.gravar('Novo'); await cel.sync();
  // a aba parada do computador só regrava o mesmo conteúdo (horário novo) e sincroniza
  pc.gravar('Velho');
  await pc.sync();
  assert.equal(pc.nome(), 'Novo');
  await cel.sync();
  assert.equal(cel.nome(), 'Novo');
});

test('arquivo de um Estúdio mais novo: não aplica nem sobrescreve', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  pc.gravar('A'); await pc.sync();
  const nome = (await arquivos(srv)).find((n) => n.startsWith('ap-'));
  await srv.worker.fetch(new Request(`https://falso/projetos/${PROJETO}/arquivos/${nome}`, { method: 'PUT', headers: { Authorization: 'Bearer x' }, body: '{"versao":2}' }), { ESTUDIO_KV: srv.kv });
  pc.gravar('B');
  const puts = pc.puts;
  assert.equal(await pc.sync(), 'local');
  assert.equal(pc.puts, puts);
  assert.equal(pc.nome(), 'B');
});

test('campos desconhecidos e ajustes atravessam de um aparelho ao outro', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  const cel = aparelho(srv);
  pc.gravar('A', { campoFuturo: { n: 1 } });
  pc.loja.setItem('estudio3d_encaixe:apto', '{"x":2}');
  await pc.sync(); await cel.sync();
  assert.equal(cel.loja.getItem('estudio3d_encaixe:apto'), '{"x":2}');
  cel.gravar('B'); // a tela não conhece campoFuturo e regrava sem ele
  await cel.sync(); await pc.sync();
  assert.equal(pc.nome(), 'B');
  assert.deepEqual(JSON.parse(pc.loja.getItem(CHAVE_PROJETO)).campoFuturo, { n: 1 });
});

test('cópias de segurança somam dos dois lados sem duplicar', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  const cel = aparelho(srv);
  guardarCopia(pc.loja, '{"sceneName":"c-pc"}', 5);
  guardarCopia(cel.loja, '{"sceneName":"c-cel"}', 5);
  await pc.sync(); await cel.sync(); await pc.sync(); await cel.sync();
  assert.deepEqual(pc.copias().sort(), ['c-cel', 'c-pc']);
  assert.deepEqual(cel.copias().sort(), ['c-cel', 'c-pc']);
  assert.equal((await arquivos(srv)).filter((n) => n.startsWith('copia-')).length, 2);
});

test('sair mantém o local; sem conta não chama o servidor; outra conta não mistura', async () => {
  const srv = await servidor();
  const fora = aparelho(srv, { logado: false });
  fora.gravar('Só aqui');
  fora.falha = () => { throw new Error('não era para chamar'); };
  assert.equal(await fora.sync(), 'local');
  const pc = aparelho(srv);
  pc.gravar('Da conta'); await pc.sync();
  pc.loja.removeItem('estudio3d_nuvem_sessao');
  assert.equal(await pc.sync(), 'local');
  assert.equal(pc.nome(), 'Da conta');
  const outro = aparelho(srv);
  outro.gravar('De outra conta');
  outro.loja.setItem(CHAVE_META, JSON.stringify({ aparelho: 'zzzzzzzz', vv: {}, hash: '', conta: 'outra' }));
  assert.equal(await outro.sync(), 'local');
  assert.equal(outro.puts, 0);
  assert.equal(outro.nome(), 'De outra conta');
});

test('o módulo não traz e-mail nem caminho do computador', () => {
  const t = fs.readFileSync(new URL('../src/sincronia.js', import.meta.url), 'utf8');
  assert.doesNotMatch(t, /@gmail|[A-Z]:\\|Users/);
});
