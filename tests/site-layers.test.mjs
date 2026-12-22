import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ESPECIES_PADRAO, apagarEspecie, apagarItem, camadasIniciais, contarCamadas, criarHistorico, decidirCamadasNuvem,
  editarObjeto, envoltoriaConvexa, especiesDe, itemNoPonto, moverObjeto, normalizarCamadas, novaArea, novaLinha,
  novoObjeto, objetoMaisProximo, poligonosTocam, projetarNoTerreno, salvarEspecie, serializarCamadas, sombraPlanta,
  sombrasEstacao, vazias,
} from '../src/site-layers.js';

// Tudo inventado: coordenadas redondas longe de qualquer lugar real.
const plano = () => 50; // terreno plano a 50 m
const camadasExemplo = {
  areas: [
    { tipo: 'grama', contorno: [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], nome: 'Gramado' },
    { tipo: 'lava', contorno: [[0, 0], [1, 0], [1, 1]] },
    { tipo: 'brita', contorno: [[0, 0], [1, 1]] },
  ],
  linhas: [{ id: 'cerca-1', tipo: 'cerca', pontos: [[0, 0], [20, 0]] }, { tipo: 'caminho', pontos: [[1, 1]] }],
  objetos: [
    { tipo: 'arvore', especie: 'goiabeira', E: 5, N: 5, altura_m: 5, copa_m: 4, plantado_em: '2025-03-01' },
    { tipo: 'arvore', E: 'x', N: 1 },
    { tipo: 'portao', E: 10, N: 0, altura_m: 999 },
    { id: 'cerca-1', tipo: 'poste', E: 1, N: 1 },
  ],
};

test('normalizarCamadas descarta itens ruins, fecha anéis e dá ids sem colidir', () => {
  const c = normalizarCamadas({ camadas: camadasExemplo });
  assert.equal(c.areas.length, 1);
  assert.equal(c.areas[0].contorno.length, 4); // ponto repetido do fechamento sai
  assert.equal(c.linhas.length, 1);
  assert.equal(c.linhas[0].id, 'cerca-1');
  assert.equal(c.objetos.length, 3);
  assert.equal(c.objetos[1].altura_m, 40); // limitada
  assert.equal(c.objetos[0].plantado_em, '2025-03-01');
  const ids = [...c.areas, ...c.linhas, ...c.objetos].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length); // o poste com id repetido ganhou outro
  assert.deepEqual(contarCamadas(c), { areas: 1, linhas: 1, objetos: 3 });
});

test('normalizarCamadas aceita texto e volta vazio para lixo', () => {
  assert.deepEqual(normalizarCamadas(''), vazias());
  assert.deepEqual(normalizarCamadas('null'), vazias());
  const c = normalizarCamadas(JSON.stringify({ objetos: [{ tipo: 'palmeira', E: 1, N: 2 }] }));
  assert.equal(c.objetos[0].altura_m, 8);
  assert.throws(() => normalizarCamadas('{quebrado'));
});

test('serializar e ler de novo dá o mesmo conteúdo', () => {
  const c = normalizarCamadas(camadasExemplo);
  assert.deepEqual(normalizarCamadas(serializarCamadas(c)), c);
});

test('camadasIniciais: camadas.json > terreno.json > nenhuma, sem quebrar com arquivo ruim', () => {
  const meta = { colunas: 2, camadas: { objetos: [{ tipo: 'arbusto', E: 1, N: 1 }] } };
  assert.equal(camadasIniciais({ camadasTexto: '{"objetos":[]}', terrenoMeta: meta }).origem, 'camadas.json');
  const t = camadasIniciais({ terrenoMeta: JSON.stringify(meta) });
  assert.equal(t.origem, 'terreno.json');
  assert.equal(t.camadas.objetos.length, 1);
  assert.equal(camadasIniciais({ terrenoMeta: { colunas: 2 } }).origem, 'nenhuma');
  const ruim = camadasIniciais({ camadasTexto: '{x', terrenoMeta: meta });
  assert.equal(ruim.origem, 'terreno.json');
  assert.ok(ruim.erro);
});

test('decidirCamadasNuvem cobre baixar, subir, apagar e manter', () => {
  assert.equal(decidirCamadasNuvem({ shaRemoto: 'b', shaLocal: 'a' }), 'baixar');
  assert.equal(decidirCamadasNuvem({ shaRemoto: 'a', shaLocal: 'a', temLocal: true }), 'manter');
  assert.equal(decidirCamadasNuvem({ temLocal: true }), 'subir');
  assert.equal(decidirCamadasNuvem({ temLocal: true, shaLocal: 'a' }), 'apagar');
  assert.equal(decidirCamadasNuvem({ shaRemoto: 'b', shaLocal: 'a', pendente: true }), 'manter');
  assert.equal(decidirCamadasNuvem({}), 'manter');
});

test('edição: pôr, mover, editar e apagar árvore sem mexer no original', () => {
  const base = vazias();
  const { camadas: c1, id } = novoObjeto(base, { especie: 'ipe-amarelo', E: 3, N: 4 });
  assert.equal(base.objetos.length, 0);
  const o = c1.objetos[0];
  assert.equal(o.tipo, 'arvore');
  assert.equal(o.altura_m, 10);
  assert.equal(o.nome, 'Ipê-amarelo');
  const c2 = moverObjeto(c1, id, 7, 8);
  assert.deepEqual([c2.objetos[0].E, c2.objetos[0].N], [7, 8]);
  assert.deepEqual([c1.objetos[0].E, c1.objetos[0].N], [3, 4]);
  const c3 = editarObjeto(c2, id, { altura_m: 6, copa_m: 'x' });
  assert.equal(c3.objetos[0].altura_m, 6);
  assert.equal(c3.objetos[0].id, id);
  assert.equal(apagarItem(c3, id).objetos.length, 0);
  assert.throws(() => novoObjeto(base, { tipo: 'arvore', E: NaN, N: 1 }));
  const palm = novoObjeto(c1, { especie: 'palmito-jucara', E: 0, N: 0 });
  assert.equal(palm.camadas.objetos[1].tipo, 'palmeira');
  assert.notEqual(palm.id, id);
});

test('edição: área e linha exigem pontos suficientes', () => {
  const { camadas, id } = novaArea(vazias(), { tipo: 'brita', contorno: [[0, 0], [4, 0], [4, 3]] });
  assert.equal(camadas.areas[0].id, id);
  assert.equal(camadas.areas[0].nome, 'Brita');
  assert.throws(() => novaArea(vazias(), { tipo: 'brita', contorno: [[0, 0], [4, 0]] }));
  const l = novaLinha(camadas, { tipo: 'cerca', pontos: [[0, 0], [5, 5]] });
  assert.equal(l.camadas.linhas.length, 1);
  assert.throws(() => novaLinha(vazias(), { tipo: 'trilho', pontos: [[0, 0], [5, 5]] }));
});

test('espécies: padrão, salvar uma nova e apagar', () => {
  assert.equal(especiesDe(vazias()), ESPECIES_PADRAO);
  assert.ok(ESPECIES_PADRAO.some((e) => e.id === 'grama-amendoim' && e.tipo === 'area'));
  const c = salvarEspecie(vazias(), { nome: 'Pé de Café', tipo: 'arbusto', cor: '#336633', altura_m: 2.5, copa_m: 2 });
  const cafe = especiesDe(c).find((e) => e.id === 'pe-de-cafe');
  assert.equal(cafe.cor, '#336633');
  assert.equal(especiesDe(c).length, ESPECIES_PADRAO.length + 1);
  const d = apagarEspecie(c, 'pitangueira');
  assert.ok(!especiesDe(d).some((e) => e.id === 'pitangueira'));
  assert.throws(() => salvarEspecie(vazias(), { nome: '' }));
});

test('histórico desfaz e refaz e corta o futuro ao editar', () => {
  const h = criarHistorico(vazias());
  assert.ok(!h.podeDesfazer());
  const a = novoObjeto(h.atual(), { tipo: 'arbusto', E: 1, N: 1 }).camadas;
  h.aplicar(a);
  const b = novoObjeto(h.atual(), { tipo: 'arbusto', E: 2, N: 2 }).camadas;
  h.aplicar(b);
  assert.equal(h.desfazer().objetos.length, 1);
  assert.equal(h.desfazer().objetos.length, 0);
  assert.equal(h.desfazer().objetos.length, 0);
  assert.equal(h.refazer().objetos.length, 1);
  h.aplicar(vazias());
  assert.ok(!h.podeRefazer());
  const curto = criarHistorico(vazias(), 3);
  for (let i = 0; i < 5; i++) curto.aplicar(vazias());
  let n = 0;
  while (curto.podeDesfazer()) { curto.desfazer(); n++; }
  assert.equal(n, 2);
});

test('envoltória convexa tira os pontos de dentro', () => {
  const h = envoltoriaConvexa([[0, 0], [2, 0], [2, 2], [0, 2], [1, 1], [1, 0.5]]);
  assert.equal(h.length, 4);
});

test('projeção no terreno: plano e encosta', () => {
  // Sol a 45° vindo do norte (direção para o sol: y = sen45, z = -cos45 porque z da cena é o sul).
  const s = Math.SQRT1_2;
  const sol = { x: 0, y: s, z: -s };
  const p = projetarNoTerreno([0, 0, 60], sol, plano);
  assert.ok(Math.abs(p[0]) < 1e-6 && Math.abs(p[1] + 10) < 0.05); // 10 m para o sul
  // Encosta subindo para o sul (1 m a cada 1 m): a sombra fica mais curta.
  const encosta = (E, N) => 50 - N;
  const q = projetarNoTerreno([0, 0, 60], sol, encosta);
  assert.ok(Math.abs(q[1] + 5) < 0.05);
  assert.equal(projetarNoTerreno([0, 0, 60], { x: 0, y: -0.2, z: 1 }, plano), null);
});

test('sombra da planta: meio-dia de verão curta, inverno longa e para o sul', () => {
  const arvore = { tipo: 'arvore', E: 0, N: 0, altura_m: 6, copa_m: 4 };
  const [verao] = sombrasEstacao(arvore, { lat: -27, lon: -48.7, alturaFn: plano }).filter((x) => x.mes === 12 && x.hora === 12);
  const [inverno] = sombrasEstacao(arvore, { lat: -27, lon: -48.7, alturaFn: plano }).filter((x) => x.mes === 6 && x.hora === 12);
  assert.ok(verao.sombra && inverno.sombra);
  assert.ok(inverno.sombra.comprimento > verao.sombra.comprimento * 1.5);
  // No inverno do hemisfério sul o sol fica ao norte: sombra cai para o sul (N negativo).
  const nMedio = inverno.sombra.poligono.reduce((a, p) => a + p[1], 0) / inverno.sombra.poligono.length;
  assert.ok(nMedio < -2);
  assert.equal(sombrasEstacao(arvore, { lat: -27, lon: -48.7, alturaFn: plano }).length, 6);
  assert.equal(sombraPlanta(arvore, { x: 0, y: 0.01, z: 1 }, plano), null);
});

test('polígonos que se tocam e seleção por toque', () => {
  const casa = [[0, -12], [8, -12], [8, -6], [0, -6]];
  const sombraLonge = [[20, 20], [22, 20], [22, 22]];
  const sombraPerto = [[2, -5], [4, -8], [6, -5]];
  assert.ok(!poligonosTocam(sombraLonge, casa));
  assert.ok(poligonosTocam(sombraPerto, casa));
  const cruz = [[-1, -9], [10, -9], [10, -8.5], [-1, -8.5]]; // atravessa sem vértice dentro
  assert.ok(poligonosTocam(cruz, casa));
  const c = normalizarCamadas(camadasExemplo);
  const arvore = c.objetos[0];
  assert.equal(objetoMaisProximo(c, 5.5, 5.5), arvore.id);
  assert.equal(objetoMaisProximo(c, 50, 50), null);
  assert.equal(itemNoPonto(c, 15, 0.5), 'cerca-1');
  assert.equal(itemNoPonto(c, 8, 8), c.areas[0].id);
});

test('objeto sem medidas usa as da espécie (do arquivo ou padrão)', () => {
  const c = normalizarCamadas({ objetos: [{ tipo: 'arvore', especie: 'ipe-amarelo', E: 0, N: 0 }] });
  assert.equal(c.objetos[0].altura_m, 10);
  assert.equal(c.objetos[0].copa_m, 7);
  const d = normalizarCamadas({ especies: [{ id: 'ipe-amarelo', nome: 'Ipê', tipo: 'arvore', altura_m: 12, copa_m: 8 }], objetos: [{ tipo: 'arvore', especie: 'ipe-amarelo', E: 0, N: 0 }] });
  assert.equal(d.objetos[0].altura_m, 12);
});
