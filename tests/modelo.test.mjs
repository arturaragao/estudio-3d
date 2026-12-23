import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { codificar, compactar, criarColisao, decodificar, descompactar, desquantizar, faltamBaixar, itemNaTela, quantizar, validarModelo } from '../src/modelo-pacote.js';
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

/** Conta de mentira na memória. */
function conta(inicio = {}) {
  const arqs = new Map(Object.entries(inicio).map(([n, t]) => [n, Buffer.from(t)]));
  const pedidos = [];
  const buscar = async (url, { method, body, headers }) => {
    assert.equal(headers['X-Chave-Estudio'], 'segredo');
    const nome = decodeURIComponent(url.split('/arquivos/')[1] || '');
    pedidos.push(`${method} ${nome}`);
    if (method === 'PUT') arqs.set(nome, Buffer.from(body));
    if (method === 'DELETE') arqs.delete(nome);
    if (method === 'GET' && nome) return new Response(arqs.get(nome));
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
