// Casa mobiliada dentro do modelo do terreno: encaixe, o que some, colisão somada e pacote antigo. Casa inventada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sanitizePlan } from '../src/floorplan.js';
import { criarColisao, validarModelo } from '../src/modelo-pacote.js';
import { pointInPolygon } from '../src/site-pack.js';
import { distanciaDaCasa, ladosDeFora, moveisDentro, moveisNoChao, naCasa, oQueMostrar, paredesDentro, plantaDentro, somarColisao } from '../src/casa-encaixe.js';

/** Sala 4 x 4, quarto 4 x 4 ao lado, solário envidraçado depois do quarto e uma varanda externa na frente. */
const planta = () => sanitizePlan({
  id: 'inventada', name: 'Casa inventada', height: 2.6, wallT: 0.14,
  rooms: [
    { id: 'sala', name: 'Sala', x: 0, z: 0, w: 4, d: 4, forro: { m: 'lambri', c: '#aa8855', sobe: 0.9, eixo: 'x' } },
    { id: 'quarto', name: 'Quarto', x: 4, z: 0, w: 4, d: 4 },
    { id: 'solario', name: 'Solário', x: 8, z: 0, w: 3, d: 4 },
    { id: 'varanda', name: 'Varanda', x: 0, z: 4, w: 4, d: 2, externo: true },
  ],
  openings: [
    { id: 'entrada', kind: 'porta-vidro', x: 2, z: 4, width: 0.8, height: 2.1 },
    { id: 'meio', kind: 'porta', x: 4, z: 1, width: 0.8, height: 2.1, into: 'quarto', fechada: true },
    { id: 'vao', kind: 'vao', x: 8, z: 2, width: 1.2, height: 2.1 },
    { id: 'jan', kind: 'janela', x: 0, z: 2, width: 1, height: 1, sill: 1 },
  ],
  fixtures: [{ id: 'mureta', kind: 'pedra', x: 9, z: 3.8, w: 1, d: 0.1, h: 0.4 }],
});
const casa = { deFora: ['solario'], sem: ['mureta', 'banco'], vaos: { entrada: { width: 1.6 } }, sobe: { sala: 0.3 }, desloca: { mesa: [0, -0.1] }, paredes: [0, 1], redondos: [0], saida: { x: 2, z: 5, alvo: [2, 9] } };
const LIMITE = [[-20, -20], [20, -20], [20, 20], [-20, 20]];
/** O pacote: casa toda fechada (duas primeiras linhas), solário aberto para leste entre z 1 e 3 e uma pedra lá fora. */
const pacote = { paredes: [[0, 4, 8, 4], [8, 0, 8, 4], [0, 0, 11, 0], [0, 0, 0, 4], [8, 4, 11, 4], [11, 0, 11, 1], [11, 3, 11, 4]], redondos: [[6, 2, 0.3], [15, 2, 0.5]], pisos: [[0, 4, 4, 6, 0]], limite: LIMITE, vedados: [] };
const anda = (c, pe, pontos) => { for (const [x, z] of pontos) for (let i = 0; i < 400 && Math.hypot(x - pe.x, z - pe.z) > 0.05; i++) { const d = Math.hypot(x - pe.x, z - pe.z), k = Math.min(0.05, d) / d; c.andar(pe, (x - pe.x) * k, (z - pe.z) * k); } return pe; };
const perto = (pe, x, z) => Math.hypot(pe.x - x, pe.z - z) < 0.1;

test('encaixe: sem deslocar nada, só sai a área externa, e os ajustes do pacote valem', () => {
  const p = plantaDentro(planta(), casa);
  assert.deepEqual(p.rooms.map((r) => [r.id, r.x, r.z, r.w, r.d]), [['sala', 0, 0, 4, 4], ['quarto', 4, 0, 4, 4], ['solario', 8, 0, 3, 4]]);
  assert.equal(p.rooms[0].forro.sobe, 0.3);
  assert.deepEqual(p.openings.find((o) => o.id === 'entrada'), { ...planta().openings[0], width: 1.6, aberta: 'end' });
  assert.equal(p.openings.find((o) => o.id === 'meio').fechada, false);
  assert.deepEqual(p.fixtures, []);
  const comTelhado = plantaDentro({ ...planta(), telhados: [{}], fachada: {} }, casa);
  assert.ok(!comTelhado.telhados && !comTelhado.fachada); // telhado e fachada não aparecem em dobro
  assert.equal(planta().openings[1].fechada, true); // a planta do projeto não muda
});

test('o encaixe não altera a planta nem os móveis recebidos', () => {
  const p = planta();
  const m = [{ id: 'mesa', x: 1, z: 1 }];
  const antes = JSON.stringify([p, m]);
  plantaDentro(p, casa); moveisDentro(m, casa); somarColisao(pacote, casa, plantaDentro(p, casa), []);
  assert.equal(JSON.stringify([p, m]), antes);
});

test('o que some: móvel que o pacote já tem e só a parede de fora do cômodo com casca do pacote', () => {
  assert.deepEqual(moveisDentro([{ id: 'banco', x: 0, z: 0 }, { id: 'mesa', x: 1, z: 1 }, { id: 'vaso', x: 2, z: 2 }], casa).map((f) => [f.id, f.x, +f.z.toFixed(2)]), [['mesa', 1, 0.9], ['vaso', 2, 2]]);
  assert.deepEqual([...ladosDeFora(plantaDentro(planta(), casa), casa)].sort(), ['solario-e', 'solario-n', 'solario-s']);
});

test('distância decide entre o interior e as peças simples do pacote; no celular, mais cedo', () => {
  const p = plantaDentro(planta(), casa);
  assert.equal(distanciaDaCasa(p, 2, 1.6, 2), 0);
  assert.equal(distanciaDaCasa(p, 14, 1.6, 2), 3);
  assert.ok(naCasa(p, 5, 1) && !naCasa(p, 2, 5));
  assert.deepEqual(oQueMostrar(5, true), { buscar: true, casa: true, moveis: true });
  assert.deepEqual(oQueMostrar(20, true), { buscar: true, casa: true, moveis: false });
  assert.deepEqual(oQueMostrar(200, false), { buscar: false, casa: false, moveis: false });
  assert.ok(oQueMostrar(40, false).casa && !oQueMostrar(40, true).casa);
});

test('colisão somada: de fora, pela porta, dois cômodos, e sai pela outra ponta', () => {
  const p = plantaDentro(planta(), casa);
  const c = criarColisao(somarColisao(pacote, casa, p, []), () => -0.3, pointInPolygon);
  const pe = anda(c, { x: 2.4, z: 7 }, [[2.4, 3], [3, 1], [5, 1], [6, 2], [9, 2], [13, 2]]);
  assert.ok(perto(pe, 13, 2), JSON.stringify(pe));
  assert.equal(c.piso(5, 1), 0); // piso da casa, sem cair no terreno
  assert.equal(c.piso(4, 1), 0); // nem na soleira
  assert.equal(c.piso(13, 2), -0.3);
});

test('colisão somada: parede, janela, folha fechada da porta e móvel continuam segurando', () => {
  const p = plantaDentro(planta(), casa);
  const mesa = { id: 'mesa', x: 6, z: 2, width: 1.2, depth: 1.2, height: 0.75, rotY: 0 };
  const c = criarColisao(somarColisao(pacote, casa, p, [mesa]), () => 0, pointInPolygon);
  assert.ok(!perto(anda(c, { x: 2, z: 2 }, [[-2, 2]]), -2, 2)); // janela
  assert.ok(!perto(anda(c, { x: 1.55, z: 3 }, [[1.55, 6]]), 1.55, 6)); // folha fechada
  assert.ok(!perto(anda(c, { x: 6, z: 3.5 }, [[6, 2]]), 6, 2)); // mesa
  assert.ok(!perto(anda(c, { x: 13, z: 2 }, [[15, 2]]), 15, 2)); // pedra do terreno
  assert.equal(moveisNoChao([{ x: 0, z: 0, width: 2, depth: 2, height: 0.01 }, { x: 0, z: 0, width: 1, depth: 0.05, height: 1 }, { x: 0, z: 0, width: 1, depth: 1, height: 0.5, elevation: 2 }]).length, 0);
});

test('o contorno do móvel gira com ele', () => {
  const lados = moveisNoChao([{ x: 1, z: 1, width: 2.2, depth: 0.6, height: 1, rotY: Math.PI / 2 }]);
  const larg = (k) => Math.max(...lados.map((s) => s[k])) - Math.min(...lados.map((s) => s[k]));
  assert.ok(lados.length > 0 && larg(1) > larg(0), JSON.stringify(lados)); // comprido em z depois de girar
});

test('paredes de dentro deixam livre a porta aberta e o vão', () => {
  const l = paredesDentro(plantaDentro(planta(), casa), casa);
  const livre = (x, z) => l.every(([a, b, c, d]) => { const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1))); return Math.hypot(x - a - (c - a) * t, z - b - (d - b) * t) > 0.24; });
  assert.ok(livre(4, 1) && livre(8, 2) && livre(2.45, 4) && !livre(1.5, 4) && !livre(0, 2));
});

test('índice do pacote: marcas da casa são conferidas; pacote antigo, sem elas, continua valendo', () => {
  const sha = 'a'.repeat(64);
  const base = (extra = {}, malha = {}) => ({
    formato: 'modelo-fiel', versao: 1, encaixe: { E: 10, N: 20, cota: 1, giro: 0 }, arquivos: [{ nome: 'modelo-base-1.bin', sha, tamanho: 1, etapa: 1 }], blocos: {},
    materiais: { m0: { base: 'lambert', efeito: 'padrao' } }, geometrias: { g0: {} }, malhas: [{ camada: 'construcoes', geo: 'g0', material: 'm0', ...malha }], itens: [], colisao: pacote, ...extra,
  });
  assert.equal(validarModelo(base()).casa, undefined);
  assert.ok(validarModelo(base({ casa }, { casa: 'sem' })));
  const ruim = (...a) => assert.throws(() => validarModelo(base(...a)), /Modelo inválido/);
  ruim({}, { casa: 'talvez' });
  ruim({ casa: { ...casa, paredes: [99] } });
  ruim({ casa: { ...casa, saida: { x: 1 } } });
  ruim({ casa: { ...casa, deFora: 'solario' } });
  ruim({ casa: { ...casa, desloca: { mesa: ['x', 0] } } });
  assert.ok(validarModelo(base({ casa: { ...casa, paineis: [{ comodo: 'solario', lado: 's', de: [8, 4], ate: [11, 4], y: [0, 1] }] } })));
  ruim({ casa: { ...casa, paineis: [{ comodo: 'solario', de: [8], ate: [11, 4], y: [0, 1] }] } });
});

// Regra que não pode regredir: a casa vista no terreno é só para ver; nada desse caminho grava planta.
test('o interior no terreno não tem caminho para gravar o projeto', () => {
  const ler = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'src', f), 'utf8');
  for (const f of ['casa-encaixe.js', 'casa-dentro.js']) assert.doesNotMatch(ler(f), /localStorage|siteDbPut|exportState|saveToLocal|fetch\(/, f);
  const app = ler('app.js');
  const ini = app.indexOf('function entrarPeloTerreno');
  assert.ok(ini > 0);
  assert.doesNotMatch(app.slice(ini, app.indexOf('\n}', ini)), /saveToLocal|siteDbPut/);
});
