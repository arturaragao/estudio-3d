// Casa do sítio e versões da reforma: roda o código REAL do app.js (recortado) com armazenamento e conta falsos.
// app.js não dá para importar no Node (usa a tela); o que grava dado do usuário é testado assim.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { criarCasaPendente } from '../src/casa-conta.js';
import { sanitizePlan } from '../src/floorplan.js';
import { CHAVE_PROJETO, criarGuarda } from '../src/sincronia.js';
import { arquivosDoSitio, arquivosMudados, ehVersao, nomeVersao } from '../src/nuvem.js';

const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const trecho = (de, ate) => {
  const i = app.indexOf(de);
  const f = app.indexOf(ate, i);
  assert.ok(i >= 0 && f > i, `não achei o trecho ${de}`);
  return app.slice(i, f + ate.length);
};
const funcao = (nome) => trecho(`function ${nome}(`, '\n}\n');

const codigo = [
  trecho('// [pendências da casa]', '// [/pendências da casa]'),
  `async function iniciar(saved) {\n${trecho('    await pendentesProntas;\n    for (const [arquivo, pendente]', 'await applySiteFiles(saved, { save: false });\n')}    mostrarConflitoCasa();\n}`,
  trecho('// [casa do sítio]', '// [/casa do sítio]'),
  ...['abrirPlantaObjeto', 'saveToLocal', 'pushHistorySnapshot', 'restaurar', 'performUndo', 'agendarSubida'].map(funcao),
  `async ${funcao('abrirProjetoNuvem')}`,
  `async ${funcao('subirPendentes')}`,
  `const aplicarDaConta = ${trecho('(texto, { gravar = true } = {}) => {\n      const lido', '\n    },\n')
    .replace(/,\n$/, '')};`,
].join('\n');

const planta = (id, name) => JSON.stringify({ id, name, rooms: [{ id: 'a', name: 'A', x: 0, z: 0, w: 4, d: 3 }] });
const APARTAMENTO = JSON.stringify({ sceneName: 'Apartamento', plan: { id: 'apto', name: 'Apartamento' } });
const HOJE = planta('sitio-casa', 'Casa de hoje');
const VA = planta('sitio-a', 'A · sótão');
const VB = planta('sitio-casa', 'B · outra'); // mesmo id da casa de hoje de propósito
const sha = (t) => createHash('sha256').update(t).digest('hex');
const nome = (texto) => JSON.parse(texto).name;

/** A conta falsa, a mesma para todos os aparelhos. */
function criarConta(inicial = { 'terreno.json': '{}', 'casa.json': HOJE, 'versao-a.json': VA, 'versao-b.json': VB }) {
  const arquivos = new Map(Object.entries(inicial));
  const envios = [];
  const projeto = () => ({ id: 'sitio', nome: 'Sítio', tipo: 'sitio', arquivos: [...arquivos].map(([n, t]) => ({ nome: n, sha: sha(t) })) });
  return { arquivos, envios, projeto };
}

/** Um aparelho: localStorage e IndexedDB próprios, já com o sítio da conta (`semConta`: pacote aberto do aparelho). */
function aparelho(conta, { disco = null, banco = new Map(), semConta = false } = {}) {
  const armazem = disco || new Map([[CHAVE_PROJETO, APARTAMENTO]]);
  const localStorage = { getItem: (k) => armazem.get(k) ?? null, setItem: (k, v) => armazem.set(k, String(v)), removeItem: (k) => armazem.delete(k) };
  const pacote = banco.get('pacote');
  const erros = [];
  const rede = { aoBaixar: null, fora: false };
  const ligada = () => { if (rede.fora) throw new TypeError('sem internet'); };
  const tela = () => ({ hidden: false, dataset: {}, style: {}, replaceChildren() {}, click() {}, addEventListener() {}, setAttribute() {}, append() {}, appendChild() {}, remove() {} });
  const nuvem = {
    sessao: () => ({}),
    token: () => 't',
    lembrarProjeto() {},
    salvarProjeto: async () => {},
    listar: async () => { ligada(); return { projetos: [conta.projeto()] }; },
    baixar: async (_p, n) => { ligada(); rede.aoBaixar?.(n); return { blob: new Blob([conta.arquivos.get(n)]) }; },
    subir: async (_p, n, corpo) => { ligada(); conta.arquivos.set(n, corpo); conta.envios.push(n); return { sha: sha(corpo) }; },
  };
  const env = {
    localStorage, CHAVE_PROJETO, sanitizePlan, ehVersao, nomeVersao, arquivosDoSitio, arquivosMudados, nuvem,
    guarda: criarGuarda(localStorage),
    criarCasaPendente,
    siteDbPut: async (v, k = 'pacote') => { if (v) banco.set(k, structuredClone(v)); else banco.delete(k); },
    siteDbGet: async (k = 'pacote') => structuredClone(banco.get(k) ?? null),
    siteDbChaves: async () => [...banco.keys()],
    document: { getElementById: tela, querySelector: () => tela(), createElement: tela, body: tela() },
    window: {},
    setTimeout: (fn, ms) => { if (ms === 1000) fn(); return 0; }, // só a gravação no aparelho; a subida o teste chama
    clearTimeout: () => {},
    registrarErro: (onde, err) => erros.push(`${onde}: ${err.message}`),
  };
  const daConta = (n) => conta.arquivos.get(n);
  const inicio = pacote ? structuredClone(pacote) : semConta
    ? { terreno: '{}', planta: HOJE, camadas: null, versoes: { 'versao-a.json': VA, 'versao-b.json': VB } }
    : {
      terreno: '{}', planta: daConta('casa.json'), camadas: null,
      versoes: Object.fromEntries([...conta.arquivos].filter(([n]) => ehVersao(n))),
      nuvem: { projeto: 'sitio', shas: Object.fromEntries(conta.projeto().arquivos.map((a) => [a.nome, a.sha])) },
    };
  const fazer = new Function('env', 'inicio', `
    const { ${Object.keys(env).join(', ')} } = env;
    let currentPlan = JSON.parse(localStorage.getItem(CHAVE_PROJETO)).plan, envMode = 'house', semGravar = false, selectedRoomId = null;
    let siteFiles = inicio;
    let sitePack = {}, sitePlanId = 'sitio-casa', plantaSitioSuja = false, plantaSitioUltimo = null, nuvemProjeto = 'sitio', nuvemProjetos = [];
    let casaId = null, antesDaCasa = null, casaArquivo = 'casa.json', cartaoCasa = null, isRestoringHistory = false, sceneName = '';
    let subidaTimer = null, nuvemOcupada = false, falhasSubida = 0;
    const undoStack = [], redoStack = [], scanFalhou = new Set(), subidaPendente = new Map(), painelSitioArgs = [];
    const semHora = (s) => s, sceneTitleEl = {}, NOME_CAMADAS = 'camadas.json', ESPERA_SUBIDA_MS = 3000;
    const engine = { suppressStateChange: false, loadPlan() {}, addFurnitureMany() {}, selectFurniture() {}, exportState: () => ({ furniture: [] }) };
    const sincronia = { mudou() {}, naoGravou() {} };
    const getCurrentSnapshot = () => JSON.stringify({ sceneName: currentPlan?.name, plan: currentPlan });
    const parseProject = JSON.parse;
    const applyLoadedProject = (p) => { currentPlan = p.plan; };
    const applySiteFiles = async (f) => { siteFiles = f; await siteDbPut(f); };
    const aplicarCamadas = () => {}, decidirCamadasNuvem = () => 'manter', renderSitePanel = () => {};
    const atualizarHistorico = () => {}, updatePlanUI = () => {}, refreshAllPanels = () => {};
    const setCamera = () => {}, collapsePanel = () => {}, switchTab = () => {};
    const mostrarReconectar = () => {}, nuvemVoltou = () => {}, setStatusNuvem = () => {}, quandoFoi = () => '';
    const ehProjeto = () => true, avisoNuvem = () => {}, esperaReenvio = () => 0, renderNuvemLista = () => {}, atualizarScan = () => {};
    ${codigo}
    return {
      entrarNaCasa, sairDaCasa, performUndo, aplicarDaConta, subir: subirPendentes, escolherCasa,
      iniciar: () => iniciar(siteFiles),
      pendencia: (n) => pendentesCasa.get(n)?.atual() ?? null,
      sincronizar: () => abrirProjetoNuvem(env.projeto()),
      editar(n) { currentPlan = { ...currentPlan, name: n }; saveToLocal(); },
      get plano() { return currentPlan; },
      get arquivos() { return siteFiles; },
      get fila() { return [...subidaPendente.keys()].sort(); },
    };
  `);
  const a = fazer({ ...env, projeto: conta.projeto }, inicio);
  return { app: a, disco: armazem, banco, erros, rede, recarregar: () => aparelho(conta, { disco: armazem, banco }) };
}
const apartamento = (t) => assert.equal(t.disco.get(CHAVE_PROJETO), APARTAMENTO, 'o projeto do apartamento não muda');
const versao = (t, n) => nome(t.app.arquivos.versoes[n]);

test('abrir e editar uma versão grava só o arquivo dela e não toca no apartamento', async () => {
  const conta = criarConta();
  const t = aparelho(conta);
  t.app.entrarNaCasa('plan', 'versao-a.json');
  assert.equal(t.app.plano.id, 'sitio-a');
  assert.deepEqual(t.app.fila, [], 'abrir não é edição');

  t.app.editar('A mexida');
  assert.equal(versao(t, 'versao-a.json'), 'A mexida');
  assert.equal(t.app.arquivos.planta, HOJE);
  assert.equal(t.app.arquivos.versoes['versao-b.json'], VB);
  await t.app.subir();
  assert.deepEqual(conta.envios, ['versao-a.json']);

  t.app.sairDaCasa();
  t.app.entrarNaCasa('plan', 'versao-b.json'); // mesmo id da casa de hoje: o que vale é o arquivo aberto
  t.app.editar('B mexida');
  await t.app.subir();
  assert.equal(nome(conta.arquivos.get('versao-b.json')), 'B mexida');
  assert.equal(conta.arquivos.get('casa.json'), HOJE);
  t.app.sairDaCasa();
  assert.equal(t.app.plano.id, 'apto');
  apartamento(t);
});

test('"Editar planta da casa" grava em casa.json sem passar por cima do apartamento (defeito da 0.18.1)', async () => {
  const conta = criarConta();
  const t = aparelho(conta);
  t.app.entrarNaCasa('plan');
  apartamento(t);
  t.app.editar('Casa mexida');
  apartamento(t);
  await t.app.subir();
  assert.deepEqual(conta.envios, ['casa.json']);
  assert.equal(nome(conta.arquivos.get('casa.json')), 'Casa mexida');
});

test('apartamento vindo da conta com a casa aberta é guardado sem trocar a tela', () => {
  const t = aparelho(criarConta());
  t.app.entrarNaCasa('plan', 'versao-a.json');
  t.app.aplicarDaConta(JSON.stringify({ sceneName: 'Apartamento', plan: { id: 'apto', name: 'Do outro aparelho' } }));
  assert.equal(t.app.plano.id, 'sitio-a');
  assert.equal(JSON.parse(t.disco.get(CHAVE_PROJETO)).plan.name, 'Do outro aparelho');
  assert.deepEqual(t.app.fila, []);
});

test('desfazer não traz de volta o que o outro aparelho já trocou na versão aberta', async () => {
  const conta = criarConta();
  const t = aparelho(conta);
  t.app.entrarNaCasa('plan', 'versao-a.json');
  conta.arquivos.set('versao-a.json', planta('sitio-a', 'Editada no celular'));
  await t.app.sincronizar();
  assert.equal(t.app.plano.name, 'Editada no celular');
  t.app.performUndo();
  assert.equal(t.app.plano.name, 'Editada no celular');
  assert.equal(versao(t, 'versao-a.json'), 'Editada no celular');
  assert.deepEqual(t.app.fila, []);
});

test('pacote aberto do aparelho com versões: entrar na conta mantém e sobe o que falta', async () => {
  const conta = criarConta({ 'terreno.json': '{}', 'casa.json': HOJE, 'versao-b.json': planta('sitio-casa', 'B da conta') });
  const t = aparelho(conta, { semConta: true });
  await t.app.sincronizar();
  // A versão que só existe aqui sobe; a que existe nos dois e é diferente espera a escolha.
  assert.equal(versao(t, 'versao-a.json'), 'A · sótão');
  assert.equal(versao(t, 'versao-b.json'), 'B · outra');
  assert.equal(nome(t.app.pendencia('versao-b.json').outra.texto), 'B da conta');
  assert.deepEqual(t.app.fila, ['versao-a.json']);
  assert.deepEqual(Object.keys(t.banco.get('pacote').versoes).sort(), ['versao-a.json', 'versao-b.json']);
  await t.app.subir();
  assert.equal(conta.arquivos.get('versao-a.json'), VA);
  assert.equal(nome(conta.arquivos.get('versao-b.json')), 'B da conta', 'nada sobe por cima sem a pessoa escolher');
});

for (const [qual, fica, guardada] of [['aqui', 'Editada sem conta', 'Da conta'], ['conta', 'Da conta', 'Editada sem conta']]) {
  test(`versão editada antes de entrar na conta e diferente da conta, ficando com a de ${qual}`, async () => {
    const conta = criarConta({ 'terreno.json': '{}', 'casa.json': HOJE, 'versao-a.json': planta('sitio-a', 'Da conta') });
    const antes = aparelho(conta, { semConta: true });
    antes.app.entrarNaCasa('plan', 'versao-a.json');
    antes.app.editar('Editada sem conta');
    const t = antes.recarregar();
    await t.app.sincronizar();
    await t.app.subir();
    assert.equal(versao(t, 'versao-a.json'), 'Editada sem conta');
    assert.equal(nome(conta.arquivos.get('versao-a.json')), 'Da conta');
    await t.app.escolherCasa(qual, 'versao-a.json');
    await t.app.subir();
    assert.equal(nome(conta.arquivos.get('versao-a.json')), fica);
    assert.equal(versao(t, 'versao-a.json'), fica);
    assert.deepEqual(t.banco.get('casa-copias:versao-a.json').itens.map((c) => nome(c.texto)), [guardada]);
  });
}

test('versão igual nos dois lados ao entrar na conta não pergunta nem sobe', async () => {
  const conta = criarConta();
  const t = aparelho(conta, { semConta: true });
  await t.app.sincronizar();
  assert.equal(t.app.pendencia('versao-a.json'), null);
  assert.equal(t.app.pendencia('versao-b.json'), null);
  assert.deepEqual(t.app.fila, []);
});

test('edição em "Hoje" durante o download de uma versão não volta ao texto velho', async () => {
  const conta = criarConta();
  const t = aparelho(conta);
  t.app.entrarNaCasa('plan');
  conta.arquivos.set('versao-a.json', planta('sitio-a', 'A2'));
  t.rede.aoBaixar = () => { t.rede.aoBaixar = null; t.app.editar('Editada durante o download'); };
  await t.app.sincronizar();
  assert.equal(nome(t.app.arquivos.planta), 'Editada durante o download');
  assert.equal(versao(t, 'versao-a.json'), 'A2');
  await t.app.subir();
  assert.equal(nome(conta.arquivos.get('casa.json')), 'Editada durante o download');
});

test('versão estragada na conta não substitui a boa nem para o resto', async () => {
  const conta = criarConta();
  const t = aparelho(conta);
  conta.arquivos.set('versao-a.json', '{"rooms":[');
  conta.arquivos.set('versao-b.json', planta('sitio-casa', 'B nova'));
  await t.app.sincronizar();
  assert.equal(t.app.arquivos.versoes['versao-a.json'], VA);
  assert.equal(versao(t, 'versao-b.json'), 'B nova');
  assert.equal(t.app.arquivos.nuvem.shas['versao-a.json'], sha(VA), 'a estragada não conta como vista');
  assert.equal(t.erros.length, 1);
});

test('a edição da versão sobrevive a recarregar', () => {
  let t = aparelho(criarConta());
  t.app.entrarNaCasa('plan', 'versao-a.json');
  t.app.editar('A guardada');
  t = t.recarregar(); // fica o que está no aparelho (IndexedDB)
  assert.equal(t.app.plano.id, 'apto');
  t.app.entrarNaCasa('plan', 'versao-a.json');
  assert.equal(t.app.plano.name, 'A guardada');
  apartamento(t);
});

test('conta: cada versão baixa só a sua; a que ainda vai subir daqui não é trocada', async () => {
  const conta = criarConta();
  const t = aparelho(conta);
  t.app.entrarNaCasa('plan', 'versao-b.json');
  t.app.editar('B daqui');
  t.app.entrarNaCasa('plan', 'versao-a.json');
  conta.arquivos.set('versao-a.json', planta('sitio-a', 'A da conta'));
  conta.arquivos.set('versao-b.json', planta('sitio-casa', 'B da conta'));
  conta.arquivos.set('versao-c.json', planta('sitio-c', 'C nova'));
  assert.equal(await t.app.sincronizar(), true);
  assert.equal(versao(t, 'versao-a.json'), 'A da conta');
  assert.equal(versao(t, 'versao-b.json'), 'B daqui');
  assert.equal(versao(t, 'versao-c.json'), 'C nova');
  assert.equal(nome(t.app.arquivos.planta), 'Casa de hoje');
  assert.equal(t.app.plano.name, 'A da conta', 'a versão aberta troca para a mais nova');
  apartamento(t);
});

const outros = (conta, ...menos) => assert.deepEqual(
  Object.fromEntries([...conta.arquivos].filter(([n]) => !menos.includes(n))),
  Object.fromEntries(Object.entries({ 'terreno.json': '{}', 'casa.json': HOJE, 'versao-a.json': VA, 'versao-b.json': VB }).filter(([n]) => !menos.includes(n))),
  'os outros arquivos da conta não mudam');

for (const [qual, fica, guardada] of [['aqui', 'B no celular', 'A no PC'], ['conta', 'A no PC', 'B no celular']]) {
  test(`conflito em versão entre dois aparelhos, ficando com a de ${qual}`, async () => {
    const conta = criarConta();
    const pc = aparelho(conta), celular = aparelho(conta);
    pc.app.entrarNaCasa('plan', 'versao-a.json');
    pc.app.editar('A no PC');
    await pc.app.subir();

    celular.app.entrarNaCasa('plan', 'versao-a.json'); // ainda não viu a do PC
    celular.app.editar('B no celular');
    await celular.app.subir();
    assert.equal(nome(conta.arquivos.get('versao-a.json')), 'A no PC', 'não passa por cima do outro');
    assert.equal(nome(celular.app.pendencia('versao-a.json').outra.texto), 'A no PC');
    assert.equal(versao(celular, 'versao-a.json'), 'B no celular');
    assert.equal(celular.app.pendencia('casa.json'), null, 'versão não vai para o pendente do casa.json');
    assert.ok(!celular.banco.has('casa-pendente'));

    const depois = celular.recarregar(); // a pergunta sobrevive
    await depois.app.iniciar();
    await depois.app.sincronizar();
    assert.ok(depois.app.pendencia('versao-a.json').outra);
    assert.equal(versao(depois, 'versao-a.json'), 'B no celular');
    assert.deepEqual(depois.app.fila, []);

    await depois.app.escolherCasa(qual, 'versao-a.json');
    await depois.app.subir();
    assert.equal(nome(conta.arquivos.get('versao-a.json')), fica);
    assert.equal(versao(depois, 'versao-a.json'), fica);
    assert.equal(depois.app.pendencia('versao-a.json'), null);
    assert.deepEqual(depois.banco.get('casa-copias:versao-a.json').itens.map((c) => nome(c.texto)), [guardada]);
    assert.ok(!depois.banco.has('casa-copias') && !depois.banco.has('casa-pendente'));
    outros(conta, 'versao-a.json');
    apartamento(depois);
  });
}

test('edição sem internet e recarregar: cada arquivo sobe o seu', async () => {
  const conta = criarConta();
  const t = aparelho(conta);
  t.rede.fora = true;
  t.app.entrarNaCasa('plan', 'versao-a.json');
  t.app.editar('A sem rede');
  await t.app.subir();
  assert.ok(t.banco.has('casa-pendente:versao-a.json'));
  assert.ok(!t.banco.has('casa-pendente'), 'versão não vai para o pendente do casa.json');

  t.banco.get('pacote').versoes['versao-a.json'] = VA; // mesmo se o pacote do aparelho ficou para trás
  const depois = t.recarregar();
  await depois.app.iniciar();
  assert.equal(versao(depois, 'versao-a.json'), 'A sem rede');
  await depois.app.sincronizar();
  assert.deepEqual(depois.app.fila, ['versao-a.json']);
  await depois.app.subir();
  assert.deepEqual(conta.envios, ['versao-a.json']);
  assert.equal(nome(conta.arquivos.get('versao-a.json')), 'A sem rede');
  assert.equal(depois.app.pendencia('versao-a.json'), null);
  assert.equal(depois.banco.get('casa-pendente:versao-a.json').pendente, null, 'só sobra a marca do que foi substituído');
  outros(conta, 'versao-a.json');
  apartamento(depois);
});

test('pendência e cópia gravadas pela 0.19.0 são lidas sem perda', async () => {
  const conta = criarConta();
  const t = aparelho(conta);
  const daqui = planta('sitio-casa', 'Mexida na 0.19.0');
  t.banco.set('pacote', { terreno: '{}', planta: HOJE, camadas: null, versoes: {}, nuvem: { projeto: 'sitio', shas: { 'casa.json': sha(HOJE) } } });
  t.banco.set('casa-pendente', { pendente: { projeto: 'sitio', texto: daqui, base: sha(HOJE) }, trocados: [] });
  t.banco.set('casa-copias', { itens: [{ texto: planta('sitio-casa', 'Cópia antiga'), em: 1 }] });
  const nova = t.recarregar();
  await nova.app.iniciar();
  assert.equal(nova.app.arquivos.planta, daqui);
  await nova.app.sincronizar();
  await nova.app.subir();
  assert.equal(conta.arquivos.get('casa.json'), daqui);
  assert.equal(nova.app.pendencia('casa.json'), null);
  assert.deepEqual(nova.banco.get('casa-copias').itens.map((c) => nome(c.texto)), ['Cópia antiga']);
  outros(conta, 'casa.json');
  apartamento(nova);
});

test('nomes das versões', () => {
  assert.ok(ehVersao('versao-N1.json'));
  for (const n of ['casa.json', 'versao-.json', 'versao-a/b.json', 'versao-a.json.bak']) assert.equal(ehVersao(n), false, n);
  assert.equal(nomeVersao(planta('x', 'N1 · Sótão'), 'versao-N1.json'), 'N1');
  assert.equal(nomeVersao('{', 'versao-N2.json'), 'N2');
  assert.equal(nomeVersao(JSON.stringify({ name: 'um nome comprido demais para caber no botão' }), 'versao-z.json'), 'z');
});
