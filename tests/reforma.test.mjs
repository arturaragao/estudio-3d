import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarColisao, validarModelo } from '../src/modelo-pacote.js';
import { noTerreo, somarReforma } from '../src/casa-encaixe.js';
import { pointInPolygon } from '../src/site-pack.js';

// Sobrado inventado: escada em +x de x=2 a x=4,4 (8 degraus que se sobrepõem um pouco) e andar de cima a 2,4 m, sobre x de 4,4 a 10.
const degraus = Array.from({ length: 8 }, (_, i) => [2 + i * 0.3, 0, 2.02 + (i + 1) * 0.3, 2, (i + 1) * 0.3]);
const DADOS = {
  paredes: [[7, 0, 7, 2, -3, 1.4], [8.5, 0, 8.5, 2, 1.4, 9]], // uma por andar
  redondos: [], pisos: [...degraus, [4.4, 0, 10, 2, 2.4]].map((p) => [...p, 1]), // pisos de reforma (com andares)
  limite: [[-1, -1], [12, -1], [12, 3], [-1, 3]],
};
const nova = () => criarColisao(DADOS, () => 0, pointInPolygon);
const anda = (c, pe, x) => { for (let i = 0; i < 400; i++) { c.andar(pe, Math.sign(x - pe.x) * 0.05, 0); pe.y = c.piso(pe.x, pe.z, pe.y); } };

test('dois andares: sobe a escada, só a parede do andar barra, e desce', () => {
  const c = nova();
  const pe = { x: 1, z: 1, y: 0 };
  anda(c, pe, 9.8);
  assert.equal(pe.y, 2.4);
  assert.ok(pe.x > 7.5 && pe.x < 8.4, `parou em ${pe.x}`); // passou a do térreo, parou na de cima
  anda(c, pe, 1);
  assert.ok(pe.x < 1.1 && pe.y === 0, `voltou a ${pe.x}, ${pe.y}`);
});

test('quem está no térreo não é puxado para o andar de cima e para na parede de baixo', () => {
  const c = nova();
  const pe = { x: 5.5, z: 1, y: 0 };
  assert.equal(c.piso(5.5, 1, 0), 0);
  assert.equal(c.piso(5.5, 1), 2.4); // sem informar a altura, como antes
  anda(c, pe, 9);
  assert.ok(pe.x < 7 && pe.y === 0, `${pe.x}`);
});

test('colisão com a reforma: troca só o que está dentro da caixa', () => {
  const hoje = { paredes: [[1, 1, 2, 1], [20, 1, 21, 1], [1, 1, 20, 1]], redondos: [[1, 1, 0.2], [30, 1, 0.2]], pisos: [[0, 0, 1, 1, 0]], limite: [], vedados: [] };
  const r = somarReforma(hoje, { paredes: [[3, 3, 4, 3, -3, 1]], redondos: [[2, 2, 0.1]], pisos: [[0, 0, 1, 1, 2]] }, [0, 0, 10, 10]);
  assert.deepEqual(r.paredes, [[20, 1, 21, 1], [1, 1, 20, 1], [3, 3, 4, 3, -3, 1]]);
  assert.deepEqual(r.redondos, [[30, 1, 0.2], [2, 2, 0.1]]);
  assert.deepEqual(r.pisos, [[0, 0, 1, 1, 0], [0, 0, 1, 1, 2, 1]]); // os dela ganham a marca de andar
});

test('índice da reforma: aceita o completo e recusa o defeituoso', () => {
  const base = () => ({
    formato: 'modelo-fiel', versao: 1, encaixe: { E: 1, N: 2, cota: 3, giro: 0 }, arquivos: [{ nome: 'modelo-reforma-x.bin', tamanho: 10, sha: 'a'.repeat(64), etapa: 1 }],
    itens: [], colisao: { paredes: [[0, 0, 1, 0, -3, 1]], redondos: [], pisos: [[0, 0, 1, 1, 0]] },
    reforma: { nome: 'Reforma X', terreo: [-3, 1], queda: 2, planta: { rooms: [{ id: 'sala' }], openings: [], furniture: [] }, casa: { deFora: [], sem: [], paredes: [0], redondos: [] }, mantem: ['fica-'], caixa: [0, 0, 5, 5], comodos: [[0, 0, 4, 4]], inicio: { x: 1, z: 1, alvo: [2, 2] }, saida: { x: 9, z: 9, alvo: [0, 0] }, lampadas: [[1, 2, 1, 5, 8, 1, 0.9, 0.8]] },
  });
  assert.ok(validarModelo(base()).reforma);
  for (const estraga of [(m) => { m.reforma.lampadas = [[1]]; }, (m) => { m.reforma.caixa = [0]; }, (m) => { m.colisao.paredes = [[0, 0, 1, 0]]; }, (m) => { delete m.reforma.saida; }, (m) => { delete m.reforma.planta; }, (m) => { m.reforma.casa.paredes = [9]; }]) {
    const m = base();
    estraga(m);
    assert.throws(() => validarModelo(m), /reforma|casa/);
  }
});

test('paredes do interior passam a valer só no térreo; as de fora e as que já têm altura ficam', () => {
  const d = noTerreo({ paredes: [[1, 1, 2, 1], [20, 1, 21, 1], [1, 2, 2, 2, 4, 9]] }, [0, 0, 10, 10], [-3, 1]);
  assert.deepEqual(d.paredes, [[1, 1, 2, 1, -3, 1], [20, 1, 21, 1], [1, 2, 2, 2, 4, 9]]);
});

test('sem reforma, piso alto sem parede continua barrando, como sempre: ninguém passa por baixo', () => {
  const c = criarColisao({ paredes: [], redondos: [], pisos: [[3, 0, 6, 2, 1.2]], limite: DADOS.limite }, () => 0, pointInPolygon);
  const pe = { x: 1, z: 1, y: 0 };
  anda(c, pe, 9);
  assert.ok(pe.x <= 3 && pe.y === 0, `${pe.x}, ${pe.y}`);
  assert.equal(c.piso(4, 1, 0), 1.2);
});
