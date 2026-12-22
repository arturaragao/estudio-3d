import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ErroNuvem, HASH_AUTORIZADO, arquivosDoSitio, arquivosMudados, criarNuvem, escolherProjeto, hashEmail,
  montarUrl, parseProjetos, quandoFoi, tipoArquivo, tokenValido, decidirScan, validarScan,
} from '../src/nuvem.js';

// Armazenamento falso no lugar do localStorage.
function memoria() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}
// Resposta falsa no formato do fetch.
function resp(status, corpo, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k) => headers[k] ?? null },
    json: async () => corpo,
    blob: async () => new Blob([typeof corpo === 'string' ? corpo : JSON.stringify(corpo)]),
  };
}
// Cliente já "logado" com token válido.
function clienteLogado(rotas, extra = {}) {
  const arm = memoria();
  arm.setItem('estudio3d_nuvem_sessao', JSON.stringify({ hash: HASH_AUTORIZADO, nome: 'Dono', dica: 'x' }));
  arm.setItem('estudio3d_nuvem_token', JSON.stringify({ t: 'tok', exp: Date.now() + 3600000 }));
  const chamadas = [];
  const fetch = async (url, op = {}) => {
    chamadas.push({ url, ...op });
    const r = rotas(url, op);
    if (r instanceof Error) throw r;
    return r;
  };
  return { nuvem: criarNuvem({ base: 'https://api.teste/', fetch, armazenamento: arm, ...extra }), chamadas, arm };
}

test('montarUrl codifica partes e tira barra final da base', () => {
  assert.equal(montarUrl('https://a.b/', 'projetos', 'sitio', 'arquivos', 'orto 1.jpg'), 'https://a.b/projetos/sitio/arquivos/orto%201.jpg');
  assert.equal(montarUrl('https://a.b', 'versao'), 'https://a.b/versao');
});

test('tipoArquivo pelo nome', () => {
  assert.equal(tipoArquivo('terreno.json'), 'application/json');
  assert.equal(tipoArquivo('ORTO.JPG'), 'image/jpeg');
  assert.equal(tipoArquivo('x.bin'), 'application/octet-stream');
});

test('parseProjetos normaliza, descarta sem id e ordena por data', () => {
  const r = parseProjetos({ v: 7, projetos: [
    { id: 'a', nome: 'A', em: 10, arquivos: [{ nome: 'x.json', sha: 's1' }, { tamanho: 3 }] },
    { nome: 'sem id' },
    { id: 'b', tipo: 'sitio', em: 20 },
  ] });
  assert.equal(r.v, 7);
  assert.deepEqual(r.projetos.map((p) => p.id), ['b', 'a']);
  assert.equal(r.projetos[1].arquivos.length, 1);
  assert.equal(r.projetos[1].arquivos[0].tipo, 'application/json');
  assert.equal(r.projetos[0].nome, 'b');
  assert.deepEqual(parseProjetos(null), { v: null, projetos: [] });
});

test('arquivosMudados compara sha e respeita a lista de interesse', () => {
  const remotos = [{ nome: 'terreno.json', sha: 'a' }, { nome: 'orto.jpg', sha: 'b' }, { nome: 'casa.json', sha: 'c' }, { nome: 'outro.txt', sha: 'd' }];
  assert.deepEqual(arquivosMudados({ 'terreno.json': 'a', 'orto.jpg': 'velho' }, remotos, ['terreno.json', 'orto.jpg', 'casa.json']), ['orto.jpg', 'casa.json']);
  assert.deepEqual(arquivosMudados({}, [{ nome: 'x' }]), ['x']); // sem sha: baixa por garantia
  assert.deepEqual(arquivosMudados(null, null), []);
});

test('escolherProjeto prefere o último aberto, depois o sítio', () => {
  const ps = [{ id: 'casa', tipo: 'casa' }, { id: 'sitio', tipo: 'sitio' }];
  assert.equal(escolherProjeto(ps, 'casa').id, 'casa');
  assert.equal(escolherProjeto(ps, 'sumiu').id, 'sitio');
  assert.equal(escolherProjeto([{ id: 'x', tipo: 'casa' }]), null);
});

test('arquivosDoSitio usa os nomes do terreno.json e cai nos padrões', () => {
  const arq = [{ nome: 'terreno.json' }, { nome: 'foto.jpg' }, { nome: 'casa.json' }];
  assert.deepEqual(arquivosDoSitio(arq, { orto: { arquivo: 'foto.jpg' } }), { terreno: 'terreno.json', orto: 'foto.jpg', planta: 'casa.json' });
  assert.deepEqual(arquivosDoSitio([{ nome: 'terreno.json' }, { nome: 'orto.jpg' }], { orto: { arquivo: 'nao.jpg' } }), { terreno: 'terreno.json', orto: 'orto.jpg', planta: null });
  assert.deepEqual(arquivosDoSitio([]), { terreno: null, orto: null, planta: null });
});

test('tokenValido e quandoFoi', () => {
  assert.ok(tokenValido({ t: 'x', exp: 1e6 }, 0));
  assert.ok(!tokenValido({ t: 'x', exp: 30000 }, 0)); // vence em menos de 1 min
  assert.ok(!tokenValido(null));
  assert.equal(quandoFoi(1000, 1000 + 30000), 'agora');
  assert.equal(quandoFoi(0), '—');
  assert.equal(quandoFoi(0 + 1, 1 + 5 * 60000), 'há 5 min');
  assert.equal(quandoFoi(1, 1 + 3 * 3600000), 'há 3 h');
});

test('hashEmail normaliza maiúsculas e espaços', async () => {
  assert.equal(await hashEmail(' A@B.COM '), await hashEmail('a@b.com'));
  assert.equal((await hashEmail('a@b.com')).length, 64);
  assert.equal(await hashEmail(''), '');
});

test('entrar recusa conta não autorizada e não grava sessão', async () => {
  const arm = memoria();
  const nuvem = criarNuvem({
    armazenamento: arm,
    pedirToken: async () => ({ t: 'tok', exp: Date.now() + 3600000 }),
    fetch: async () => resp(200, { email: 'outra@pessoa.com', email_verified: true, name: 'Outra' }),
  });
  await assert.rejects(nuvem.entrar(), (e) => e instanceof ErroNuvem && e.codigo === 'auth');
  assert.equal(nuvem.sessao(), null);
  assert.equal(nuvem.token(), null);
});

test('sem token: pedido falha com auth sem chamar a rede', async () => {
  let chamou = false;
  const nuvem = criarNuvem({ armazenamento: memoria(), fetch: async () => { chamou = true; return resp(200, {}); } });
  await assert.rejects(nuvem.listar(), (e) => e.codigo === 'auth');
  assert.equal(chamou, false);
});

test('listar envia Bearer e guarda a versão', async () => {
  const { nuvem, chamadas } = clienteLogado(() => resp(200, { v: 3, projetos: [{ id: 'sitio', tipo: 'sitio', em: 1 }] }));
  const r = await nuvem.listar();
  assert.equal(chamadas[0].url, 'https://api.teste/projetos');
  assert.equal(chamadas[0].headers.Authorization, 'Bearer tok');
  assert.equal(r.projetos[0].id, 'sitio');
  assert.equal(nuvem.ultimaVersao, 3);
});

test('servidor fora (fetch rejeita, como no CORS) vira erro de rede', async () => {
  const { nuvem } = clienteLogado(() => new TypeError('Failed to fetch'));
  await assert.rejects(nuvem.listar(), (e) => e.codigo === 'rede' && e.message === 'Nuvem indisponível agora');
});

test('401 apaga o token e pede reconexão', async () => {
  const { nuvem } = clienteLogado(() => resp(401, {}));
  await assert.rejects(nuvem.listar(), (e) => e.codigo === 'auth');
  assert.equal(nuvem.token(), null);
  assert.ok(nuvem.sessao()); // a sessão continua; só o token venceu
});

test('subir manda PUT com Content-Type e devolve o sha', async () => {
  const { nuvem, chamadas } = clienteLogado(() => resp(200, { ok: true, v: 9, sha: 'abc' }));
  const r = await nuvem.subir('sitio', 'casa.json', '{"rooms":[]}');
  assert.equal(chamadas[0].method, 'PUT');
  assert.equal(chamadas[0].url, 'https://api.teste/projetos/sitio/arquivos/casa.json');
  assert.equal(chamadas[0].headers['Content-Type'], 'application/json');
  assert.deepEqual(r, { sha: 'abc', v: 9 });
  assert.equal(nuvem.ultimaVersao, 9);
});

test('baixar lê o sha do ETag', async () => {
  const { nuvem } = clienteLogado(() => resp(200, '{"a":1}', { ETag: '"s123"' }));
  const r = await nuvem.baixar('sitio', 'terreno.json');
  assert.equal(r.sha, 's123');
  assert.equal(await r.blob.text(), '{"a":1}');
});

test('checarVersao: primeira só anota, depois avisa quando muda', async () => {
  let v = 1;
  const { nuvem } = clienteLogado(() => resp(200, { v, em: 0 }));
  assert.equal((await nuvem.checarVersao()).mudou, false);
  assert.equal((await nuvem.checarVersao()).mudou, false);
  v = 2;
  assert.deepEqual(await nuvem.checarVersao(), { mudou: true, v: 2 });
});

test('renovar usa prompt vazio com a dica da conta', async () => {
  let pedido = null;
  const { nuvem } = clienteLogado(() => resp(200, {}), {
    pedirToken: async (op) => { pedido = op; return { t: 'novo', exp: Date.now() + 3600000 }; },
  });
  assert.equal(await nuvem.renovar(), 'novo');
  assert.deepEqual(pedido, { prompt: '', hint: 'x' });
  assert.equal(nuvem.token(), 'novo');
});

test('sair limpa sessão e token; lembrar projeto persiste', () => {
  const { nuvem } = clienteLogado(() => resp(200, {}));
  nuvem.lembrarProjeto('sitio');
  assert.equal(nuvem.ultimoProjeto(), 'sitio');
  nuvem.sair();
  assert.equal(nuvem.sessao(), null);
  assert.equal(nuvem.token(), null);
});

test('validarScan aceita o contrato e recusa o resto', () => {
  const ok = validarScan(JSON.stringify({ versao: 1, nome: 'Casa', arquivo: 'scan-casa.spz', encaixe: { x: 1, rot: 90, scale: 2 } }));
  assert.deepEqual(ok, { nome: 'Casa', arquivo: 'scan-casa.spz', encaixe: { x: 1, y: 0, z: 0, rot: 90, scale: 2 } });
  assert.deepEqual(validarScan('{"versao":1,"arquivo":"a.ply","encaixe":{"scale":-1,"x":"3"}}').encaixe, { x: 0, y: 0, z: 0, rot: 0, scale: 1 });
  for (const ruim of ['{', 'null', '{"versao":2,"arquivo":"a.spz"}', '{"versao":1}', '{"versao":1,"arquivo":"pasta/a.spz"}', '{"versao":1,"arquivo":"a.exe"}']) {
    assert.equal(validarScan(ruim), null, ruim);
  }
});

test('decidirScan baixa, mantém, troca ou apaga pelo sha', () => {
  const remotos = [{ nome: 'scan.json', sha: 'j1' }, { nome: 'c.spz', sha: 's1' }];
  const guardado = { shaJson: 'j1', arquivo: 'c.spz', sha: 's1' };
  assert.equal(decidirScan(remotos, null), 'baixar');
  assert.equal(decidirScan(remotos, guardado), 'manter');
  assert.equal(decidirScan(remotos, { ...guardado, shaJson: 'j0' }), 'baixar');
  assert.equal(decidirScan(remotos, { ...guardado, sha: 's0' }), 'baixar');
  assert.equal(decidirScan([remotos[0]], guardado), 'baixar');
  assert.equal(decidirScan([{ nome: 'casa.json', sha: 'x' }], guardado), 'apagar');
  assert.equal(decidirScan([], null), 'nada');
});

test('projeto de planta nunca é escolhido como sítio', () => {
  const ape = { id: 'apto-2q', tipo: 'planta' };
  const sitio = { id: 'sitio', tipo: 'sitio' };
  assert.equal(escolherProjeto([ape, sitio], 'apto-2q'), sitio);
  assert.equal(escolherProjeto([ape], 'apto-2q'), null);
});
