import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { codificar, compactar, criarColisao, decodificar, descompactar, desquantizar, faltamBaixar, itemNaTela, quantizar, tamanhoWebp, TETOS, validarModelo } from '../src/modelo-pacote.js';
import { pointInPolygon } from '../src/site-pack.js';
import { conferirPasta, criarEnvio } from '../worker/enviar-modelo.mjs';

const sha = (b) => createHash('sha256').update(b).digest('hex');
/** Pacote inventado, com um arquivo só. */
function pacote(conteudo = 'a', extra = {}) {
  const bytes = Buffer.from(conteudo);
  const nome = `modelo-base-${sha(bytes).slice(0, 10)}.bin`;
  const modelo = {
    formato: 'modelo-fiel', versao: 1, encaixe: { E: 10, N: 20, cota: 1, giro: 0 },
    arquivos: [{ nome, sha: sha(bytes), tamanho: bytes.length, etapa: 1 }], blocos: { b0: { arq: 0, ini: 0, tam: 1 } },
    materiais: { m0: { base: 'lambert', efeito: 'padrao' } }, geometrias: { g0: {} }, malhas: [{ camada: 'chao', geo: 'g0', material: 'm0' }],
    itens: [{ id: 'x-1', cod: 'P1', x: 0, z: 0, altura: 3, copa: 2 }], ...extra,
  };
  return { modelo, texto: JSON.stringify(modelo), arquivos: [{ nome, sha: sha(bytes), bytes }], total: bytes.length };
}

test('números voltam iguais depois de guardar (1, 2 e 4 bytes) e compactar', async () => {
  for (const [bytes, teto] of [[1, 255], [2, 65535], [4, 4294967295]]) {
    const v = Array.from({ length: 300 }, (_, i) => (i * 7919 * 104729) % (teto + 1));
    assert.deepEqual([...decodificar(await descompactar(await compactar(codificar(v, 3, bytes))), 3, bytes)], v);
  }
});

test('decimais guardados em 16 bits erram menos de meio passo; componente constante não quebra', () => {
  const v = Array.from({ length: 200 }, (_, i) => (i % 2 ? 5 : Math.sin(i) * 40));
  const r = quantizar(v, 2, 2);
  desquantizar(r.q, r).forEach((x, i) => assert.ok(Math.abs(x - v[i]) <= 80 / 65535));
});

test('índice do modelo: aceita o certo e recusa o que não é só dado conhecido', () => {
  assert.ok(validarModelo(pacote().texto));
  const ruim = (extra) => assert.throws(() => validarModelo(pacote('a', extra).texto), /Modelo inválido/);
  ruim({ versao: 2 });
  ruim({ arquivos: [{ nome: '../x.js', sha: 'a'.repeat(64), tamanho: 1, etapa: 1 }] });
  ruim({ arquivos: [{ nome: 'modelo-a.bin', sha: 'a'.repeat(64), tamanho: 25 * 1024 * 1024, etapa: 1 }] });
  ruim({ materiais: { m0: { base: 'lambert', efeito: 'codigo' } } });
  ruim({ encaixe: { E: 1, N: null, cota: 0, giro: 0 } });
  const i = pacote().modelo.itens[0];
  ruim({ itens: [i, { ...i, id: 'x-2' }] }); // código repetido
});

test('tetos: pacote exagerado é recusado com mensagem clara', async () => {
  const grande = (extra) => assert.throws(() => validarModelo(pacote('a', extra).texto), /Modelo grande demais: .+limite é/);
  const muitos = (n, v) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, v]));
  const a = (i, extra = {}) => ({ nome: `modelo-${i}.bin`, sha: 'a'.repeat(64), tamanho: 1, etapa: 1, ...extra });
  grande({ arquivos: [0, 1, 2, 3].map((i) => a(i, { tamanho: 23 * 1024 * 1024 })) });
  grande({ arquivos: [a(0, { cru: TETOS.arquivoAberto + 1 })] });
  grande({ arquivos: [0, 1, 2].map((i) => a(i, { cru: 100 * 1024 * 1024 })) });
  grande({ texturas: { t: { b: 'b0', w: 20000, h: 10 } } });
  grande({ texturas: muitos(4, { b: 'b0', w: 8000, h: 8000 }) });
  grande({ texturas: muitos(TETOS.imagens + 1, { b: 'b0', w: 1, h: 1 }) });
  grande({ blocos: muitos(TETOS.blocos + 1, { arq: 0, ini: 0, tam: 1 }) });
  grande({ blocos: { b0: { arq: 0, ini: 0, tam: 1e12 } } });
  grande({ geometrias: { g0: { n: 1e9 } } });
  grande({ plantas: { n: 1e7, especies: [] } });
  grande({ luz: { volume: { n: [1000, 1000, 1000] } } });
  grande({ colisao: { paredes: Array(TETOS.colisao + 1).fill(0) } });
  // arquivo pequeno que incha ao abrir: para no teto
  const bomba = await compactar(new Uint8Array(3 * 1024 * 1024));
  assert.ok(bomba.length < 10000);
  await assert.rejects(descompactar(bomba, 1024 * 1024), /grande demais: um arquivo aberto passa de 1 MB/);
  assert.equal((await descompactar(bomba)).length, 3 * 1024 * 1024);
});

test('tamanho real da imagem sai do cabeçalho WebP, nos três formatos', () => {
  const b = (tipo, resto) => { const x = new Uint8Array(30); x.set(Buffer.from('RIFF')); x.set(Buffer.from(`WEBP${tipo}`), 8); for (const [i, v] of resto) x[i] = v; return x; };
  assert.deepEqual(tamanhoWebp(b('VP8X', [[24, 0xff], [25, 0x0f], [27, 0x84], [28, 0x0b]])), { w: 4096, h: 2949 });
  assert.deepEqual(tamanhoWebp(b('VP8 ', [[26, 0], [27, 4], [28, 0], [29, 2]])), { w: 1024, h: 512 });
  const bits = (1023 | (511 << 14)) >>> 0;
  assert.deepEqual(tamanhoWebp(b('VP8L', [0, 1, 2, 3].map((i) => [21 + i, (bits >>> (8 * i)) & 255]))), { w: 1024, h: 512 });
  assert.equal(tamanhoWebp(new Uint8Array(40)), null);
});

test('só baixa o que falta, na ordem das etapas', () => {
  const m = { arquivos: [{ sha: 'p', etapa: 2 }, { sha: 'b', etapa: 1 }, { sha: 'c', etapa: 1 }] };
  assert.deepEqual(faltamBaixar(m, new Set(['c'])).map((a) => a.sha), ['b', 'p']);
});

test('dois cliques: vale a planta mais próxima, e nada atrás de uma parede', () => {
  const itens = [{ cod: 'longe', altura: 4, copa: 4 }, { cod: 'perto', altura: 4, copa: 4 }];
  const proj = (a) => ({ x: 100, y: 100, dist: a.cod === 'perto' ? 10 : 30, escala: 20 });
  assert.equal(itemNaTela(itens, { x: 105, y: 100 }, proj).cod, 'perto');
  assert.equal(itemNaTela(itens, { x: 105, y: 100 }, proj, 5), null);
  assert.equal(itemNaTela(itens, { x: 400, y: 100 }, proj), null);
});

test('caminhada: parede, tronco, água e limite seguram; degrau baixo passa', () => {
  const q = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
  const c = criarColisao({ paredes: [[2, -5, 2, 5]], redondos: [[-2, 0, 0.3]], pisos: [[-1, 2, 1, 4, 0.3]], limite: q(-8, -8, 8, 8), vedados: [q(-1, -6, 1, -4)] }, () => 0, pointInPolygon);
  const ir = (dx, dz) => { const pe = { x: 0, z: 0 }; for (let i = 0; i < 200; i++) c.andar(pe, dx, dz); return pe; };
  assert.ok(ir(0.2, 0).x < 1.75);
  assert.ok(ir(0, -0.2).z > -4.05);
  assert.ok(ir(0, 0.2).z > 7 && ir(0, 0.2).z <= 8);
  const t = ir(-0.1, 0);
  assert.ok(Math.hypot(t.x + 2, t.z) >= 0.57);
  assert.equal(c.piso(0, 3), 0.3);
});

/** Conta de mentira na memória. aoGravar(nome, arqs) imita outro aparelho mexendo no índice ao mesmo tempo. */
function conta(inicio = {}, aoGravar = () => {}) {
  const arqs = new Map(Object.entries(inicio).map(([n, t]) => [n, Buffer.from(t)]));
  const pedidos = [];
  const buscar = async (url, { method, body, headers }) => {
    assert.equal(headers['X-Chave-Estudio'], 'segredo');
    const nome = decodeURIComponent(url.split('/arquivos/')[1] || '');
    pedidos.push(`${method} ${nome}`);
    if (method === 'PUT') { arqs.set(nome, Buffer.from(body)); aoGravar(nome, arqs); }
    if (method === 'DELETE') arqs.delete(nome);
    if (method === 'GET' && nome) return arqs.has(nome) ? new Response(arqs.get(nome)) : new Response('', { status: 404 });
    return Response.json({ projetos: [{ id: 'p', arquivos: [...arqs].map(([n, b]) => ({ nome: n, sha: sha(b) })) }] });
  };
  const linhas = [];
  return { arqs, pedidos, linhas, envio: criarEnvio({ id: 'p', chave: 'segredo', base: 'http://x', buscar, esperas: [0], log: (t) => linhas.push(t) }) };
}

test('envio: índice por último, versão anterior guardada, mais antigas apagadas, e dá para voltar', async () => {
  const [v1, v2, v3] = ['um', 'dois', 'três'].map((t) => pacote(t));
  const c = conta({ 'terreno.json': '{}' });
  await c.envio.enviar(v1);
  const puts = c.pedidos.filter((p) => p.startsWith('PUT'));
  assert.equal(puts.at(-1), 'PUT modelo.json');
  await c.envio.enviar(v2);
  await c.envio.enviar(v3);
  assert.ok(!c.arqs.has(v1.arquivos[0].nome) && c.arqs.has(v2.arquivos[0].nome) && c.arqs.has('terreno.json'));
  await c.envio.voltar();
  assert.equal(c.arqs.get('modelo.json').toString(), v2.texto);
  await c.envio.voltar();
  assert.equal(c.arqs.get('modelo.json').toString(), v3.texto);
  assert.ok(!c.linhas.join().includes('segredo'));
});

test('envio: o arquivo da casa de reforma não é apagado como sobra', async () => {
  const c = conta({ 'reforma.json': '{"arquivos":[{"nome":"modelo-reforma-x.bin"}]}', 'modelo-reforma-x.bin': 'r', 'modelo-solto.bin': 's' });
  for (const t of ['um', 'dois', 'três']) await c.envio.enviar(pacote(t));
  assert.ok(c.arqs.has('modelo-reforma-x.bin') && !c.arqs.has('modelo-solto.bin'));
});

test('envio: entrada que sumiu do índice é avisada e só ela é regravada', async () => {
  let uma = true;
  const c = conta({ 'terreno.json': '{"a":1}', 'camadas.json': '{}' }, (nome, arqs) => { if (nome === 'modelo.json' && uma) { uma = false; arqs.delete('terreno.json'); } });
  await c.envio.enviar(pacote());
  assert.equal(c.arqs.get('terreno.json').toString(), '{"a":1}');
  assert.equal(c.pedidos.filter((p) => p === 'PUT terreno.json').length, 1);
  assert.ok(!c.pedidos.includes('PUT camadas.json'));
  assert.match(c.linhas.join('\n'), /AVISO: p\/terreno\.json sumiu/);
});

test('envio: se continua sumindo, termina com erro; sem conseguir a cópia de segurança, nada é gravado', async () => {
  const c = conta({ 'terreno.json': '{}' }, (_, arqs) => arqs.delete('terreno.json'));
  await assert.rejects(c.envio.enviar(pacote()), /Continua faltando no índice: p\/terreno\.json/);
  const d = conta({ 'terreno.json': '{}' });
  const original = d.arqs.get.bind(d.arqs);
  d.arqs.has = (n) => n !== 'terreno.json';
  d.arqs.get = original;
  await assert.rejects(d.envio.enviar(pacote()), /HTTP 404/);
  assert.ok(!d.pedidos.some((p) => p.startsWith('PUT')));
});

test('envio: voltar sem versão anterior não mexe em nada; pasta adulterada é recusada', async () => {
  const c = conta({ 'modelo.json': pacote().texto });
  await assert.rejects(c.envio.voltar(), /Não há versão anterior/);
  assert.ok(!c.pedidos.some((p) => p.startsWith('PUT')));
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'pacote-'));
  try {
    const p = pacote();
    fs.writeFileSync(path.join(pasta, 'modelo.json'), p.texto);
    fs.writeFileSync(path.join(pasta, p.arquivos[0].nome), 'a');
    assert.equal(conferirPasta(pasta).arquivos.length, 1);
    fs.writeFileSync(path.join(pasta, p.arquivos[0].nome), 'b');
    assert.throws(() => conferirPasta(pasta), /não confere/);
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});
