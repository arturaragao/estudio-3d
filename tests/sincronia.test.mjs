// Apartamento salvo na conta: mesclagem pura e dois "aparelhos" contra o servidor de verdade (worker + KV em memória).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHAVE_META, CHAVE_PROJETO, PROJETO, compararVetores, conteudo, criarGuarda, CHAVE_FABRICA, CHAVE_SOMBRA, COPIAS_NA_CONTA, criarSincronia, deFabrica, marcarFabrica, juntarVetores, lerArquivo } from '../src/sincronia.js';
import { HASH_AUTORIZADO, criarNuvem, esperaReenvio, hashEmail, limiteEnvio } from '../src/nuvem.js';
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
  const guarda = criarGuarda(a.loja);
  a.sinc = criarSincronia({
    nuvem,
    armazenamento: a.loja,
    aplicar: (texto) => a.loja.setItem(CHAVE_PROJETO, JSON.stringify({ ...JSON.parse(texto), savedAt: 'x' })),
    aoEstado: (e, d) => { a.estados.push(e); a.detalhe = d; },
    aoConflito: (i) => { a.conflito = i; },
    agora: () => ++a.relogio,
    travar: (fn) => fn(),
    espera: 0,
    guarda,
  });
  a.gravar = (nome, extra = {}) => guarda.gravar(JSON.stringify({
    schema: 'estudio-3d/v1', savedAt: String(Math.random()), sceneName: nome, plan: null, furniture: [{ id: 'm' }], measurements: [], ...extra,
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

// (1) fábrica é só o estado exato de logo após abrir
test('fábrica: só o que o app abriu sozinho; porta, cor, piso, sol, nome ou móvel contam como edição', () => {
  const loja = armazem();
  const base = { schema: 'estudio-3d/v1', sceneName: 'Apto', sunHour: 10, floorFinish: 'a', furniture: [{ id: 's', x: 1 }], plan: sanitizePlan(structuredClone(PLAN_PRESETS['apto-2q'])) };
  loja.setItem(CHAVE_PROJETO, JSON.stringify(base));
  marcarFabrica(loja);
  const marca = loja.getItem(CHAVE_FABRICA);
  assert.equal(deFabrica({ ...base, savedAt: 'depois' }, {}, marca), true);
  assert.equal(deFabrica(base, {}, null), false, 'sem marca, na dúvida é edição');
  assert.equal(deFabrica(base, { 'estudio3d-custo-m2': '1' }, marca), false);
  for (const mexer of [(p) => { p.furniture[0].x += 0.05; }, (p) => { p.sunHour = 3; }, (p) => { p.floorFinish = 'b'; }, (p) => { p.sceneName = 'Meu'; },
    (p) => { p.plan.openings.pop(); }, (p) => { p.plan.rooms[0].parede = 'azul'; }, (p) => { p.furniture[0].status = 'demolir'; }]) {
    const p = structuredClone(base);
    mexer(p);
    assert.equal(deFabrica(p, {}, marca), false, String(mexer));
  }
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
    pc.relogio += 400000;
    pc.falha = (m) => (m === 'PUT' ? new Response('{}', { status }) : null);
    assert.equal(await pc.sync(), 'local', String(status));
    assert.equal(pc.nome(), 'B');
  }
  pc.falha = null;
  pc.relogio += 400000;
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
  const puts = pc.puts;
  await pc.sync();
  await pc.sync();
  assert.equal(pc.puts, puts, 'o mesmo conteúdo não é reenviado em menos de 90 s');
  assert.equal(pc.sinc.estado, 'enviando', 'sem estar no índice, não diz salvo');
  pc.relogio += 100000; // passados 90 s, o dono reenvia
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

// ---------- itens da revisão ----------
// (2) duas janelas no mesmo navegador
test('janela atrasada grava por cima: a versão mais nova vai para as cópias', () => {
  const loja = armazem();
  const p = (nome) => JSON.stringify({ schema: 'estudio-3d/v1', sceneName: nome, furniture: [{ id: 'm' }] });
  loja.setItem(CHAVE_PROJETO, p('inicio'));
  const a = criarGuarda(loja);
  const b = criarGuarda(loja);
  a.gravar(p('nova da janela A'));
  b.gravar(p('edição da janela B'));
  const nomes = listarCopias(loja).map((c) => JSON.parse(loja.getItem(c.chave)).sceneName);
  assert.ok(nomes.includes('nova da janela A'));
  assert.equal(JSON.parse(a.novidade()).sceneName, 'edição da janela B');
  assert.equal(a.novidade(), null);
});

// aparelho ainda na 0.15.1 (mesmo navegador)
test('Estúdio antigo regrava conteúdo velho: a versão nova fica em cópia antes de qualquer envio', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  pc.gravar('velho'); await pc.sync();
  const velho = pc.loja.getItem(CHAVE_PROJETO);
  pc.gravar('novo'); await pc.sync();
  pc.loja.setItem(CHAVE_PROJETO, velho); // a 0.15.1 não usa a guarda
  await pc.sync();
  assert.ok(pc.copias().includes('novo'));
});

// (5) sem meta gravado
test('sem espaço para a identidade do aparelho: não envia nada', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  pc.gravar('A');
  pc.loja.setItem = () => { throw new Error('Quota'); };
  for (let i = 0; i < 5; i++) await pc.sync();
  assert.equal(pc.puts, 0);
  assert.equal(pc.sinc.estado, 'semEspaco');
});

// (6) falha no setItem do projeto
test('não coube no aparelho: avisa, não adota o remoto e envia da memória', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  const cel = aparelho(srv);
  pc.gravar('A'); await pc.sync(); await cel.sync();
  cel.gravar('do celular'); await cel.sync();
  pc.sinc.naoGravou(JSON.stringify({ schema: 'estudio-3d/v1', sceneName: 'só na memória', furniture: [{ id: 'm' }] }));
  assert.equal(pc.estados.at(-1), 'semEspaco');
  await pc.sync();
  assert.equal(pc.nome(), 'A', 'o remoto não passa por cima');
  assert.notEqual(pc.sinc.estado, 'salvo');
  const textos = [...srv.kv.dados].filter(([k]) => k.startsWith('a/')).map(([, v]) => Buffer.from(v).toString());
  assert.ok(textos.some((t) => t.includes('só na memória')), 'foi para a conta');
});

test('armazenamento cheio (nem a anotação grava): não diz "salvo"', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  pc.gravar('A'); await pc.sync();
  pc.loja.setItem = () => { throw new Error('Quota'); };
  assert.equal(await pc.sync(), 'semEspaco');
});

// (7) chave do custo
test('custo do m² (com hífen) vai junto', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  const cel = aparelho(srv);
  pc.gravar('A');
  pc.loja.setItem('estudio3d-custo-m2', '3000');
  await pc.sync(); await cel.sync();
  assert.equal(cel.loja.getItem('estudio3d-custo-m2'), '3000');
});

// (8) sem projeto local
test('projeto apagado ou sala vazia: volta da conta, e a vazia nunca vence', async () => {
  for (const limpar of [(a) => a.loja.removeItem(CHAVE_PROJETO), (a) => a.gravar('Sala Exemplo', { furniture: [] })]) {
    const srv = await servidor();
    const pc = aparelho(srv);
    const cel = aparelho(srv);
    pc.gravar('Apê'); await pc.sync(); await cel.sync();
    limpar(pc);
    await pc.sync(); await cel.sync();
    assert.equal(pc.nome(), 'Apê');
    assert.equal(cel.nome(), 'Apê');
  }
});

// (10) cópias levam os ajustes
test('cópia guarda os ajustes do momento', () => {
  const loja = armazem();
  loja.setItem('estudio3d-custo-m2', '2500');
  const chave = guardarCopia(loja, '{"sceneName":"x"}', 1);
  assert.equal(JSON.parse(loja.getItem(chave)).ajustes['estudio3d-custo-m2'], '2500');
});

// (12) limite de cópias
test('a conta fica com as 10 cópias mais novas; as antigas só baixam quando pedidas', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  for (let i = 1; i <= 14; i++) guardarCopia(pc.loja, `{"sceneName":"c${i}"}`, i);
  await pc.sync();
  const naConta = async () => (await arquivos(srv)).filter((n) => n.startsWith('copia-'));
  assert.equal((await naConta()).length, COPIAS_NA_CONTA);
  assert.equal(pc.copias().length, 14, 'no aparelho nada é apagado');
  guardarCopia(pc.loja, '{"sceneName":"c15"}', 15);
  await pc.sync();
  const nomes = await naConta();
  assert.equal(nomes.length, COPIAS_NA_CONTA);
  assert.ok(nomes.some((n) => n.startsWith('copia-15-')) && !nomes.some((n) => n.startsWith('copia-5-')));
  const cel = aparelho(srv);
  await cel.sync();
  assert.equal(cel.copias().length, 3);
  assert.equal(cel.sinc.copiasAntigas, 7);
  await cel.sinc.buscarCopias();
  assert.equal(cel.copias().length, 10);
});

// (3) fila única de gravação
test('Sítio e apartamento gravando juntos não perdem entrada no índice', async () => {
  const srv = await servidor();
  const { get, put } = srv.kv;
  const demora = () => new Promise((r) => setTimeout(r, 5));
  srv.kv.get = async function lento(...a) { const v = await get.apply(this, a); await demora(); return v; };
  srv.kv.put = async function lento(...a) { await demora(); return put.apply(this, a); };
  const loja = aparelho(srv).loja;
  const novo = () => criarNuvem({ base: 'https://falso', armazenamento: loja, fetch: (u, o) => srv.worker.fetch(new Request(u, o), { ESTUDIO_KV: srv.kv }) });
  await Promise.all([novo().subir('sitio', 'casa.json', '{"a":1}'), novo().subir(PROJETO, 'ap-z.json', '{}')]);
  const indice = JSON.parse(await srv.kv.get('indice'));
  assert.deepEqual(indice.projetos.map((p) => p.id).sort(), [PROJETO, 'sitio']);
});

// (3, 4, 9) ligações no app
test('app.js: reenvio do Sítio, desfazer zerado ao receber de fora e sem regravar o que veio de outra janela', () => {
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /setTimeout\(subirPendentes, esperaReenvio\(\+\+falhasSubida\)\)/);
  assert.match(app, /undoStack\.length = 0;\s+redoStack\.length = 0;\s+pushHistorySnapshot/);
  assert.match(app, /if \(semGravar\) return;/);
});

// ---------- segunda volta da revisão ----------
test('subiu da memória e reabriu: o disco antigo não passa por cima da conta', async () => {
  for (const editaAoReabrir of [false, true]) {
    const srv = await servidor();
    const pc = aparelho(srv);
    pc.gravar('um'); await pc.sync();
    pc.sinc.naoGravou(JSON.stringify({ schema: 'estudio-3d/v1', sceneName: 'dois', furniture: [{ id: 'm' }] }));
    assert.equal(await pc.sync(), 'soConta');
    const reaberto = aparelho(srv);
    reaberto.loja = pc.loja;
    for (const [k, v] of pc.loja.m) reaberto.loja.setItem(k, v);
    const de_novo = criarSincronia({
      nuvem: criarNuvem({ base: 'https://falso', armazenamento: pc.loja, fetch: (u, o) => srv.worker.fetch(new Request(u, o), { ESTUDIO_KV: srv.kv }) }),
      armazenamento: pc.loja,
      aplicar: () => {},
      travar: (fn) => fn(),
    });
    if (editaAoReabrir) pc.gravar('três');
    await de_novo.sincronizar();
    if (!editaAoReabrir) assert.equal(pc.nome(), 'dois');
    else assert.equal(de_novo.estado, 'conflito');
    const textos = [...srv.kv.dados].filter(([k]) => k.startsWith('a/')).map(([, v]) => Buffer.from(v).toString());
    assert.ok(textos.some((t) => t.includes('"dois"')), 'a edição da memória continua na conta');
  }
});

test('cópia baixada fica como veio: duas voltas não criam cópia nova', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  const cel = aparelho(srv);
  cel.loja.setItem('estudio3d-custo-m2', '999');
  for (let i = 1; i <= 3; i++) guardarCopia(pc.loja, `{"sceneName":"c${i}"}`, i);
  const naConta = async () => (await arquivos(srv)).filter((n) => n.startsWith('copia-')).sort();
  await pc.sync();
  const antes = await naConta();
  for (let v = 0; v < 2; v++) {
    cel.relogio += 100000; pc.relogio += 100000;
    await cel.sync(); await pc.sync();
  }
  assert.deepEqual(await naConta(), antes);
  assert.equal(cel.copias().length, 3);
  assert.equal(pc.copias().length, 3);
});

test('recarregar limpo sem consultar a conta: a sala editada vira conflito, com as duas guardadas', async () => {
  const srv = await servidor();
  const pc = aparelho(srv);
  pc.gravar('Apê'); await pc.sync();
  pc.loja.removeItem(CHAVE_PROJETO); // o botão
  pc.gravar('Sala Exemplo');
  assert.equal(await pc.sync(), 'conflito');
  assert.equal(pc.nome(), 'Sala Exemplo');
  assert.ok(pc.copias().includes('Apê'));
  await pc.sinc.escolher('conta');
  assert.equal(pc.nome(), 'Apê');
  assert.ok(pc.copias().includes('Sala Exemplo'));
});

test('envio que falha é tentado cada vez mais espaçado; prazo cresce com o tamanho', async () => {
  assert.deepEqual([1, 2, 3, 4, 9].map(esperaReenvio), [30000, 60000, 120000, 300000, 300000]);
  assert.equal(limiteEnvio('x'), 120001);
  assert.ok(limiteEnvio({ size: 24 * 1024 * 1024 }) > 20 * 60000);
  const srv = await servidor();
  const pc = aparelho(srv);
  pc.gravar('A'); await pc.sync();
  pc.gravar('B');
  let tentativas = 0;
  pc.falha = (m, u) => (m === 'PUT' && u.includes('/ap-') ? (tentativas++, 'rede') : null);
  const depois = async (ms) => { pc.relogio += ms; await pc.sync(); return tentativas; };
  assert.equal(await depois(0), 1);
  assert.equal(await depois(20000), 1);
  assert.equal(await depois(15000), 2);
  assert.equal(await depois(35000), 2);
  assert.equal(await depois(30000), 3);
});
